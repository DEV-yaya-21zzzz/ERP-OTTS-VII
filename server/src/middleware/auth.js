const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const db = require('../db');

const TOKEN_TTL_SECONDS = Math.max(300, Number(process.env.TOKEN_TTL_SECONDS) || 43200);
const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_MAX_ATTEMPTS = 10;

let cachedSecret = null;

function getAuthSecret() {
  if (cachedSecret) return cachedSecret;

  const envSecret = (process.env.AUTH_SECRET || '').trim();
  if (envSecret.length >= 32) {
    cachedSecret = envSecret;
    return cachedSecret;
  }

  const secretPath = path.join(db.DATA_DIR, '.auth_secret');
  if (fs.existsSync(secretPath)) {
    const fileSecret = fs.readFileSync(secretPath, 'utf8').trim();
    if (fileSecret.length >= 32) {
      cachedSecret = fileSecret;
      return cachedSecret;
    }
  }

  const generated = crypto.randomBytes(48).toString('hex');
  fs.writeFileSync(secretPath, `${generated}\n`, { mode: 0o600, encoding: 'utf8' });
  cachedSecret = generated;
  return cachedSecret;
}

function hashSecret(value, salt) {
  return crypto.scryptSync(String(value), String(salt), 64).toString('hex');
}

function verifySecret(value, salt, expectedHex) {
  if (!expectedHex || !salt) return false;
  const candidate = Buffer.from(hashSecret(value, salt), 'hex');
  const expected = Buffer.from(String(expectedHex), 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

function safeCompareText(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function b64urlEncode(obj) {
  return Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url');
}

function signToken(user) {
  const now = Math.floor(Date.now() / 1000);
  const header = b64urlEncode({ alg: 'HS256', typ: 'JWT' });
  const payload = b64urlEncode({
    sub: user.id,
    username: user.username,
    role: user.role,
    full_name: user.full_name || '',
    iat: now,
    exp: now + TOKEN_TTL_SECONDS,
  });
  const body = `${header}.${payload}`;
  const sig = crypto.createHmac('sha256', getAuthSecret()).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [header, payload, sig] = parts;
  if (!header || !payload || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getAuthSecret())
    .update(`${header}.${payload}`)
    .digest('base64url');

  if (!safeCompareText(sig, expectedSig)) return null;

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!decoded || typeof decoded.sub !== 'string') return null;
    const now = Math.floor(Date.now() / 1000);
    if (typeof decoded.exp !== 'number' || decoded.exp <= now) return null;
    return decoded;
  } catch {
    return null;
  }
}

function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'يرجى تسجيل الدخول للمتابعة' });
  }

  const token = authHeader.slice(7).trim();
  const payload = verifyToken(token);
  if (!payload) {
    return res.status(401).json({ error: 'انتهت صلاحية الجلسة أو الرمز غير صالح' });
  }

  const user = db
    .prepare('SELECT id, username, full_name, role, created_at FROM users WHERE id = ?')
    .get(payload.sub);

  if (!user) {
    return res.status(401).json({ error: 'الحساب غير موجود' });
  }

  req.user = user;
  next();
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: 'غير مصرح لك بتنفيذ هذا الإجراء' });
    }
    next();
  };
}

const attempts = new Map();

function clientKey(req) {
  return req.ip || req.socket?.remoteAddress || 'local';
}

const loginRateLimiter = {
  check(req, res) {
    const key = clientKey(req);
    const now = Date.now();
    const rec = attempts.get(key);
    if (!rec) return true;
    if (now > rec.resetAt) {
      attempts.delete(key);
      return true;
    }
    if (rec.count >= RATE_MAX_ATTEMPTS) {
      const waitMin = Math.max(1, Math.ceil((rec.resetAt - now) / 60000));
      res.status(429).json({
        error: `تم تجاوز عدد المحاولات المسموح به. يرجى المحاولة بعد ${waitMin} دقيقة.`,
      });
      return false;
    }
    return true;
  },
  recordFailure(req) {
    const key = clientKey(req);
    const now = Date.now();
    const rec = attempts.get(key);
    if (!rec || now > rec.resetAt) {
      attempts.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    } else {
      rec.count += 1;
    }
  },
  reset(req) {
    attempts.delete(clientKey(req));
  },
};

function verifyManagerConfirmation(req, { password = '', pin = '' } = {}) {
  const pwd = String(password || '');
  const cleanPin = String(pin || '').trim();
  if (!pwd && !cleanPin) {
    return { ok: false, error: 'يرجى إدخال رمز PIN أو كلمة مرور المدير لتأكيد العملية' };
  }

  const candidates = [];
  if (req.user?.id) {
    const selfUser = db
      .prepare('SELECT id, username, full_name, role, password_hash, pin_hash, salt FROM users WHERE id = ?')
      .get(req.user.id);
    if (selfUser && selfUser.role === 'admin') candidates.push(selfUser);
  }
  if (candidates.length === 0) {
    const admins = db
      .prepare("SELECT id, username, full_name, role, password_hash, pin_hash, salt FROM users WHERE role = 'admin'")
      .all();
    candidates.push(...admins);
  }

  for (const admin of candidates) {
    if (pwd && verifySecret(pwd, admin.salt, admin.password_hash)) {
      return { ok: true, user: { id: admin.id, username: admin.username, full_name: admin.full_name, role: admin.role } };
    }
    if (cleanPin && admin.pin_hash && verifySecret(cleanPin, admin.salt, admin.pin_hash)) {
      return { ok: true, user: { id: admin.id, username: admin.username, full_name: admin.full_name, role: admin.role } };
    }
  }
  return { ok: false, error: 'رمز التأكيد (كلمة المرور أو PIN) غير صحيح' };
}

module.exports = {
  hashSecret,
  verifySecret,
  safeCompareText,
  signToken,
  verifyToken,
  requireAuth,
  requireRole,
  verifyManagerConfirmation,
  loginRateLimiter,
};
