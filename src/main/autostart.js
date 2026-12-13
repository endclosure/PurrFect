'use strict';

const { app } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

function dir() {
  const base = process.env.XDG_CONFIG_HOME || path.join(app.getPath('home'), '.config');
  return path.join(base, 'autostart');
}

function file() {
  return path.join(dir(), 'purrfect.desktop');
}

function execPath() {
  return process.env.APPIMAGE || process.execPath;
}

function enable() {
  fs.mkdirSync(dir(), { recursive: true });
  const entry = [
    '[Desktop Entry]',
    'Type=Application',
    'Name=Purrfect',
    'Comment=Live wallpaper engine',
    `Exec="${execPath()}" --hidden`,
    'Terminal=false',
    'X-GNOME-Autostart-enabled=true',
    'StartupWMClass=purrfect',
    ''
  ].join('\n');
  fs.writeFileSync(file(), entry, 'utf8');
  return file();
}

function disable() {
  fs.rmSync(file(), { force: true });
  return true;
}

function isEnabled() {
  return fs.existsSync(file());
}

module.exports = { enable, disable, isEnabled, file };
