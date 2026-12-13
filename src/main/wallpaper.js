'use strict';

const { spawn, spawnSync } = require('node:child_process');

let current = null;
let player = null;

// Image back ends, in the order we try them. awww is a fork of swww.
const IMAGE_TOOLS = [
  { cli: 'awww', daemon: 'awww-daemon' },
  { cli: 'swww', daemon: 'swww-daemon' }
];

const RESIZE = { cover: 'crop', contain: 'fit', fill: 'stretch' };

function has(cmd) {
  return spawnSync('sh', ['-c', `command -v ${cmd} >/dev/null 2>&1`]).status === 0;
}

function running(name) {
  return spawnSync('pgrep', ['-x', name]).status === 0;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function ensureDaemon(tool) {
  if (running(tool.daemon)) return true;
  try {
    const child = spawn(tool.daemon, [], { stdio: 'ignore', detached: true });
    child.on('error', () => {});
    child.unref();
  } catch {
    return false;
  }
  for (let attempt = 0; attempt < 20; attempt += 1) {
    await sleep(150);
    if (running(tool.daemon)) return true;
  }
  return false;
}

function run(cmd, args) {
  const result = spawnSync(cmd, args, { encoding: 'utf8' });
  return { ok: result.status === 0, stderr: (result.stderr || '').trim() };
}

function stopPlayer() {
  if (player) {
    try {
      player.kill('SIGTERM');
    } catch {
      player = null;
    }
    player = null;
  }
}

function startPlayer(item, muted) {
  return new Promise((resolve) => {
    const options = muted ? 'loop --no-audio' : 'loop';
    let settled = false;
    let child;
    try {
      child = spawn('mpvpaper', ['-o', options, '*', item.file], { stdio: 'ignore' });
    } catch {
      resolve({ ok: false, message: 'mpvpaper could not start.' });
      return;
    }
    child.on('error', () => {
      if (settled) return;
      settled = true;
      resolve({ ok: false, message: 'mpvpaper is not installed. Install it, then apply again.' });
    });
    child.on('exit', (code) => {
      if (settled) {
        if (player === child) player = null;
        return;
      }
      settled = true;
      resolve(
        code === 0
          ? { ok: false, message: 'mpvpaper exited. Start the file with mpvpaper in a terminal to see why.' }
          : { ok: false, message: 'mpvpaper could not play this file.' }
      );
    });
    setTimeout(() => {
      if (settled) return;
      settled = true;
      player = child;
      resolve({ ok: true });
    }, 900);
  });
}

function markApplied(item) {
  current = { id: item.id, name: item.name, type: item.type, file: item.file, live: item.type !== 'image' };
  return {
    ok: true,
    message:
      item.type === 'image' ? `${item.name} is now your wallpaper.` : `${item.name} is playing on your desktop.`,
    status: current
  };
}

async function apply(item, options = {}) {
  if (!item) return { ok: false, message: 'Wallpaper not found.' };
  const muted = options.muted !== false;

  if (item.type !== 'image') {
    stopPlayer();
    if (!has('mpvpaper')) {
      return { ok: false, message: 'Live wallpapers need mpvpaper. Install it, then apply again.' };
    }
    const started = await startPlayer(item, muted);
    if (!started.ok) return started;
    return markApplied(item);
  }

  stopPlayer();

  const resize = RESIZE[options.fit] || 'crop';
  let detail = '';

  // swww / awww need their daemon. Start it if it is not up yet.
  for (const tool of IMAGE_TOOLS) {
    if (!has(tool.cli)) continue;
    if (!(await ensureDaemon(tool))) {
      detail = `${tool.daemon} did not start.`;
      continue;
    }
    const result = run(tool.cli, ['img', item.file, '--resize', resize]);
    if (result.ok) return markApplied(item);
    detail = result.stderr || `${tool.cli} could not set this image.`;
  }

  if (has('hyprctl') && running('hyprpaper')) {
    run('hyprctl', ['hyprpaper', 'preload', item.file]);
    if (run('hyprctl', ['hyprpaper', 'wallpaper', `,${item.file}`]).ok) return markApplied(item);
  }

  if (has('feh') && run('feh', ['--bg-fill', item.file]).ok) return markApplied(item);

  // gsettings only changes the GNOME desktop, not a Wayland compositor.
  if (has('gsettings') && /gnome|unity|cinnamon|budgie/i.test(process.env.XDG_CURRENT_DESKTOP || '')) {
    const uri = `file://${item.file}`;
    const set = run('gsettings', ['set', 'org.gnome.desktop.background', 'picture-uri', uri]);
    run('gsettings', ['set', 'org.gnome.desktop.background', 'picture-uri-dark', uri]);
    if (set.ok) return markApplied(item);
  }

  if (detail) return { ok: false, message: `Image wallpaper failed: ${detail}` };
  return { ok: false, message: 'Install swww, awww, hyprpaper or feh to set image wallpapers.' };
}

function stop() {
  stopPlayer();
  current = null;
  return { ok: true, message: 'Wallpaper stopped.' };
}

function status() {
  return current;
}

module.exports = { apply, stop, status };
