const {
  app,
  BrowserWindow,
  ipcMain,
  screen,
  Tray,
  Menu,
  nativeImage,
  shell,
} = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

const IS_DEV = process.env.CATCOMPANION_DEV === '1';
const DEV_URL = 'http://localhost:5173';

// Avoid blank transparent overlay frames on Windows Intel/hybrid GPU drivers
if (process.platform === 'win32' && process.env.CATCOMPANION_GPU !== '1') {
  app.disableHardwareAcceleration();
}

// Resolve persistent root paths cleanly in both dev and packaged builds
function getBaseDir() {
  if (app.isPackaged) {
    return path.join(app.getPath('userData'), 'CatCompanionData');
  }
  return path.resolve(__dirname, '..');
}

function getAppResourceDir() {
  return app.isPackaged ? process.resourcesPath : path.resolve(__dirname, '..');
}

const BASE_DIR = getBaseDir();
const STORAGE_DIR = path.join(BASE_DIR, 'storage');
const PETS_DIR = path.join(BASE_DIR, 'pets');
const PETS_FILE = path.join(STORAGE_DIR, 'pets.json');
const SETTINGS_FILE = path.join(STORAGE_DIR, 'settings.json');
const IMAGE_PROC_DIR = path.join(getAppResourceDir(), 'image-processing');

const DEFAULT_SETTINGS = {
  petSize: 112,
  animationSpeed: 1.0,
  walkingFrequency: 0.55,
  sleepingFrequency: 0.35,
  soundEnabled: true,
  alwaysOnTop: true,
  startWithWindows: false,
  petsVisible: true,
  displayId: 'primary',
  interactionRadius: 130,
  showNameTags: false,
};

let studioWindow = null;
let petWindow = null;
let tray = null;
let isQuitting = false;

function ensureStorageDirs() {
  fs.mkdirSync(STORAGE_DIR, { recursive: true });
  fs.mkdirSync(PETS_DIR, { recursive: true });
  if (!fs.existsSync(PETS_FILE)) {
    fs.writeFileSync(PETS_FILE, JSON.stringify({ version: 1, pets: [] }, null, 2), 'utf-8');
  }
  if (!fs.existsSync(SETTINGS_FILE)) {
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(DEFAULT_SETTINGS, null, 2), 'utf-8');
  }
}

function readJson(filePath, fallback) {
  try {
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
}

function getPets() {
  const data = readJson(PETS_FILE, { version: 1, pets: [] });
  return Array.isArray(data.pets) ? data.pets : [];
}

function savePets(pets) {
  writeJson(PETS_FILE, { version: 1, pets });
  broadcast('pets:updated', pets);
}

function getSettings() {
  return { ...DEFAULT_SETTINGS, ...readJson(SETTINGS_FILE, DEFAULT_SETTINGS) };
}

function saveSettings(partial) {
  const next = { ...getSettings(), ...partial };
  writeJson(SETTINGS_FILE, next);
  applySettings(next);
  broadcast('settings:updated', next);
  return next;
}

function broadcast(channel, payload) {
  if (studioWindow && !studioWindow.isDestroyed()) {
    studioWindow.webContents.send(channel, payload);
  }
  if (petWindow && !petWindow.isDestroyed()) {
    petWindow.webContents.send(channel, payload);
  }
}

function getFrontendEntry(hashRoute = '') {
  if (IS_DEV) {
    return `${DEV_URL}${hashRoute ? `#${hashRoute}` : ''}`;
  }
  const distIndex = app.isPackaged
    ? path.join(__dirname, 'frontend', 'dist', 'index.html')
    : path.resolve(__dirname, '..', 'frontend', 'dist', 'index.html');
  return { file: distIndex, hash: hashRoute };
}

function loadRoute(win, hashRoute = '') {
  const entry = getFrontendEntry(hashRoute);
  if (typeof entry === 'string') {
    win.loadURL(entry);
  } else {
    win.loadFile(entry.file, hashRoute ? { hash: hashRoute } : undefined);
  }
}

function getTargetDisplayBounds(displayId) {
  const displays = screen.getAllDisplays();
  if (displayId === 'all') {
    const minX = Math.min(...displays.map((d) => d.workArea.x));
    const minY = Math.min(...displays.map((d) => d.workArea.y));
    const maxX = Math.max(...displays.map((d) => d.workArea.x + d.workArea.width));
    const maxY = Math.max(...displays.map((d) => d.workArea.y + d.workArea.height));
    return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
  }
  const match = displays.find((d) => String(d.id) === String(displayId));
  return (match || screen.getPrimaryDisplay()).workArea;
}

function getDisplayList() {
  const primaryId = screen.getPrimaryDisplay().id;
  return screen.getAllDisplays().map((d, idx) => ({
    id: String(d.id),
    label: `Display ${idx + 1}${d.id === primaryId ? ' (Primary)' : ''} — ${d.workArea.width}×${d.workArea.height}`,
    isPrimary: d.id === primaryId,
    bounds: d.workArea,
  }));
}

function createTrayIcon() {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
      <rect width="32" height="32" rx="8" fill="#E07A47"/>
      <ellipse cx="16" cy="20" rx="6.5" ry="5" fill="#FFF8F2"/>
      <circle cx="9.5" cy="12.5" r="3" fill="#FFF8F2"/>
      <circle cx="14.2" cy="9.2" r="2.7" fill="#FFF8F2"/>
      <circle cx="19.2" cy="9.2" r="2.7" fill="#FFF8F2"/>
      <circle cx="23.2" cy="12.8" r="2.8" fill="#FFF8F2"/>
    </svg>
  `.trim();
  const dataUrl = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
  return nativeImage.createFromDataURL(dataUrl).resize({ width: 16, height: 16 });
}

function createStudioWindow(initialHash = '') {
  if (studioWindow && !studioWindow.isDestroyed()) {
    if (initialHash) {
      loadRoute(studioWindow, initialHash);
    }
    studioWindow.show();
    studioWindow.focus();
    return studioWindow;
  }

  studioWindow = new BrowserWindow({
    width: 1180,
    height: 760,
    minWidth: 920,
    minHeight: 640,
    title: 'CatCompanion — Studio',
    backgroundColor: '#FAF8F5',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  studioWindow.once('ready-to-show', () => studioWindow.show());
  studioWindow.on('close', (e) => {
    if (!isQuitting && petWindow && !petWindow.isDestroyed() && getSettings().petsVisible) {
      // Minimize to tray instead of killing desktop pets
      e.preventDefault();
      studioWindow.hide();
    }
  });
  studioWindow.on('closed', () => {
    studioWindow = null;
  });

  loadRoute(studioWindow, initialHash);
  return studioWindow;
}

function createPetOverlayWindow() {
  const settings = getSettings();
  if (petWindow && !petWindow.isDestroyed()) {
    positionOverlayWindow(settings);
    if (settings.petsVisible) petWindow.showInactive();
    else petWindow.hide();
    return petWindow;
  }

  const area = getTargetDisplayBounds(settings.displayId);
  petWindow = new BrowserWindow({
    x: area.x,
    y: area.y,
    width: area.width,
    height: area.height,
    transparent: true,
    backgroundColor: '#00000000',
    frame: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    skipTaskbar: true,
    hasShadow: false,
    alwaysOnTop: Boolean(settings.alwaysOnTop),
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false,
    },
  });

  // Explicitly re-apply bounds after construction for Windows DPI accuracy
  petWindow.setBounds({ x: area.x, y: area.y, width: area.width, height: area.height });
  petWindow.setAlwaysOnTop(Boolean(settings.alwaysOnTop), 'screen-saver');
  petWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  petWindow.setIgnoreMouseEvents(true, { forward: true });

  const showOverlay = (reason) => {
    if (!petWindow || petWindow.isDestroyed()) return;
    if (getSettings().petsVisible) {
      petWindow.setBounds(getTargetDisplayBounds(getSettings().displayId));
      petWindow.setAlwaysOnTop(Boolean(getSettings().alwaysOnTop), 'screen-saver');
      petWindow.showInactive();
      petWindow.moveTop();
    }
  };

  petWindow.once('ready-to-show', () => showOverlay('ready-to-show'));
  petWindow.webContents.on('did-finish-load', () => {
    setTimeout(() => showOverlay('did-finish-load'), 150);
  });
  petWindow.webContents.on('did-fail-load', (_e, code, desc, url) => {
    console.error('[CatCompanion] Overlay failed to load:', code, desc, url);
  });

  petWindow.on('closed', () => {
    petWindow = null;
  });

  loadRoute(petWindow, '/overlay');
  return petWindow;
}

function positionOverlayWindow(settings = getSettings()) {
  if (!petWindow || petWindow.isDestroyed()) return;
  const area = getTargetDisplayBounds(settings.displayId);
  petWindow.setBounds({
    x: area.x,
    y: area.y,
    width: area.width,
    height: area.height,
  });
}

function applySettings(settings) {
  if (petWindow && !petWindow.isDestroyed()) {
    petWindow.setAlwaysOnTop(Boolean(settings.alwaysOnTop), 'screen-saver');
    positionOverlayWindow(settings);
    if (settings.petsVisible) {
      petWindow.showInactive();
    } else {
      petWindow.hide();
    }
  } else if (settings.petsVisible) {
    createPetOverlayWindow();
  }

  if (process.platform === 'win32' || process.platform === 'darwin') {
    try {
      app.setLoginItemSettings({ openAtLogin: Boolean(settings.startWithWindows) });
    } catch {
      // Safe no-op in dev or unsupported environments
    }
  }

  updateTrayMenu();
}

function updateTrayMenu() {
  if (!tray) return;
  const settings = getSettings();
  const menu = Menu.buildFromTemplate([
    {
      label: 'Open CatCompanion Studio',
      click: () => createStudioWindow('/'),
    },
    {
      label: 'Add New Pet',
      click: () => createStudioWindow('/create'),
    },
    { type: 'separator' },
    {
      label: settings.petsVisible ? 'Hide Desktop Pets' : 'Show Desktop Pets',
      click: () => saveSettings({ petsVisible: !settings.petsVisible }),
    },
    {
      label: 'Always on Top',
      type: 'checkbox',
      checked: Boolean(settings.alwaysOnTop),
      click: (item) => saveSettings({ alwaysOnTop: item.checked }),
    },
    { type: 'separator' },
    {
      label: 'Quit CatCompanion',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(menu);
}

function setupTray() {
  try {
    tray = new Tray(createTrayIcon());
    tray.setToolTip('CatCompanion — Animated Desktop Pets');
    tray.on('double-click', () => createStudioWindow('/'));
    updateTrayMenu();
  } catch (err) {
    console.warn('Tray initialization skipped:', err.message);
  }
}

// Helper to persist data URLs cleanly into pets/<id>/<filename>
function saveDataUrlToFile(dataUrl, destPath) {
  if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) {
    return null;
  }
  const base64 = dataUrl.split(',')[1];
  if (!base64) return null;
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.writeFileSync(destPath, Buffer.from(base64, 'base64'));
  return destPath;
}

// Optional Python + Pillow + rembg bridge
function runPython(args, timeoutMs = 45000) {
  return new Promise((resolve) => {
    const candidates = process.platform === 'win32' ? ['python', 'py'] : ['python3', 'python'];
    let idx = 0;

    const tryNext = () => {
      if (idx >= candidates.length) {
        return resolve({ ok: false, error: 'Python executable not found' });
      }
      const cmd = candidates[idx++];
      let stdout = '';
      let stderr = '';
      let settled = false;

      let proc;
      try {
        proc = spawn(cmd, args, { windowsHide: true });
      } catch {
        return tryNext();
      }

      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          proc.kill();
          resolve({ ok: false, error: 'Python process timed out' });
        }
      }, timeoutMs);

      proc.stdout.on('data', (chunk) => (stdout += chunk.toString()));
      proc.stderr.on('data', (chunk) => (stderr += chunk.toString()));
      proc.on('error', () => {
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          tryNext();
        }
      });
      proc.on('close', (code) => {
        clearTimeout(timer);
        if (settled) return;
        settled = true;
        if (code === 0) {
          resolve({ ok: true, stdout: stdout.trim(), stderr: stderr.trim(), cmd });
        } else {
          resolve({ ok: false, error: stderr.trim() || `Exit code ${code}`, cmd });
        }
      });
    };

    tryNext();
  });
}

async function checkPythonEnvironment() {
  const probe = await runPython(
    [
      '-c',
      'import json, sys; pil=False; rembg=False;\n' +
        'try:\n import PIL; pil=True\nexcept Exception: pass\n' +
        'try:\n import rembg; rembg=True\nexcept Exception: pass\n' +
        'print(json.dumps({"version": sys.version.split()[0], "pillow": pil, "rembg": rembg}))',
    ],
    8000
  );
  if (!probe.ok) {
    return { available: false, pillow: false, rembg: false, version: null };
  }
  try {
    const info = JSON.parse(probe.stdout);
    return { available: true, ...info };
  } catch {
    return { available: true, pillow: false, rembg: false, version: null };
  }
}

function registerIpcHandlers() {
  ipcMain.handle('pets:list', () => getPets());

  ipcMain.handle('pets:save', (_e, pet) => {
    const pets = getPets();
    const id = pet.id || `cat_${Date.now()}`;
    const petDir = path.join(PETS_DIR, id);

    // Save PNG assets to disk alongside the JSON profile
    if (pet.cutoutDataUrl) {
      saveDataUrlToFile(pet.cutoutDataUrl, path.join(petDir, 'cutout.png'));
    }
    if (pet.angleCutouts && typeof pet.angleCutouts === 'object') {
      for (const [angleId, dataUrl] of Object.entries(pet.angleCutouts)) {
        if (dataUrl) {
          saveDataUrlToFile(dataUrl, path.join(petDir, `angle_${angleId}.png`));
        }
      }
    }
    if (pet.spriteSheetDataUrl) {
      saveDataUrlToFile(pet.spriteSheetDataUrl, path.join(petDir, 'sprite_sheet.png'));
    }

    const record = {
      ...pet,
      id,
      enabled: pet.enabled !== false,
      updatedAt: new Date().toISOString(),
      createdAt: pet.createdAt || new Date().toISOString(),
    };

    const existingIdx = pets.findIndex((p) => p.id === id);
    if (existingIdx >= 0) {
      pets[existingIdx] = record;
    } else {
      pets.push(record);
    }
    savePets(pets);
    return record;
  });

  ipcMain.handle('pets:update', (_e, { id, patch }) => {
    const pets = getPets();
    const idx = pets.findIndex((p) => p.id === id);
    if (idx < 0) return null;
    pets[idx] = { ...pets[idx], ...patch, updatedAt: new Date().toISOString() };
    savePets(pets);
    return pets[idx];
  });

  ipcMain.handle('pets:delete', (_e, id) => {
    const pets = getPets().filter((p) => p.id !== id);
    const petDir = path.join(PETS_DIR, id);
    if (fs.existsSync(petDir)) {
      fs.rmSync(petDir, { recursive: true, force: true });
    }
    savePets(pets);
    return { ok: true };
  });

  ipcMain.handle('settings:get', () => getSettings());
  ipcMain.handle('settings:save', (_e, partial) => saveSettings(partial));

  ipcMain.handle('displays:list', () => getDisplayList());

  ipcMain.handle('overlay:open', () => {
    saveSettings({ petsVisible: true });
    createPetOverlayWindow();
    return { ok: true };
  });

  ipcMain.handle('overlay:hide', () => {
    saveSettings({ petsVisible: false });
    return { ok: true };
  });

  ipcMain.on('overlay:set-interactive', (_e, interactive) => {
    if (!petWindow || petWindow.isDestroyed()) return;
    petWindow.setIgnoreMouseEvents(!interactive, { forward: true });
  });

  ipcMain.handle('studio:open', (_e, route = '/') => {
    createStudioWindow(route);
    return { ok: true };
  });

  ipcMain.handle('storage:open-folder', () => {
    ensureStorageDirs();
    return shell.openPath(BASE_DIR);
  });

  ipcMain.handle('python:status', () => checkPythonEnvironment());

  ipcMain.handle('python:process-pet', async (_e, { imageDataUrl, style, mode, tolerance }) => {
    const py = await checkPythonEnvironment();
    if (!py.available || !py.pillow) {
      return { ok: false, fallback: true, reason: 'Python + Pillow not installed' };
    }

    const tempDir = path.join(PETS_DIR, `_tmp_${Date.now()}`);
    fs.mkdirSync(tempDir, { recursive: true });
    try {
      const inputPath = path.join(tempDir, 'source.png');
      const cutoutPath = path.join(tempDir, 'cutout.png');
      saveDataUrlToFile(imageDataUrl, inputPath);

      const procScript = path.join(IMAGE_PROC_DIR, 'process_image.py');
      const spriteScript = path.join(IMAGE_PROC_DIR, 'sprite_generator.py');

      const procRes = await runPython([
        procScript,
        '--input', inputPath,
        '--output', cutoutPath,
        '--style', style || 'cartoon',
        '--tolerance', String(tolerance ?? 42),
      ]);
      if (!procRes.ok) {
        return { ok: false, fallback: true, reason: procRes.error };
      }

      const procInfo = JSON.parse(procRes.stdout);
      const spriteRes = await runPython([
        spriteScript,
        '--cutout', cutoutPath,
        '--output-dir', tempDir,
        '--palette', JSON.stringify(procInfo.palette),
        '--style', style || 'cartoon',
        '--mode', mode || 'hybrid',
      ]);
      if (!spriteRes.ok) {
        return { ok: false, fallback: true, reason: spriteRes.error };
      }

      const cutoutB64 = fs.readFileSync(cutoutPath).toString('base64');
      const sheetB64 = fs.readFileSync(path.join(tempDir, 'sprite_sheet.png')).toString('base64');
      return {
        ok: true,
        method: procInfo.method,
        palette: procInfo.palette,
        cutoutDataUrl: `data:image/png;base64,${cutoutB64}`,
        spriteSheetDataUrl: `data:image/png;base64,${sheetB64}`,
      };
    } catch (err) {
      return { ok: false, fallback: true, reason: err.message };
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });
}

app.whenReady().then(() => {
  ensureStorageDirs();
  registerIpcHandlers();
  setupTray();
  createStudioWindow('/');
  createPetOverlayWindow();

  screen.on('display-added', () => {
    positionOverlayWindow();
    broadcast('displays:updated', getDisplayList());
  });
  screen.on('display-removed', () => {
    positionOverlayWindow();
    broadcast('displays:updated', getDisplayList());
  });
  screen.on('display-metrics-changed', () => {
    positionOverlayWindow();
    broadcast('displays:updated', getDisplayList());
  });
});

app.on('before-quit', () => {
  isQuitting = true;
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && isQuitting) {
    app.quit();
  }
});

app.on('activate', () => {
  if (!studioWindow) createStudioWindow('/');
});
