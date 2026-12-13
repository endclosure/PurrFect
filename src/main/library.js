'use strict';

const { app } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const VIDEO = new Set(['.mp4', '.webm', '.mov', '.m4v', '.mkv', '.avi']);
const IMAGE = new Set(['.png', '.jpg', '.jpeg', '.webp', '.bmp', '.avif', '.jfif', '.tif', '.tiff']);

function root() {
  return path.join(app.getPath('pictures'), 'wallpapers');
}

function ensure() {
  const dir = root();
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function kindOf(fileName) {
  const ext = path.extname(fileName).toLowerCase();
  if (ext === '.gif') return 'gif';
  if (VIDEO.has(ext)) return 'video';
  if (IMAGE.has(ext)) return 'image';
  return null;
}

function list() {
  const dir = ensure();
  let names = [];
  try {
    names = fs.readdirSync(dir);
  } catch {
    return [];
  }
  const items = [];
  for (const name of names) {
    const type = kindOf(name);
    if (!type) continue;
    const file = path.join(dir, name);
    let stat;
    try {
      stat = fs.statSync(file);
    } catch {
      continue;
    }
    if (!stat.isFile()) continue;
    items.push({
      id: name,
      name: path.basename(name, path.extname(name)),
      type,
      file,
      size: stat.size,
      addedAt: stat.mtimeMs
    });
  }
  items.sort((a, b) => a.name.localeCompare(b.name));
  return items;
}

function get(id) {
  if (!id || path.basename(id) !== id) return null;
  const file = path.join(root(), id);
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile()) return null;
    return {
      id,
      name: path.basename(id, path.extname(id)),
      type: kindOf(id),
      file,
      size: stat.size,
      addedAt: stat.mtimeMs
    };
  } catch {
    return null;
  }
}

function freeName(dir, base, ext) {
  let candidate = path.join(dir, `${base}${ext}`);
  let index = 2;
  while (fs.existsSync(candidate)) {
    candidate = path.join(dir, `${base} ${index}${ext}`);
    index += 1;
  }
  return candidate;
}

function importFiles(filePaths) {
  const dir = ensure();
  for (const source of filePaths || []) {
    if (!kindOf(source)) continue;
    const base = path.basename(source, path.extname(source));
    const ext = path.extname(source).toLowerCase();
    const target = freeName(dir, base, ext);
    try {
      fs.copyFileSync(source, target);
    } catch {
      continue;
    }
  }
  return list();
}

function remove(id) {
  const item = get(id);
  if (item) {
    try {
      fs.rmSync(item.file, { force: true });
    } catch {
      return { ok: false, items: list() };
    }
  }
  return { ok: Boolean(item), items: list() };
}

module.exports = { root, ensure, list, get, importFiles, remove, kindOf };
