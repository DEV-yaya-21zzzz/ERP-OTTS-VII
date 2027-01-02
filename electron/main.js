const path = require('path');
const fs = require('fs');
const {
  app,
  BrowserWindow,
  Menu,
  Tray,
  dialog,
  ipcMain,
  nativeImage,
  screen,
  session,
  shell,
} = require('electron');

try {
  process.env.ERP_DOCUMENTS_DIR = app.getPath('documents');
} catch {
  /* fallback handled in invoiceNaming */
}

const { startServer } = require('../server/src/index');
const db = require('../server/src/db');
const { sanitizeAppSettings } = require('../server/src/utils/fiscal');
const {
  getDefaultInvoicesRoot,
  isOutsideUserProfile,
} = require('../server/src/utils/invoiceNaming');
const updater = require('./updater');

const PORT = Number(process.env.PORT) || 5050;
const HOST = process.env.HOST || '127.0.0.1';
const APP_ORIGIN = `http://127.0.0.1:${PORT}`;
const SMOKE_EXIT = process.argv.includes('--smoke-exit');

let mainWindow = null;
let customerWindow = null;
let tray = null;
let httpServer = null;
let forceQuit = false;
let latestDisplayState = null;
let shutdownCompleted = false;

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (!mainWindow.isVisible()) mainWindow.show();
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

function readDesktopConfig() {
  try {
    if (!db || !db.open) return sanitizeAppSettings({});
    const row = db.prepare("SELECT config_json FROM app_settings WHERE id = 'default'").get();
    return sanitizeAppSettings(row ? JSON.parse(row.config_json || '{}') : {});
  } catch {
    return sanitizeAppSettings({});
  }
}

function isAllowedNavigation(targetUrl) {
  try {
    const parsed = new URL(targetUrl);
    return (
      (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost') &&
      Number(parsed.port || 80) === PORT &&
      parsed.protocol === 'http:'
    );
  } catch {
    return false;
  }
}

function resolveWindowIcon() {
  const ico = path.join(__dirname, '..', 'app.ico');
  if (fs.existsSync(ico)) return ico;
  const png = path.join(__dirname, '..', 'client', 'public', 'favicon.png');
  if (fs.existsSync(png)) return png;
  return undefined;
}

function runRotatingAutoBackup(keepCount) {
  try {
    if (!db || !db.open || SMOKE_EXIT || !keepCount || keepCount <= 0) return;
    const backupDir = path.join(db.DATA_DIR, 'backups');
    fs.mkdirSync(backupDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const dest = path.join(backupDir, `auto-${stamp}.sqlite`);
    db.exec(`VACUUM INTO '${dest.replace(/'/g, "''")}'`);

    const autoFiles = fs
      .readdirSync(backupDir)
      .filter((name) => name.startsWith('auto-') && name.endsWith('.sqlite'))
      .sort()
      .reverse();

    for (const stale of autoFiles.slice(keepCount)) {
      try {
        fs.unlinkSync(path.join(backupDir, stale));
      } catch {
        /* ignore stale file cleanup error */
      }
    }
  } catch (err) {
    console.warn('Auto-backup warning:', err.message);
  }
}

function getSecondaryDisplay() {
  const primary = screen.getPrimaryDisplay();
  const all = screen.getAllDisplays();
  return all.find((d) => d.id !== primary.id) || null;
}

function openCustomerDisplay({ preview = false } = {}) {
  if (SMOKE_EXIT) return false;
  const cfg = readDesktopConfig();
  if (!cfg.enableCustomerDisplay && !preview) return false;

  const secondary = getSecondaryDisplay();
  if (!secondary && !preview) return false;

  if (customerWindow && !customerWindow.isDestroyed()) {
    customerWindow.focus();
    return true;
  }

  const targetBounds = secondary ? secondary.bounds : { width: 960, height: 640 };

  customerWindow = new BrowserWindow({
    x: targetBounds.x,
    y: targetBounds.y,
    width: targetBounds.width,
    height: targetBounds.height,
    fullscreen: Boolean(secondary),
    frame: !secondary,
    title: 'ERP-OTTS — شاشة الزبون',
    backgroundColor: '#f5f5f7',
    icon: resolveWindowIcon(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      devTools: !app.isPackaged,
    },
  });

  customerWindow.webContents.on('will-navigate', (event, url) => {
    if (!isAllowedNavigation(url)) event.preventDefault();
  });

  customerWindow.webContents.once('did-finish-load', () => {
    if (latestDisplayState && customerWindow && !customerWindow.isDestroyed()) {
      customerWindow.webContents.send('customer-display:state', latestDisplayState);
    }
  });

  customerWindow.on('closed', () => {
    customerWindow = null;
  });

  customerWindow.loadURL(`${APP_ORIGIN}/customer-display`);
  return true;
}

function buildTrayMenu(updaterState = null) {
  const readyVersion = updaterState?.status === 'downloaded' ? updaterState.availableVersion : null;
  const items = [
    {
      label: 'فتح ERP-OTTS',
      click: () => {
        if (!mainWindow || mainWindow.isDestroyed()) {
          createWindow();
        } else {
          mainWindow.show();
          if (mainWindow.isMinimized()) mainWindow.restore();
          mainWindow.focus();
        }
      },
    },
    {
      label: 'شاشة الزبون الثانية',
      click: () => openCustomerDisplay({ preview: true }),
    },
  ];
  if (readyVersion) {
    items.push(
      { type: 'separator' },
      {
        label: `إعادة التشغيل وتثبيت التحديث v${readyVersion}`,
        click: () => updater.installUpdateNow(),
      }
    );
  }
  items.push(
    { type: 'separator' },
    {
      label: 'إغلاق الخادم والخروج نهائياً',
      click: () => {
        forceQuit = true;
        app.quit();
      },
    }
  );
  return Menu.buildFromTemplate(items);
}

function updateTrayForState(updaterState) {
  if (!tray) return;
  try {
    const readyVersion = updaterState?.status === 'downloaded' ? updaterState.availableVersion : null;
    tray.setToolTip(
      readyVersion
        ? `ERP-OTTS (Port ${PORT}) — تحديث جاهز v${readyVersion}`
        : `ERP-OTTS (Port ${PORT})`
    );
    tray.setContextMenu(buildTrayMenu(updaterState));
  } catch (err) {
    console.warn('Tray update warning:', err.message);
  }
}

function setupTray() {
  if (SMOKE_EXIT || tray) return;
  try {
    const iconPath = resolveWindowIcon();
    const img = iconPath ? nativeImage.createFromPath(iconPath) : nativeImage.createEmpty();
    tray = new Tray(img);
    tray.setToolTip(`ERP-OTTS (Port ${PORT})`);
    tray.setContextMenu(buildTrayMenu(updater.getState()));
    tray.on('double-click', () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.show();
        mainWindow.focus();
      }
    });
  } catch (err) {
    console.warn('Tray setup warning:', err.message);
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1366,
    height: 850,
    minWidth: 960,
    minHeight: 640,
    show: false,
    title: 'ERP-OTTS — نظام إدارة المحلات ونقاط البيع',
    backgroundColor: '#f5f5f7',
    icon: resolveWindowIcon(),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      devTools: !app.isPackaged,
    },
  });

  mainWindow.once('ready-to-show', () => {
    if (!SMOKE_EXIT) {
      mainWindow.show();
      openCustomerDisplay({ preview: false });
    }
  });

  mainWindow.on('close', (event) => {
    if (forceQuit || SMOKE_EXIT) return;
    const cfg = readDesktopConfig();
    if (cfg.closeToTray && tray) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!isAllowedNavigation(url)) {
      event.preventDefault();
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' || (parsed.protocol === 'http:' && isAllowedNavigation(url))) {
        shell.openExternal(url);
      }
    } catch {
      /* ignore invalid url */
    }
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  if (SMOKE_EXIT) {
    mainWindow.webContents.once('did-finish-load', async () => {
      const title = await mainWindow.webContents.executeJavaScript('document.title');
      const dir = await mainWindow.webContents.executeJavaScript('document.documentElement.dir');
      const hasElectronBridge = await mainWindow.webContents.executeJavaScript(
        'Boolean(window.electronApp?.isElectron)'
      );
      console.log('ELECTRON_SMOKE_OK', JSON.stringify({ title, dir, hasElectronBridge }));
      forceQuit = true;
      app.quit();
    });
  }

  mainWindow.loadURL(APP_ORIGIN);
}

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);

  session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => {
    callback(false);
  });

  ipcMain.handle('erp:sync-customer-display', (_event, payload) => {
    latestDisplayState = payload;
    if (customerWindow && !customerWindow.isDestroyed()) {
      customerWindow.webContents.send('customer-display:state', payload);
    }
    return true;
  });

  ipcMain.handle('erp:open-customer-display', (_event, options) => {
    return openCustomerDisplay({ preview: Boolean(options?.preview) });
  });

  ipcMain.handle('erp:get-displays', () => {
    return {
      total: screen.getAllDisplays().length,
      hasSecondary: Boolean(getSecondaryDisplay()),
    };
  });

  ipcMain.handle('erp:get-invoices-path-info', () => {
    return {
      defaultPath: getDefaultInvoicesRoot(),
      documentsDir: process.env.ERP_DOCUMENTS_DIR || app.getPath('documents'),
    };
  });

  ipcMain.handle('erp:check-folder-profile', (_event, folderPath) => {
    return {
      outsideProfile: isOutsideUserProfile(folderPath),
    };
  });

  ipcMain.handle('erp:pick-invoices-folder', async (_event, options = {}) => {
    const startDir = options?.defaultPath && fs.existsSync(options.defaultPath)
      ? options.defaultPath
      : getDefaultInvoicesRoot();
    const res = await dialog.showOpenDialog(mainWindow || undefined, {
      title: options?.title || 'اختر مجلد حفظ الفواتير',
      defaultPath: startDir,
      properties: ['openDirectory', 'createDirectory'],
    });
    if (res.canceled || !res.filePaths || res.filePaths.length === 0) {
      return { canceled: true };
    }
    const selectedPath = res.filePaths[0];
    return {
      canceled: false,
      path: selectedPath,
      outsideProfile: isOutsideUserProfile(selectedPath),
    };
  });

  ipcMain.handle('erp:show-in-folder', async (_event, targetPath) => {
    if (!targetPath) return false;
    const resolved = path.resolve(String(targetPath));
    if (fs.existsSync(resolved)) {
      shell.showItemInFolder(resolved);
      return true;
    }
    const parent = path.dirname(resolved);
    if (fs.existsSync(parent)) {
      await shell.openPath(parent);
      return true;
    }
    return false;
  });

  ipcMain.handle('erp:render-html-to-png', async (_event, { html, widthPx = 794, heightPx = 1123, autoHeight = false } = {}) => {
    if (!html || typeof html !== 'string') {
      throw new Error('Missing HTML payload for PNG export');
    }
    const w = Math.max(160, Math.min(2400, Math.round(Number(widthPx) || 794)));
    const initialH = Math.max(160, Math.min(4800, Math.round(Number(heightPx) || 1123)));
    let captureWin = null;
    try {
      captureWin = new BrowserWindow({
        show: false,
        width: w,
        height: initialH,
        enableLargerThanScreen: true,
        backgroundColor: '#ffffff',
        webPreferences: {
          offscreen: true,
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
        },
      });
      await captureWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
      const targetHeight = await captureWin.webContents.executeJavaScript(`
        (async () => {
          if (document.fonts && document.fonts.ready) {
            await document.fonts.ready;
          }
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          return Math.max(${initialH}, Math.ceil(document.documentElement.scrollHeight));
        })()
      `);
      if (autoHeight && targetHeight > initialH) {
        const clampedH = Math.min(6000, Math.ceil(targetHeight));
        captureWin.setSize(w, clampedH);
        await new Promise((r) => setTimeout(r, 60));
      } else {
        await new Promise((r) => setTimeout(r, 40));
      }
      const image = await captureWin.webContents.capturePage();
      const pngBuffer = image.toPNG();
      return {
        base64: pngBuffer.toString('base64'),
        width: image.getSize().width,
        height: image.getSize().height,
      };
    } finally {
      if (captureWin && !captureWin.isDestroyed()) {
        captureWin.destroy();
      }
    }
  });

  ipcMain.handle('erp:updater-get-state', () => updater.getState());
  ipcMain.handle('erp:updater-check', () => updater.checkForUpdates({ manual: true }));
  ipcMain.handle('erp:updater-install', () => updater.installUpdateNow());

  screen.on('display-removed', () => {
    if (customerWindow && !customerWindow.isDestroyed() && !getSecondaryDisplay()) {
      customerWindow.close();
      customerWindow = null;
    }
  });

  screen.on('display-added', () => {
    openCustomerDisplay({ preview: false });
  });

  try {
    httpServer = await startServer({ port: PORT, host: process.env.HOST || undefined });
    setupTray();
    createWindow();
    updater.init({
      getMainWindow: () => mainWindow,
      isSmokeExit: SMOKE_EXIT,
      onStateChange: updateTrayForState,
      beforeInstall: () => {
        forceQuit = true;
      },
    });
  } catch (err) {
    console.error('Electron failed to start backend server:', err);
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0 && httpServer) {
    createWindow();
  } else if (mainWindow) {
    mainWindow.show();
    mainWindow.focus();
  }
});

app.on('window-all-closed', () => {
  const cfg = readDesktopConfig();
  if (!SMOKE_EXIT && !forceQuit && cfg.closeToTray && tray) {
    return;
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  forceQuit = true;
  if (shutdownCompleted) return;
  shutdownCompleted = true;

  try {
    updater.dispose();
  } catch {
    /* ignore */
  }

  try {
    const cfg = readDesktopConfig();
    runRotatingAutoBackup(cfg.autoBackupCount ?? 7);
  } catch {
    /* ignore */
  }
  try {
    if (tray) {
      tray.destroy();
      tray = null;
    }
  } catch {
    /* ignore */
  }
  try {
    if (customerWindow && !customerWindow.isDestroyed()) {
      customerWindow.destroy();
      customerWindow = null;
    }
  } catch {
    /* ignore */
  }
  try {
    if (httpServer) httpServer.close();
  } catch {
    /* ignore close error */
  }
  try {
    if (db && db.open) db.close();
  } catch {
    /* ignore db close error */
  }
});
