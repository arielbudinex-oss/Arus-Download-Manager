'use strict';

const { app, BrowserWindow, Menu, Notification, Tray, clipboard, dialog, ipcMain, nativeImage, session, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

app.setName('Arus');
app.setAppUserModelId('com.arus.downloadmanager');

const gotLock = app.requestSingleInstanceLock();
let mainWindow = null;
let tray = null;
let serverApp = null;
let isQuitting = false;
let clipboardTimer = null;
let lastClipboard = '';
let pendingUrl = process.argv.slice(1).find((arg) => /^https?:\/\//i.test(arg)) || null;
const currentSettings = { clipboardWatch: true, notifications: true, minimizeToTray: true, launchAtLogin: true };

function showWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    if (serverApp) createWindow();
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function sendToRenderer(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function extensionSource() {
  if (!app.isPackaged) return path.join(app.getAppPath(), 'extension');
  return path.join(process.resourcesPath, 'app.asar.unpacked', 'extension');
}

function prepareExtension() {
  if (!app.isPackaged) return path.join(app.getAppPath(), 'extension');
  const source = extensionSource();
  const destination = path.join(app.getPath('userData'), 'extension');
  try {
    fs.rmSync(destination, { recursive: true, force: true });
    fs.cpSync(source, destination, { recursive: true });
    return destination;
  } catch (err) {
    console.error('Extension copy failed:', err);
    return source;
  }
}

async function createWindow() {
  if (!serverApp) return;
  const win = new BrowserWindow({
    width: 1180,
    height: 760,
    minWidth: 780,
    minHeight: 540,
    show: false,
    frame: false,
    backgroundColor: '#0a0c0f',
    icon: path.join(app.getAppPath(), 'assets', 'icon.ico'),
    title: 'Arus',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      devTools: !app.isPackaged
    }
  });
  mainWindow = win;
  win.removeMenu();

  win.once('ready-to-show', () => win.show());
  win.on('close', (event) => {
    if (!isQuitting && currentSettings.minimizeToTray && tray) {
      event.preventDefault();
      win.hide();
    }
  });
  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null;
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    let dest;
    try {
      dest = new URL(url);
    } catch {
      event.preventDefault();
      return;
    }
    if (!serverApp || dest.origin !== new URL(serverApp.url).origin) event.preventDefault();
  });
  win.webContents.on('did-finish-load', () => {
    if (pendingUrl) {
      sendToRenderer('add-link', pendingUrl);
      pendingUrl = null;
    }
  });

  await win.loadURL(serverApp.url);
}

function createTray() {
  if (tray) return;
  const iconPath = path.join(app.getAppPath(), 'assets', 'icon.ico');
  try {
    const image = nativeImage.createFromPath(iconPath);
    tray = new Tray(image.isEmpty() ? iconPath : image.resize({ width: 16, height: 16 }));
  } catch (err) {
    console.error('Tray unavailable:', err);
    return;
  }
  tray.setToolTip('Arus: download manager');
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Open Arus', click: showWindow },
      {
        label: 'New download',
        click: () => {
          showWindow();
          sendToRenderer('add-link', '');
        }
      },
      { type: 'separator' },
      { label: 'Pause all', click: () => serverApp?.engine.pauseAll() },
      { label: 'Resume all', click: () => serverApp?.engine.resumeAll() },
      { type: 'separator' },
      {
        label: 'Quit Arus',
        click: () => {
          isQuitting = true;
          app.quit();
        }
      }
    ])
  );
  tray.on('click', showWindow);
}

async function readClipboard() {
  try {
    const value = await clipboard.readText();
    return typeof value === 'string' ? value : '';
  } catch {
    return '';
  }
}

function startClipboardWatch() {
  let reading = false;
  const poll = async () => {
    if (reading) return;
    reading = true;
    try {
      if (!currentSettings.clipboardWatch || !mainWindow || mainWindow.isDestroyed()) return;
      const text = (await readClipboard()).trim();
      if (!text || text === lastClipboard) return;
      lastClipboard = text;
      if (!/^https?:\/\/\S+$/i.test(text)) return;
      if (!mainWindow.isVisible() || mainWindow.isFocused()) return;
      sendToRenderer('clipboard-link', text);
    } finally {
      reading = false;
    }
  };
  readClipboard().then((text) => {
    lastClipboard = text;
  });
  clipboardTimer = setInterval(poll, 1200);
  clipboardTimer.unref?.();
}

function trusted(event) {
  return Boolean(mainWindow && !mainWindow.isDestroyed() && event.sender === mainWindow.webContents);
}

function bindIpc() {
  ipcMain.on('window-control', (event, action) => {
    if (!trusted(event) || !mainWindow) return;
    if (action === 'minimize') mainWindow.minimize();
    else if (action === 'maximize') {
      if (mainWindow.isMaximized()) mainWindow.unmaximize();
      else mainWindow.maximize();
    } else if (action === 'close') mainWindow.close();
  });

  ipcMain.handle('pick-folder', async (event, current) => {
    if (!trusted(event) || !mainWindow) return null;
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Choose a download folder',
      defaultPath: typeof current === 'string' && current ? current : app.getPath('downloads'),
      properties: ['openDirectory', 'createDirectory']
    });
    return result.canceled ? null : result.filePaths[0] || null;
  });

  ipcMain.on('sync-settings', (event, incoming) => {
    if (!trusted(event) || !incoming) return;
    currentSettings.clipboardWatch = Boolean(incoming.clipboardWatch);
    currentSettings.notifications = Boolean(incoming.notifications);
    currentSettings.minimizeToTray = Boolean(incoming.minimizeToTray);
    currentSettings.launchAtLogin = incoming.launchAtLogin !== false;
  });

  ipcMain.handle('set-launch-at-login', (event, enabled) => {
    if (!trusted(event)) return false;
    if (!app.isPackaged) return Boolean(enabled);
    app.setLoginItemSettings({
      openAtLogin: Boolean(enabled),
      path: process.execPath,
      args: []
    });
    return app.getLoginItemSettings().openAtLogin;
  });

  ipcMain.on('notify', (event, payload) => {
    if (!trusted(event) || !currentSettings.notifications) return;
    if (!Notification.isSupported() || !payload) return;
    const title = String(payload.title || 'Arus').slice(0, 120);
    const body = String(payload.body || '').slice(0, 240);
    const notification = new Notification({
      title,
      body,
      icon: path.join(app.getAppPath(), 'assets', 'icon.png')
    });
    notification.on('click', showWindow);
    notification.show();
  });
}

async function boot() {
  const extensionDir = prepareExtension();
  process.env.ARUS_EXTENSION_DIR = extensionDir;

  const { start } = require('../server');
  const dataDir = path.join(app.getPath('userData'), 'data');
  serverApp = await start({ dataDir, port: Number(process.env.PORT) || 4477 });
  console.log(`Arus engine at ${serverApp.url}`);

  if (app.isPackaged) {
    app.setLoginItemSettings({
      openAtLogin: serverApp.store.data.settings.launchAtLogin !== false,
      path: process.execPath,
      args: []
    });
  }

  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(permission === 'clipboard-sanitized-write');
  });

  bindIpc();
  await createWindow();
  createTray();
  startClipboardWatch();
}

if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, argv) => {
    const url = argv.find((arg) => /^https?:\/\//i.test(arg)) || null;
    // Kalau jendela belum ada, showWindow() membuat baru secara async
    // (function showWindow di atas) sehingga 'add-link' di bawah terkirim ke
    // halaman yang belum selesai dimuat dan tautannya hilang tanpa jejak.
    // Titipkan ke pendingUrl supaya 'did-finish-load' yang mengirimkannya.
    const perluJendelaBaru = !mainWindow || mainWindow.isDestroyed();
    if (url && perluJendelaBaru) pendingUrl = url;
    showWindow();
    if (url && !perluJendelaBaru) sendToRenderer('add-link', url);
  });

  app.whenReady().then(async () => {
    try {
      await boot();
    } catch (err) {
      dialog.showErrorBox('Arus could not start', err?.stack || String(err));
      isQuitting = true;
      app.quit();
    }
  });

  app.on('activate', () => {
    if (!mainWindow && serverApp) createWindow();
    else showWindow();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });

  app.on('before-quit', () => {
    isQuitting = true;
    if (clipboardTimer) clearInterval(clipboardTimer);
    try {
      serverApp?.store.flush();
      serverApp?.close();
    } catch {
      /* the process is exiting */
    }
    tray?.destroy();
    tray = null;
  });
}
