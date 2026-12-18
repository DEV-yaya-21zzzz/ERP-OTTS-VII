const path = require('path');
const fs = require('fs');
const { app, BrowserWindow, Menu, session, shell } = require('electron');
const { startServer } = require('../server/src/index');
const db = require('../server/src/db');

const PORT = Number(process.env.PORT) || 5050;
const HOST = process.env.HOST || '0.0.0.0';
const APP_ORIGIN = `http://127.0.0.1:${PORT}`;
const SMOKE_EXIT = process.argv.includes('--smoke-exit');

let mainWindow = null;
let httpServer = null;

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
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

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1366,
    height: 850,
    minWidth: 960,
    minHeight: 640,
    show: false,
    title: 'ERP-OTTS — نظام إدارة المحلات ونقاط البيع',
    backgroundColor: '#f7f6f2',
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
      const hasElectronBridge = await mainWindow.webContents.executeJavaScript('Boolean(window.electronApp?.isElectron)');
      console.log('ELECTRON_SMOKE_OK', JSON.stringify({ title, dir, hasElectronBridge }));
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

  try {
    httpServer = await startServer({ port: PORT, host: HOST });
    createWindow();
  } catch (err) {
    console.error('Electron failed to start backend server:', err);
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0 && httpServer) {
    createWindow();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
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
