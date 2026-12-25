import React, { useEffect, useState } from 'react';
import Sidebar from './components/Sidebar.jsx';
import Toast from './components/Toast.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import CreatePetPage from './pages/CreatePetPage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';
import PetOverlayPage from './pages/PetOverlayPage.jsx';
import {
  DEFAULT_SETTINGS,
  deletePet,
  getPythonStatus,
  hideOverlay,
  listDisplays,
  loadPets,
  loadSettings,
  openOverlay,
  savePet,
  saveSettings,
  subscribePets,
  subscribeSettings,
  updatePet,
} from './utils/storageClient.js';

function parseHashRoute() {
  const raw = (window.location.hash || '#/').replace(/^#/, '');
  const [path, query] = raw.split('?');
  const params = new URLSearchParams(query || '');
  return { path: path || '/', params };
}

export default function App() {
  const [route, setRoute] = useState(parseHashRoute);
  const [pets, setPets] = useState([]);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [displays, setDisplays] = useState([]);
  const [pythonStatus, setPythonStatus] = useState(null);
  const [editingPet, setEditingPet] = useState(null);
  const [toast, setToast] = useState('');
  const [loaded, setLoaded] = useState(false);

  const showToast = (msg) => {
    setToast(msg);
    window.clearTimeout(showToast._t);
    showToast._t = window.setTimeout(() => setToast(''), 2600);
  };

  useEffect(() => {
    const onHash = () => setRoute(parseHashRoute());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    const isOverlayRoute = route.path === '/overlay';
    if (isOverlayRoute) {
      document.documentElement.classList.add('overlay-mode');
      document.body.classList.add('overlay-mode');
    } else {
      document.documentElement.classList.remove('overlay-mode');
      document.body.classList.remove('overlay-mode');
    }
  }, [route.path]);

  useEffect(() => {
    let mounted = true;
    const isOverlayRoute = parseHashRoute().path === '/overlay';

    const init = isOverlayRoute
      ? Promise.all([loadPets(), loadSettings()]).then(([p, s]) => [p, s, [], null])
      : Promise.all([loadPets(), loadSettings(), listDisplays(), getPythonStatus()]);

    init.then(([initialPets, initialSettings, initialDisplays, pyInfo]) => {
      if (!mounted) return;
      setPets(initialPets);
      setSettings(initialSettings);
      setDisplays(initialDisplays);
      setPythonStatus(pyInfo);
      setLoaded(true);
    });

    const unsubPets = subscribePets((next) => setPets(next));
    const unsubSettings = subscribeSettings((next) => setSettings(next));
    return () => {
      mounted = false;
      unsubPets?.();
      unsubSettings?.();
    };
  }, []);

  // Support deep link #/create?edit=<id> from Electron overlay double-click
  useEffect(() => {
    const editId = route.params.get('edit');
    if (route.path === '/create' && editId && pets.length > 0) {
      const target = pets.find((p) => p.id === editId);
      if (target) setEditingPet(target);
    }
  }, [route, pets]);

  const navigate = (path) => {
    if (path !== '/create') setEditingPet(null);
    window.location.hash = path;
  };

  const handleToggleOverlay = async () => {
    if (settings.petsVisible) {
      await hideOverlay();
      setSettings((s) => ({ ...s, petsVisible: false }));
      showToast('Desktop pets hidden');
    } else {
      await openOverlay();
      setSettings((s) => ({ ...s, petsVisible: true }));
      showToast('Desktop pets are now live!');
    }
  };

  const handleSavePet = async (petPayload) => {
    const saved = await savePet(petPayload);
    setPets((prev) => {
      const exists = prev.some((p) => p.id === saved.id);
      return exists ? prev.map((p) => (p.id === saved.id ? saved : p)) : [...prev, saved];
    });
    setEditingPet(null);
    navigate('/');
    showToast(`${saved.name} saved!`);
  };

  const handleTogglePet = async (id, enabled) => {
    setPets((prev) => prev.map((p) => (p.id === id ? { ...p, enabled } : p)));
    await updatePet(id, { enabled });
  };

  const handleDeletePet = async (pet) => {
    if (!window.confirm(`Remove ${pet.name} from CatCompanion?`)) return;
    await deletePet(pet.id);
    setPets((prev) => prev.filter((p) => p.id !== pet.id));
    showToast(`${pet.name} removed`);
  };

  const handleUpdateSettings = async (patch) => {
    setSettings((prev) => ({ ...prev, ...patch }));
    await saveSettings(patch);
  };

  if (!loaded) return null;

  // Transparent Electron desktop pet overlay route
  if (route.path === '/overlay') {
    return <PetOverlayPage pets={pets} settings={settings} />;
  }

  const enabledCount = pets.filter((p) => p.enabled !== false).length;

  return (
    <div className="app-shell">
      <Sidebar
        activeRoute={route.path}
        onNavigate={navigate}
        petsVisible={Boolean(settings.petsVisible)}
        onToggleOverlay={handleToggleOverlay}
        enabledCount={enabledCount}
        pythonStatus={pythonStatus}
      />

      <main className="main-content">
        {route.path === '/create' ? (
          <CreatePetPage
            editingPet={editingPet}
            pythonStatus={pythonStatus}
            onSave={handleSavePet}
            onCancel={() => navigate('/')}
          />
        ) : route.path === '/settings' ? (
          <SettingsPage
            settings={settings}
            displays={displays}
            pythonStatus={pythonStatus}
            onUpdateSettings={handleUpdateSettings}
          />
        ) : (
          <DashboardPage
            pets={pets}
            settings={settings}
            onAddNew={() => {
              setEditingPet(null);
              navigate('/create');
            }}
            onEditPet={(pet) => {
              setEditingPet(pet);
              navigate('/create');
            }}
            onTogglePet={handleTogglePet}
            onDeletePet={handleDeletePet}
            onToggleOverlay={handleToggleOverlay}
          />
        )}
      </main>

      <Toast message={toast} />
    </div>
  );
}
