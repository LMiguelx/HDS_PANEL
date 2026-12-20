const { app, BrowserWindow, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const { autoUpdater } = require('electron-updater');

const APP_DIR = path.join(__dirname, '../dist/hdsapp-frontend/browser');

// Fondo de la ventana mientras carga: el grafito de la barra (--topbar-bg),
// así no hay destello blanco al abrir.
const WINDOW_BG = '#17161c';

// Ícono de Hispánica para la ventana y la barra de tareas (también en
// `npm run electron`; el .exe empaquetado usa build/icon.ico, que es el mismo).
const WINDOW_ICON = path.join(APP_DIR, 'favicon.ico');

// ---- Zoom (Ctrl +, Ctrl −, Ctrl 0), recordado entre sesiones ----
const ZOOM_FILE = path.join(app.getPath('userData'), 'window-state.json');
const ZOOM_STEP = 0.1;
const ZOOM_MIN = 0.5;
const ZOOM_MAX = 2;

function readZoom() {
  try {
    const { zoomFactor } = JSON.parse(fs.readFileSync(ZOOM_FILE, 'utf8'));
    if (typeof zoomFactor === 'number' && zoomFactor >= ZOOM_MIN && zoomFactor <= ZOOM_MAX) {
      return zoomFactor;
    }
  } catch {
    /* Sin archivo o ilegible: zoom normal. */
  }
  return 1;
}

function saveZoom(zoomFactor) {
  try {
    fs.writeFileSync(ZOOM_FILE, JSON.stringify({ zoomFactor }));
  } catch {
    /* No se pudo guardar: vale para esta sesión. */
  }
}

function setZoom(webContents, zoomFactor) {
  const next = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(zoomFactor * 10) / 10));
  webContents.setZoomFactor(next);
  saveZoom(next);
}

function handleZoomKeys(win) {
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || !(input.control || input.meta)) return;
    const wc = win.webContents;
    const key = input.key;
    if (key === '+' || key === '=' || input.code === 'NumpadAdd') {
      setZoom(wc, wc.getZoomFactor() + ZOOM_STEP);
    } else if (key === '-' || input.code === 'NumpadSubtract') {
      setZoom(wc, wc.getZoomFactor() - ZOOM_STEP);
    } else if (key === '0' || input.code === 'Numpad0') {
      setZoom(wc, 1);
    } else {
      return;
    }
    event.preventDefault();
  });
}

// ---- Enlaces externos: se abren en el navegador del sistema ----
function isExternal(url) {
  return /^https?:\/\//i.test(url);
}

function handleExternalLinks(win) {
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isExternal(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (isExternal(url)) {
      event.preventDefault();
      void shell.openExternal(url);
    }
  });
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1366,
    height: 768,
    minWidth: 1024,
    minHeight: 640,
    show: false,
    backgroundColor: WINDOW_BG,
    icon: WINDOW_ICON,
    webPreferences: { contextIsolation: true },
  });

  handleZoomKeys(win);
  handleExternalLinks(win);

  win.webContents.on('did-finish-load', () => {
    win.webContents.setZoomFactor(readZoom());
  });

  win.once('ready-to-show', () => {
    win.maximize();
    win.show();
  });

  win.loadFile(path.join(APP_DIR, 'index.html'));
}

// Mismo id que build.appId: Windows agrupa la ventana con el ícono del .exe.
app.setAppUserModelId('pe.hispanica.panel');

app.whenReady().then(() => {
  createWindow();
  if (app.isPackaged) {
    autoUpdater.checkForUpdatesAndNotify().catch(() => {});
  }
});

app.on('window-all-closed', () => app.quit());
