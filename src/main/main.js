'use strict';

const { app, BrowserWindow, ipcMain, dialog, shell, globalShortcut, clipboard } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const config = require('./config');
const library = require('./library');
const wallpaper = require('./wallpaper');
const autostart = require('./autostart');

app.setName('purrfect');
app.setPath('userData', path.join(app.getPath('appData'), 'purrfect'));

const args = process.argv.slice(1);
const startHidden = args.includes('--hidden');
const startToggle = args.includes('--toggle');

if (args.includes('--version') || args.includes('-v')) {
  process.stdout.write(`${app.getVersion()}\n`);
  app.exit(0);
}

let mainWindow = null;
let quitting = false;
let keybindState = { ok: false, message: 'No shortcut set.' };

const MODIFIERS = {
  super: 'SUPER',
  meta: 'SUPER',
  win: 'SUPER',
  ctrl: 'CTRL',
  control: 'CTRL',
  alt: 'ALT',
  shift: 'SHIFT'
};

function splitBind(bind) {
  return String(bind || '')
    .split(/[\s+]+/)
    .filter(Boolean);
}

function toAccelerator(bind) {
  return splitBind(bind)
    .map((part) => {
      const key = part.toLowerCase();
      if (key === 'super' || key === 'meta' || key === 'win') return 'Super';
      if (key === 'ctrl' || key === 'control') return 'Control';
      if (key === 'alt') return 'Alt';
      if (key === 'shift') return 'Shift';
      return part.length === 1 ? part.toUpperCase() : part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
    })
    .join('+');
}

function hyprlandBind(bind) {
  const parts = splitBind(bind);
  if (parts.length === 0) return '';
  const key = parts.pop();
  const mods = parts.map((part) => MODIFIERS[part.toLowerCase()] || part.toUpperCase());
  return `bind = ${mods.join(' ')}, ${key.toUpperCase()}, exec, purrfect --toggle`;
}

function withUrls(items) {
  return items.map((item) => ({ ...item, url: pathToFileURL(item.file).href }));
}

function showWindow() {
  if (!mainWindow) return;
  mainWindow.show();
  mainWindow.focus();
}

function toggleWindow() {
  if (!mainWindow) return;
  if (mainWindow.isVisible()) mainWindow.hide();
  else showWindow();
}

function applyKeybind(bind) {
  globalShortcut.unregisterAll();
  if (!splitBind(bind).length) {
    keybindState = { ok: false, message: 'No shortcut set.' };
    return keybindState;
  }
  const accelerator = toAccelerator(bind);
  try {
    const registered = globalShortcut.register(accelerator, toggleWindow);
    keybindState = registered
      ? { ok: true, message: `${accelerator} opens Purrfect.` }
      : { ok: false, message: `${accelerator} is taken by another app. Use the bind line in your compositor.` };
  } catch (error) {
    keybindState = { ok: false, message: `${accelerator} needs a compositor bind on Wayland.` };
  }
  return keybindState;
}

function settingsPayload() {
  const saved = config.read();
  return {
    config: saved,
    keybind: keybindState,
    hyprland: hyprlandBind(saved.keybind),
    autostart: autostart.isEnabled(),
    folder: library.root()
  };
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1180,
    height: 760,
    minWidth: 940,
    minHeight: 600,
    backgroundColor: '#0a0a0a',
    title: 'Purrfect',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));

  mainWindow.once('ready-to-show', () => {
    if (!startHidden) mainWindow.show();
  });

  mainWindow.on('close', (event) => {
    if (quitting) return;
    event.preventDefault();
    mainWindow.hide();
  });

  mainWindow.on('focus', () => {
    if (mainWindow) mainWindow.webContents.send('window:focus');
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function registerHandlers() {
  ipcMain.handle('library:list', () => withUrls(library.list()));

  ipcMain.handle('library:import', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Add wallpapers to Purrfect',
      buttonLabel: 'Add',
      properties: ['openFile', 'multiSelections'],
      filters: [
        {
          name: 'Wallpapers (MP4, GIF, images)',
          extensions: ['mp4', 'webm', 'mov', 'm4v', 'mkv', 'gif', 'png', 'jpg', 'jpeg', 'webp', 'bmp', 'avif']
        },
        { name: 'Video', extensions: ['mp4', 'webm', 'mov', 'm4v', 'mkv'] },
        { name: 'GIF', extensions: ['gif'] },
        { name: 'Image', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'avif'] }
      ]
    });
    if (result.canceled || result.filePaths.length === 0) {
      return { items: withUrls(library.list()), added: 0 };
    }
    const items = library.importFiles(result.filePaths);
    return { items: withUrls(items), added: result.filePaths.length };
  });

  ipcMain.handle('library:remove', async (_event, id) => {
    const applied = wallpaper.status();
    if (applied && applied.id === id) wallpaper.stop();
    const result = library.remove(id);
    return { ok: result.ok, items: withUrls(result.items) };
  });

  ipcMain.handle('wallpaper:apply', async (_event, id, options) => {
    const item = library.get(id);
    const result = await wallpaper.apply(item, options || {});
    if (result.ok && item) {
      config.write({
        lastWallpaper: item.file,
        fit: options && options.fit ? options.fit : config.read().fit,
        muted: options && typeof options.muted === 'boolean' ? options.muted : config.read().muted
      });
    }
    return result;
  });

  ipcMain.handle('wallpaper:stop', () => wallpaper.stop());
  ipcMain.handle('wallpaper:status', () => wallpaper.status());

  ipcMain.handle('settings:get', () => settingsPayload());

  ipcMain.handle('settings:set', (_event, patch) => {
    const next = config.write(patch || {});
    if (patch && 'keybind' in patch) applyKeybind(next.keybind);
    if (patch && 'autostart' in patch) {
      if (next.autostart) autostart.enable();
      else autostart.disable();
    }
    return settingsPayload();
  });

  ipcMain.handle('app:folder', () => library.ensure());
  ipcMain.handle('app:openFolder', () => shell.openPath(library.ensure()));
  ipcMain.handle('app:reveal', (_event, id) => {
    const item = library.get(id);
    if (item) shell.showItemInFolder(item.file);
    return true;
  });
  ipcMain.handle('app:copy', (_event, text) => {
    clipboard.writeText(String(text || ''));
    return true;
  });
  ipcMain.handle('app:hide', () => {
    if (mainWindow) mainWindow.hide();
    return true;
  });
  ipcMain.handle('app:quit', () => {
    quitting = true;
    app.quit();
    return true;
  });
}

function restoreLastWallpaper() {
  const saved = config.read();
  if (!saved.lastWallpaper) return;
  if (!fs.existsSync(saved.lastWallpaper)) return;
  const item = library.get(path.basename(saved.lastWallpaper));
  if (!item) return;
  setTimeout(() => {
    wallpaper.apply(item, { fit: saved.fit, muted: saved.muted }).catch(() => {});
  }, 1200);
}

const locked = app.requestSingleInstanceLock();

if (!locked) {
  app.quit();
} else {
  app.on('second-instance', (_event, commandLine) => {
    if (commandLine.includes('--toggle')) toggleWindow();
    else showWindow();
  });

  app.whenReady().then(() => {
    library.ensure();
    config.write({});
    keybindState = applyKeybind(config.read().keybind);
    registerHandlers();
    createWindow();

    if (startToggle && mainWindow) {
      mainWindow.once('ready-to-show', () => showWindow());
    }

    if (config.read().autostart && !autostart.isEnabled()) autostart.enable();
    restoreLastWallpaper();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
}

app.on('before-quit', () => {
  quitting = true;
  globalShortcut.unregisterAll();
  wallpaper.stop();
});
