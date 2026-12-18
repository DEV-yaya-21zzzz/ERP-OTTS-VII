const crypto = require('crypto');
const db = require('../db');
const {
  hashSecret,
  verifySecret,
  safeCompareText,
  signToken,
  loginRateLimiter,
} = require('../middleware/auth');

function getStoreProfile() {
  let profile = db.prepare('SELECT * FROM store_profile LIMIT 1').get();
  if (!profile) {
    const id = crypto.randomUUID();
    db.prepare(`
      INSERT INTO store_profile (id, store_name, phone, address, tax_id, currency, store_logo, is_setup_completed)
      VALUES (?, 'ERP-OTTS', '', '', '', 'DZD', '', 0)
    `).run(id);
    profile = db.prepare('SELECT * FROM store_profile WHERE id = ?').get(id);
  }
  return {
    ...profile,
    is_setup_completed: !!profile.is_setup_completed,
  };
}

exports.status = (req, res) => {
  try {
    const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get().count;
    const store = getStoreProfile();
    res.json({
      is_setup_completed: store.is_setup_completed && userCount > 0,
      has_users: userCount > 0,
      store: {
        id: store.id,
        store_name: store.store_name,
        store_logo: store.store_logo,
        currency: store.currency,
        is_setup_completed: store.is_setup_completed,
      },
    });
  } catch (err) {
    console.error('Auth status error:', err);
    res.status(500).json({ error: 'تعذر التحقق من حالة النظام' });
  }
};

exports.setup = (req, res) => {
  const {
    store_name,
    phone = '',
    address = '',
    tax_id = '',
    currency = 'DZD',
    store_logo = '',
    username,
    password,
    full_name = '',
    pin_code = '',
    invoices_folder = '',
    invoices_folder_configured = false,
  } = req.body || {};

  if (!store_name || !String(store_name).trim()) {
    return res.status(400).json({ error: 'اسم المحل أو المؤسسة مطلوب' });
  }
  if (!username || !String(username).trim()) {
    return res.status(400).json({ error: 'اسم المستخدم مطلوب' });
  }
  if (!password || String(password).length < 4) {
    return res.status(400).json({ error: 'كلمة المرور يجب أن لا تقل عن 4 خانات' });
  }
  const cleanPin = String(pin_code || '').trim();
  if (cleanPin && !/^\d{4,8}$/.test(cleanPin)) {
    return res.status(400).json({ error: 'رمز PIN السريع يجب أن يتكون من 4 إلى 8 أرقام' });
  }

  const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get().count;
  const store = getStoreProfile();

  if (store.is_setup_completed && userCount > 0) {
    return res.status(400).json({ error: 'تم إعداد النظام مسبقاً، يرجى تسجيل الدخول مباشرة' });
  }

  try {
    const userId = crypto.randomUUID();
    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashSecret(password, salt);
    const pinHash = cleanPin ? hashSecret(cleanPin, salt) : '';

    const runSetup = db.transaction(() => {
      db.prepare(`
        UPDATE store_profile SET
          store_name = ?,
          phone = ?,
          address = ?,
          tax_id = ?,
          currency = ?,
          store_logo = ?,
          is_setup_completed = 1,
          updated_at = datetime('now')
        WHERE id = ?
      `).run(
        String(store_name).trim(),
        String(phone || '').trim(),
        String(address || '').trim(),
        String(tax_id || '').trim(),
        currency,
        store_logo,
        store.id
      );

      db.prepare(`
        INSERT INTO users (id, username, password_hash, salt, full_name, role, pin_code, pin_hash)
        VALUES (?, ?, ?, ?, ?, 'admin', '', ?)
      `).run(
        userId,
        String(username).trim().toLowerCase(),
        passwordHash,
        salt,
        String(full_name || '').trim() || String(username).trim(),
        pinHash
      );

      if (invoices_folder_configured || (invoices_folder && String(invoices_folder).trim())) {
        const { sanitizeAppSettings } = require('../utils/fiscal');
        const existingCfg = db.prepare("SELECT config_json FROM app_settings WHERE id = 'default'").get();
        let parsed = {};
        try { parsed = existingCfg ? JSON.parse(existingCfg.config_json || '{}') : {}; } catch { parsed = {}; }
        const nextCfg = sanitizeAppSettings({
          ...parsed,
          invoicesFolder: String(invoices_folder || '').trim(),
          invoicesFolderConfigured: true,
        });
        db.prepare(
          `INSERT INTO app_settings (id, config_json, updated_at)
           VALUES ('default', ?, datetime('now'))
           ON CONFLICT(id) DO UPDATE SET config_json = excluded.config_json, updated_at = excluded.updated_at`
        ).run(JSON.stringify(nextCfg));
      }
    });

    runSetup();

    const createdUser = db
      .prepare('SELECT id, username, full_name, role, created_at FROM users WHERE id = ?')
      .get(userId);
    const updatedStore = getStoreProfile();
    const token = signToken(createdUser);

    res.json({
      success: true,
      token,
      user: createdUser,
      store: updatedStore,
    });
  } catch (err) {
    console.error('Setup error:', err);
    res.status(500).json({ error: 'تعذر إكمال إعداد النظام' });
  }
};

exports.login = (req, res) => {
  if (!loginRateLimiter.check(req, res)) return;

  const { username, password, pin_code } = req.body || {};

  try {
    let user = null;

    if (pin_code !== undefined && String(pin_code).trim() !== '') {
      const cleanPin = String(pin_code).trim();
      const candidates = db
        .prepare("SELECT * FROM users WHERE pin_hash != '' OR pin_code != ''")
        .all();

      for (const candidate of candidates) {
        if (candidate.pin_hash && verifySecret(cleanPin, candidate.salt, candidate.pin_hash)) {
          user = candidate;
          break;
        }
        if (candidate.pin_code && safeCompareText(cleanPin, candidate.pin_code)) {
          const migratedHash = hashSecret(cleanPin, candidate.salt);
          db.prepare("UPDATE users SET pin_hash = ?, pin_code = '' WHERE id = ?").run(
            migratedHash,
            candidate.id
          );
          user = candidate;
          break;
        }
      }

      if (!user) {
        loginRateLimiter.recordFailure(req);
        return res.status(401).json({ error: 'رمز الـ PIN غير صحيح' });
      }
    } else {
      if (!username || !password) {
        return res.status(400).json({ error: 'يرجى إدخال اسم المستخدم وكلمة المرور' });
      }
      user = db
        .prepare('SELECT * FROM users WHERE username = ?')
        .get(String(username).trim().toLowerCase());
      if (!user || !verifySecret(password, user.salt, user.password_hash)) {
        loginRateLimiter.recordFailure(req);
        return res.status(401).json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة' });
      }
    }

    loginRateLimiter.reset(req);

    const safeUser = {
      id: user.id,
      username: user.username,
      full_name: user.full_name,
      role: user.role,
      created_at: user.created_at,
    };

    const store = getStoreProfile();
    const token = signToken(safeUser);

    res.json({
      success: true,
      token,
      user: safeUser,
      store,
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'تعذر إتمام تسجيل الدخول' });
  }
};

exports.me = (req, res) => {
  const store = getStoreProfile();
  const pinRow = db.prepare('SELECT pin_hash FROM users WHERE id = ?').get(req.user.id);
  res.json({
    user: { ...req.user, has_pin: !!(pinRow && pinRow.pin_hash) },
    store,
  });
};

exports.updateCredentials = (req, res) => {
  const { current_password, new_password, new_pin, clear_pin } = req.body || {};

  if (!current_password) {
    return res.status(400).json({ error: 'يرجى إدخال كلمة المرور الحالية للتأكيد' });
  }

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!user || !verifySecret(current_password, user.salt, user.password_hash)) {
    return res.status(401).json({ error: 'كلمة المرور الحالية غير صحيحة' });
  }

  let nextPasswordHash = user.password_hash;
  let nextPinHash = user.pin_hash || '';

  if (new_password !== undefined && String(new_password).length > 0) {
    if (String(new_password).length < 4) {
      return res.status(400).json({ error: 'كلمة المرور الجديدة يجب أن لا تقل عن 4 خانات' });
    }
    nextPasswordHash = hashSecret(new_password, user.salt);
  }

  if (clear_pin) {
    nextPinHash = '';
  } else if (new_pin !== undefined && String(new_pin).trim() !== '') {
    const cleanPin = String(new_pin).trim();
    if (!/^\d{4,8}$/.test(cleanPin)) {
      return res.status(400).json({ error: 'رمز PIN السريع يجب أن يتكون من 4 إلى 8 أرقام' });
    }
    const others = db.prepare("SELECT id, salt, pin_hash FROM users WHERE id != ? AND pin_hash != ''").all(user.id);
    for (const o of others) {
      if (verifySecret(cleanPin, o.salt, o.pin_hash)) {
        return res.status(400).json({ error: 'رمز PIN مستخدم بالفعل لحساب آخر' });
      }
    }
    nextPinHash = hashSecret(cleanPin, user.salt);
  }

  try {
    db.prepare("UPDATE users SET password_hash = ?, pin_hash = ?, pin_code = '' WHERE id = ?").run(
      nextPasswordHash,
      nextPinHash,
      user.id
    );
    res.json({ success: true, has_pin: !!nextPinHash });
  } catch (err) {
    console.error('Update credentials error:', err);
    res.status(500).json({ error: 'تعذر تحديث بيانات الأمان' });
  }
};
