'use strict';

const { app } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const DEFAULTS = {
  keybind: 'SUPER ALT P',
  autostart: false,
  fit: 'cover',
  muted: true,
  lastWallpaper: null
};

function file() {
  return path.join(app.getPath('userData'), 'config.json');
}

function read() {
  try {
    const saved = JSON.parse(fs.readFileSync(file(), 'utf8'));
    return { ...DEFAULTS, ...saved };
  } catch {
    return { ...DEFAULTS };
  }
}

function write(patch) {
  const next = { ...read(), ...(patch || {}) };
  fs.mkdirSync(app.getPath('userData'), { recursive: true });
  fs.writeFileSync(file(), JSON.stringify(next, null, 2), 'utf8');
  return next;
}

module.exports = { read, write, file };
