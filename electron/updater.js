const { app } = require('electron');

const INITIAL_CHECK_DELAY_MS = 15_000;
const PERIODIC_CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000;

const NETWORK_ERROR_RE =
  /ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EAI_AGAIN|ERR_INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED|ERR_NETWORK_CHANGED|ERR_CONNECTION_TIMED_OUT|net::|status code 5\d\d/i;

let autoUpdater = null;
try {
  ({ autoUpdater } = require('electron-updater'));
} catch (err) {
  console.warn('electron-updater unavailable:', err.message);
}

let getMainWindow = () => null;
let onStateChange = null;
let beforeInstall = null;
let startupTimer = null;
let intervalTimer = null;
let initialized = false;
let inFlightCheck = null;

const state = {
  status: app.isPackaged && autoUpdater ? 'idle' : 'dev',
  currentVersion: app.getVersion(),
  availableVersion: null,
  releaseNotes: '',
  progress: 0,
  transferredBytes: 0,
  totalBytes: 0,
  lastCheckedAt: null,
  error: '',
  supported: Boolean(app.isPackaged && autoUpdater),
};

function normalizeReleaseNotes(raw) {
  if (!raw) return '';
  if (typeof raw === 'string') return raw.replace(/<[^>]+>/g, '').trim().slice(0, 600);
  if (Array.isArray(raw)) {
    return raw
      .map((item) => (typeof item === 'string' ? item : item?.note || ''))
      .join('\n')
      .replace(/<[^>]+>/g, '')
      .trim()
      .slice(0, 600);
  }
  return '';
}

function getState() {
  return { ...state };
}

function emit(patch = {}) {
  Object.assign(state, patch);
  const snapshot = getState();
  try {
    const win = getMainWindow?.();
    if (win && !win.isDestroyed()) {
      win.webContents.send('updater:state', snapshot);
    }
  } catch {
    /* window may be closing */
  }
  try {
    onStateChange?.(snapshot);
  } catch {
    /* ignore listener errors */
  }
  return snapshot;
}

function wireEvents() {
  if (!autoUpdater) return;

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowDowngrade = false;
  autoUpdater.allowPrerelease = false;
  autoUpdater.logger = console;

  autoUpdater.on('checking-for-update', () => {
    emit({ status: 'checking', error: '' });
  });

  autoUpdater.on('update-available', (info) => {
    emit({
      status: 'available',
      availableVersion: info?.version || null,
      releaseNotes: normalizeReleaseNotes(info?.releaseNotes),
      progress: 0,
      transferredBytes: 0,
      totalBytes: 0,
      lastCheckedAt: new Date().toISOString(),
      error: '',
    });
  });

  autoUpdater.on('update-not-available', () => {
    emit({
      status: 'up-to-date',
      availableVersion: null,
      progress: 0,
      lastCheckedAt: new Date().toISOString(),
      error: '',
    });
  });

  autoUpdater.on('download-progress', (p) => {
    emit({
      status: 'downloading',
      progress: Math.max(0, Math.min(100, Math.round(Number(p?.percent) || 0))),
      transferredBytes: Number(p?.transferred) || 0,
      totalBytes: Number(p?.total) || 0,
      error: '',
    });
  });

  autoUpdater.on('update-downloaded', (info) => {
    emit({
      status: 'downloaded',
      availableVersion: info?.version || state.availableVersion,
      releaseNotes: normalizeReleaseNotes(info?.releaseNotes) || state.releaseNotes,
      progress: 100,
      lastCheckedAt: new Date().toISOString(),
      error: '',
    });
  });

  autoUpdater.on('error', (err) => {
    const message = String(err?.message || err || '');
    const isNetwork = NETWORK_ERROR_RE.test(message);
    if (isNetwork) {
      emit({
        status: 'offline',
        lastCheckedAt: new Date().toISOString(),
        error: 'لا يوجد اتصال بالإنترنت حالياً — سيتحقق البرنامج تلقائياً عند توفر الاتصال.',
      });
      return;
    }
    emit({
      status: 'error',
      lastCheckedAt: new Date().toISOString(),
      error: message.slice(0, 240) || 'تعذر التحقق من التحديثات حالياً.',
    });
  });
}

async function checkForUpdates({ manual = false } = {}) {
  if (!state.supported || !autoUpdater) {
    return emit({
      status: 'dev',
      error: manual ? 'التحديث التلقائي يعمل فقط في النسخة المثبتة (Setup.exe).' : '',
    });
  }
  if (state.status === 'downloaded' || state.status === 'downloading') {
    return getState();
  }
  if (inFlightCheck) {
    return inFlightCheck;
  }

  inFlightCheck = (async () => {
    try {
      await autoUpdater.checkForUpdates();
    } catch (err) {
      const message = String(err?.message || err || '');
      const isNetwork = NETWORK_ERROR_RE.test(message);
      emit({
        status: isNetwork ? 'offline' : 'error',
        lastCheckedAt: new Date().toISOString(),
        error: isNetwork
          ? 'لا يوجد اتصال بالإنترنت حالياً — سيتحقق البرنامج تلقائياً عند توفر الاتصال.'
          : message.slice(0, 240) || 'تعذر التحقق من التحديثات حالياً.',
      });
    } finally {
      inFlightCheck = null;
    }
    return getState();
  })();

  return inFlightCheck;
}

function installUpdateNow() {
  if (!state.supported || !autoUpdater || state.status !== 'downloaded') {
    return false;
  }
  try {
    beforeInstall?.();
    autoUpdater.quitAndInstall(false, true);
    return true;
  } catch (err) {
    emit({
      status: 'error',
      error: String(err?.message || err || 'تعذر تشغيل المثبت للتحديث.'),
    });
    return false;
  }
}

function init(options = {}) {
  if (initialized) return;
  initialized = true;

  getMainWindow = options.getMainWindow || (() => null);
  onStateChange = options.onStateChange || null;
  beforeInstall = options.beforeInstall || null;

  if (options.isSmokeExit || !state.supported || !autoUpdater) {
    return;
  }

  wireEvents();

  startupTimer = setTimeout(() => {
    checkForUpdates({ manual: false });
  }, INITIAL_CHECK_DELAY_MS);
  if (startupTimer.unref) startupTimer.unref();

  intervalTimer = setInterval(() => {
    checkForUpdates({ manual: false });
  }, PERIODIC_CHECK_INTERVAL_MS);
  if (intervalTimer.unref) intervalTimer.unref();
}

function dispose() {
  if (startupTimer) {
    clearTimeout(startupTimer);
    startupTimer = null;
  }
  if (intervalTimer) {
    clearInterval(intervalTimer);
    intervalTimer = null;
  }
}

module.exports = {
  init,
  dispose,
  getState,
  checkForUpdates,
  installUpdateNow,
};
