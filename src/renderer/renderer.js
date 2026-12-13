'use strict';

const api = window.purrfect;

const state = {
  items: [],
  selected: null,
  applied: null,
  search: '',
  config: { keybind: 'SUPER ALT P', fit: 'cover', muted: true, autostart: false },
  keybind: { ok: false, message: '' },
  hyprland: '',
  folder: ''
};

const $ = (id) => document.getElementById(id);

function formatSize(bytes) {
  if (!bytes) return '—';
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(value >= 10 || unit === 0 ? 0 : 1)} ${units[unit]}`;
}

function typeLabel(type) {
  if (type === 'video') return 'VIDEO';
  if (type === 'gif') return 'GIF';
  return 'IMAGE';
}

let toastTimer = null;

function toast(message) {
  const node = $('toast');
  node.textContent = message;
  node.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    node.hidden = true;
  }, 3200);
}

function makeMedia(item, className) {
  if (item.type === 'video') {
    const video = document.createElement('video');
    video.className = className;
    video.src = item.url;
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.preload = 'metadata';
    return video;
  }
  const img = document.createElement('img');
  img.className = className;
  img.src = item.url;
  img.alt = item.name;
  return img;
}

function visibleItems() {
  const query = state.search.trim().toLowerCase();
  if (!query) return state.items;
  return state.items.filter((item) => item.name.toLowerCase().includes(query));
}

function renderGrid() {
  const grid = $('grid');
  const empty = $('empty');
  const items = visibleItems();

  grid.textContent = '';
  $('count').textContent = String(state.items.length);

  if (state.items.length === 0) {
    grid.hidden = true;
    empty.hidden = false;
    $('emptyPath').textContent = state.folder;
    return;
  }

  empty.hidden = true;
  grid.hidden = false;

  for (const item of items) {
    const card = document.createElement('div');
    card.className = `card${state.selected && state.selected.id === item.id ? ' selected' : ''}`;
    card.title = item.name;

    const media = makeMedia(item, 'card-media');
    card.appendChild(media);

    const shade = document.createElement('div');
    shade.className = 'card-shade';
    card.appendChild(shade);

    const label = document.createElement('div');
    label.className = 'card-label';
    const badge = document.createElement('span');
    badge.className = 'badge';
    badge.textContent = typeLabel(item.type);
    const name = document.createElement('span');
    name.textContent = item.name;
    label.append(badge, name);
    card.appendChild(label);

    const remove = document.createElement('button');
    remove.className = 'card-remove';
    remove.textContent = '×';
    remove.title = 'Remove wallpaper';
    remove.addEventListener('click', (event) => {
      event.stopPropagation();
      removeItem(item.id);
    });
    card.appendChild(remove);

    if (item.type === 'video') {
      card.addEventListener('mouseenter', () => media.play().catch(() => {}));
      card.addEventListener('mouseleave', () => {
        media.pause();
        if (media.readyState >= 1) media.currentTime = 0.05;
      });
      media.addEventListener('loadedmetadata', () => {
        media.currentTime = 0.05;
      });
    }

    card.addEventListener('click', () => select(item.id));
    grid.appendChild(card);
  }
}

function renderPreview() {
  const item = state.selected;
  $('previewEmpty').hidden = Boolean(item);
  $('previewBody').hidden = !item;
  if (!item) return;

  const stage = $('stage');
  stage.textContent = '';
  const media = makeMedia(item, 'stage-media');
  if (item.type === 'video') {
    media.muted = state.config.muted;
    media.autoplay = true;
    media.play().catch(() => {});
  }
  stage.appendChild(media);

  $('pName').textContent = item.name;
  $('pMeta').textContent = `${typeLabel(item.type)} · ${formatSize(item.size)}`;
  $('appliedNote').textContent =
    state.applied && state.applied.id === item.id ? (state.applied.live ? 'Playing now.' : 'Set as wallpaper.') : '';
}

function select(id) {
  state.selected = state.items.find((item) => item.id === id) || null;
  renderGrid();
  renderPreview();
}

async function refresh(selectId) {
  state.items = await api.list();
  if (selectId) {
    state.selected = state.items.find((item) => item.id === selectId) || state.selected;
  } else if (state.selected) {
    state.selected = state.items.find((item) => item.id === state.selected.id) || null;
  }
  renderGrid();
  renderPreview();
}

async function addWallpapers() {
  const result = await api.import();
  if (result.added === 0) return;
  state.items = result.items;
  const newest = result.items[result.items.length - 1];
  toast(`${result.added} wallpaper${result.added === 1 ? '' : 's'} added.`);
  select(newest ? newest.id : null);
}

async function removeItem(id) {
  const item = state.items.find((entry) => entry.id === id);
  const result = await api.remove(id);
  state.items = result.items;
  if (state.selected && state.selected.id === id) state.selected = null;
  if (state.applied && state.applied.id === id) {
    state.applied = null;
    setStatus('No wallpaper applied', false);
    $('stopBtn').disabled = true;
  }
  renderGrid();
  renderPreview();
  if (item) toast(`${item.name} removed.`);
}

function setStatus(text, live) {
  const node = $('status');
  node.textContent = text;
  node.classList.toggle('live', Boolean(live));
}

async function applySelected() {
  if (!state.selected) return;
  const result = await api.apply(state.selected.id, { fit: state.config.fit, muted: state.config.muted });
  if (!result.ok) {
    toast(result.message);
    return;
  }
  state.applied = { id: state.selected.id, live: state.selected.type !== 'image' };
  setStatus(result.message, true);
  $('stopBtn').disabled = false;
  renderPreview();
  toast(result.message);
}

async function stopWallpaper() {
  const result = await api.stop();
  state.applied = null;
  setStatus('No wallpaper applied', false);
  $('stopBtn').disabled = true;
  renderPreview();
  toast(result.message);
}

function showView(name) {
  $('libraryView').hidden = name !== 'library';
  $('settingsView').hidden = name !== 'settings';
  document.querySelectorAll('.nav-item').forEach((button) => {
    button.classList.toggle('active', button.dataset.view === name);
  });
}

function renderSettings() {
  $('keybindInput').value = state.config.keybind || '';
  $('autostartToggle').checked = Boolean(state.config.autostart);
  $('fitSelect').value = state.config.fit;
  $('muteToggle').checked = Boolean(state.config.muted);
  $('keybindNote').textContent = state.keybind.message || '';
  $('hyprBind').textContent = state.hyprland || 'Set a shortcut first.';
  $('folderPath').textContent = state.folder;
}

async function loadSettings() {
  const payload = await api.settings();
  state.config = payload.config;
  state.keybind = payload.keybind;
  state.hyprland = payload.hyprland;
  state.folder = payload.folder;
  $('autostartToggle').checked = payload.autostart;
  renderSettings();
}

async function saveSettings(patch) {
  const payload = await api.saveSettings(patch);
  state.config = payload.config;
  state.keybind = payload.keybind;
  state.hyprland = payload.hyprland;
  state.folder = payload.folder;
  $('autostartToggle').checked = payload.autostart;
  renderSettings();
  renderPreview();
}

async function init() {
  await loadSettings();
  await refresh();

  $('addBtn').addEventListener('click', addWallpapers);
  $('emptyAdd').addEventListener('click', addWallpapers);
  $('applyBtn').addEventListener('click', applySelected);
  $('stopBtn').addEventListener('click', stopWallpaper);
  $('revealBtn').addEventListener('click', () => {
    if (state.selected) api.reveal(state.selected.id);
  });
  $('removeBtn').addEventListener('click', () => {
    if (state.selected) removeItem(state.selected.id);
  });
  $('folderBtn').addEventListener('click', () => api.openFolder());
  $('settingsFolder').addEventListener('click', () => api.openFolder());
  $('quitBtn').addEventListener('click', () => api.quit());

  $('search').addEventListener('input', (event) => {
    state.search = event.target.value;
    renderGrid();
  });

  $('fitSelect').addEventListener('change', async (event) => {
    state.config.fit = event.target.value;
    await saveSettings({ fit: state.config.fit });
  });

  $('muteToggle').addEventListener('change', async (event) => {
    state.config.muted = event.target.checked;
    await saveSettings({ muted: state.config.muted });
  });

  $('autostartToggle').addEventListener('change', (event) => {
    saveSettings({ autostart: event.target.checked });
  });

  $('keybindInput').addEventListener('change', (event) => {
    saveSettings({ keybind: event.target.value.trim() });
  });

  $('copyBind').addEventListener('click', async () => {
    if (!state.hyprland) {
      toast('Set a shortcut first.');
      return;
    }
    await api.copy(state.hyprland);
    toast('Bind line copied.');
  });

  document.querySelectorAll('.nav-item').forEach((button) => {
    button.addEventListener('click', () => showView(button.dataset.view));
  });

  api.onFocus(() => {
    refresh();
    loadSettings();
  });

  const applied = await api.status();
  if (applied) {
    state.applied = { id: applied.id, live: applied.live };
    setStatus(`${applied.name} is your wallpaper`, true);
    $('stopBtn').disabled = false;
    renderPreview();
  }

  renderSettings();
}

init();
