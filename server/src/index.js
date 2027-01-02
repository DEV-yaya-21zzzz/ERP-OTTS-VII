const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const db = require('./db');

const productsRouter = require('./routes/products');
const invoicesRouter = require('./routes/invoices');
const dashboardRouter = require('./routes/dashboard');
const customersRouter = require('./routes/customers');
const templatesRouter = require('./routes/templates');
const authRouter = require('./routes/auth');
const printRouter = require('./routes/print');
const settingsRouter = require('./routes/settings');
const shiftsRouter = require('./routes/shifts');
const suppliersRouter = require('./routes/suppliers');
const expensesRouter = require('./routes/expenses');
const invoiceTemplatesRouter = require('./routes/invoiceTemplates');
const customDocumentsRouter = require('./routes/customDocuments');
const inventoryRouter = require('./routes/inventory');

const app = express();
const PORT = Number(process.env.PORT) || 5050;
const HOST = process.env.HOST || '127.0.0.1';

function isLanAccessEnabled() {
  if (process.env.HOST === '0.0.0.0' || process.env.ENABLE_LAN_ACCESS === '1') return true;
  try {
    const row = db.prepare("SELECT config_json FROM app_settings WHERE id = 'default'").get();
    const cfg = row ? JSON.parse(row.config_json || '{}') : {};
    return cfg.enableLanAccess === true;
  } catch {
    return false;
  }
}

app.disable('x-powered-by');

const extraOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

function isAllowedOrigin(origin) {
  if (!origin) return true; // Same-origin requests, curl, Electron file://
  if (extraOrigins.includes(origin)) return true;
  try {
    const { protocol, hostname } = new URL(origin);
    if (!['http:', 'https:'].includes(protocol)) return false;
    if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1') return true;
    // Allow private LAN ranges only when LAN access is explicitly enabled
    if (isLanAccessEnabled() && /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(hostname)) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data:; connect-src 'self' http://localhost:* http://127.0.0.1:*; object-src 'none'; base-uri 'self'; frame-ancestors 'self';"
  );
  next();
});

app.use(
  cors({
    origin(origin, cb) {
      if (isAllowedOrigin(origin)) return cb(null, true);
      return cb(new Error('Not allowed by CORS'));
    },
  })
);
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ limit: '15mb', extended: true }));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', db: path.basename(db.name || 'database.sqlite') });
});

app.use('/api/auth', authRouter);
app.use('/api/products', productsRouter);
app.use('/api/inventory', inventoryRouter);
app.use('/api/invoices', invoicesRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/customers', customersRouter);
app.use('/api/templates', templatesRouter);
app.use('/api/invoice-templates', invoiceTemplatesRouter);
app.use('/api/custom-documents', customDocumentsRouter);
app.use('/api/print', printRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/shifts', shiftsRouter);
app.use('/api/suppliers', suppliersRouter);
app.use('/api/expenses', expensesRouter);

const CLIENT_DIST = path.join(__dirname, '..', '..', 'client', 'dist');

if (fs.existsSync(path.join(CLIENT_DIST, 'index.html'))) {
  app.use(
    express.static(CLIENT_DIST, {
      setHeaders: (res, filePath) => {
        if (filePath.includes(`${path.sep}assets${path.sep}`)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        } else {
          res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
          res.setHeader('Pragma', 'no-cache');
          res.setHeader('Expires', '0');
        }
      },
    })
  );

  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api')) return next();
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.sendFile(path.join(CLIENT_DIST, 'index.html'));
  });

  console.log('Serving React client from:', CLIENT_DIST);
} else {
  console.log('client/dist not found — API only mode. Run "npm run build" inside /client first.');
}

app.use((err, req, res, next) => {
  if (err?.message === 'Not allowed by CORS') {
    return res.status(403).json({ error: 'مصدر الطلب غير مصرح به' });
  }
  console.error('Unhandled server error:', err);
  res.status(500).json({ error: 'حدث خطأ داخلي في الخادم' });
});

let activeServer = null;

function startServer(options = {}) {
  if (activeServer) return Promise.resolve(activeServer);
  const listenPort = options.port !== undefined ? Number(options.port) : PORT;
  const listenHost = options.host || process.env.HOST || (isLanAccessEnabled() ? '0.0.0.0' : HOST);
  return new Promise((resolve, reject) => {
    const srv = app.listen(listenPort, listenHost, () => {
      console.log(`ERP-OTTS server running on http://${listenHost}:${listenPort}`);
      activeServer = srv;
      resolve(srv);
    });
    srv.on('error', reject);
  });
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error('Failed to start ERP-OTTS server:', err);
    process.exit(1);
  });
}

module.exports = { app, startServer, isAllowedOrigin, isLanAccessEnabled };
