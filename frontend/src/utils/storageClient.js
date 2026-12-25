import { createStarterPets } from './starterCats.js';

export const DEFAULT_SETTINGS = {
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

const LS_PETS_KEY = 'catcompanion_pets_v1';
const LS_SETTINGS_KEY = 'catcompanion_settings_v1';

const api = () => (typeof window !== 'undefined' ? window.catCompanion : null);

export const isElectronEnv = () => Boolean(api()?.isElectron);

export async function loadPets() {
  if (isElectronEnv()) {
    const pets = await api().pets.list();
    if (pets && pets.length > 0) return pets;
    // Seed two starter pets on first launch so desktop is immediately charming
    const starters = createStarterPets();
    for (const p of starters) {
      await api().pets.save(p);
    }
    return starters;
  }

  try {
    const raw = localStorage.getItem(LS_PETS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore corrupted cache
  }
  const starters = createStarterPets();
  localStorage.setItem(LS_PETS_KEY, JSON.stringify(starters));
  return starters;
}

export async function savePet(pet) {
  if (isElectronEnv()) {
    return api().pets.save(pet);
  }
  const list = await loadPets();
  const id = pet.id || `cat_${Date.now()}`;
  const now = new Date().toISOString();
  const record = { ...pet, id, enabled: pet.enabled !== false, updatedAt: now, createdAt: pet.createdAt || now };
  const idx = list.findIndex((p) => p.id === id);
  const next = idx >= 0 ? list.map((p, i) => (i === idx ? record : p)) : [...list, record];
  localStorage.setItem(LS_PETS_KEY, JSON.stringify(next));
  window.dispatchEvent(new CustomEvent('catcompanion:pets', { detail: next }));
  return record;
}

export async function updatePet(id, patch) {
  if (isElectronEnv()) {
    return api().pets.update(id, patch);
  }
  const list = await loadPets();
  const next = list.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: new Date().toISOString() } : p));
  localStorage.setItem(LS_PETS_KEY, JSON.stringify(next));
  window.dispatchEvent(new CustomEvent('catcompanion:pets', { detail: next }));
  return next.find((p) => p.id === id) || null;
}

export async function deletePet(id) {
  if (isElectronEnv()) {
    return api().pets.delete(id);
  }
  const list = await loadPets();
  const next = list.filter((p) => p.id !== id);
  localStorage.setItem(LS_PETS_KEY, JSON.stringify(next));
  window.dispatchEvent(new CustomEvent('catcompanion:pets', { detail: next }));
  return { ok: true };
}

export async function loadSettings() {
  if (isElectronEnv()) {
    return api().settings.get();
  }
  try {
    const raw = localStorage.getItem(LS_SETTINGS_KEY);
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    // ignore
  }
  return { ...DEFAULT_SETTINGS };
}

export async function saveSettings(partial) {
  if (isElectronEnv()) {
    return api().settings.save(partial);
  }
  const current = await loadSettings();
  const next = { ...current, ...partial };
  localStorage.setItem(LS_SETTINGS_KEY, JSON.stringify(next));
  window.dispatchEvent(new CustomEvent('catcompanion:settings', { detail: next }));
  return next;
}

export function subscribePets(cb) {
  if (isElectronEnv()) return api().pets.onUpdated(cb);
  const onLocal = (e) => cb(e.detail);
  const onStorage = (e) => {
    if (e.key === LS_PETS_KEY && e.newValue) cb(JSON.parse(e.newValue));
  };
  window.addEventListener('catcompanion:pets', onLocal);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener('catcompanion:pets', onLocal);
    window.removeEventListener('storage', onStorage);
  };
}

export function subscribeSettings(cb) {
  if (isElectronEnv()) return api().settings.onUpdated(cb);
  const onLocal = (e) => cb(e.detail);
  const onStorage = (e) => {
    if (e.key === LS_SETTINGS_KEY && e.newValue) cb({ ...DEFAULT_SETTINGS, ...JSON.parse(e.newValue) });
  };
  window.addEventListener('catcompanion:settings', onLocal);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener('catcompanion:settings', onLocal);
    window.removeEventListener('storage', onStorage);
  };
}

export async function listDisplays() {
  if (isElectronEnv()) return api().displays.list();
  return [
    {
      id: 'primary',
      label: `Primary Screen — ${window.innerWidth}×${window.innerHeight} (Preview)`,
      isPrimary: true,
    },
  ];
}

export async function openOverlay() {
  if (isElectronEnv()) return api().overlay.open();
  return saveSettings({ petsVisible: true });
}

export async function hideOverlay() {
  if (isElectronEnv()) return api().overlay.hide();
  return saveSettings({ petsVisible: false });
}

export function setOverlayInteractive(interactive) {
  if (isElectronEnv()) api().overlay.setInteractive(interactive);
}

export async function openStudio(route = '/') {
  if (isElectronEnv()) return api().studio.open(route);
  window.location.hash = route;
}

export async function openStorageFolder() {
  if (isElectronEnv()) return api().storage.openFolder();
  return null;
}

export async function getPythonStatus() {
  if (isElectronEnv()) return api().python.status();
  return { available: false, pillow: false, rembg: false, version: null };
}

export async function tryPythonProcessPet(payload) {
  if (!isElectronEnv()) return { ok: false, fallback: true };
  return api().python.processPet(payload);
}
