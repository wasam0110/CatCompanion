import React from 'react';
import { Sliders, Monitor, Power, FolderOpen, Cpu } from 'lucide-react';
import { isElectronEnv, openStorageFolder } from '../utils/storageClient.js';

export default function SettingsPage({ settings, displays, pythonStatus, onUpdateSettings }) {
  const set = (patch) => onUpdateSettings(patch);

  return (
    <div>
      <header className="page-header">
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">
            Customize animation speed, behavior frequencies, multi-monitor placement, and startup.
          </p>
        </div>
      </header>

      <div className="settings-grid">
        <section className="card card-pad">
          <h3 className="settings-card-title">
            <Sliders size={17} color="var(--accent)" />
            <span>Animation & Behavior</span>
          </h3>

          <div className="form-group">
            <label className="form-label">Pet Size</label>
            <div className="range-row">
              <input
                type="range"
                min={68}
                max={190}
                step={4}
                value={settings.petSize}
                onChange={(e) => set({ petSize: Number(e.target.value) })}
              />
              <span className="range-val">{settings.petSize}px</span>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Animation Speed</label>
            <div className="range-row">
              <input
                type="range"
                min={0.5}
                max={2.0}
                step={0.1}
                value={settings.animationSpeed}
                onChange={(e) => set({ animationSpeed: Number(e.target.value) })}
              />
              <span className="range-val">{Number(settings.animationSpeed).toFixed(1)}×</span>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Walking Frequency</label>
            <div className="range-row">
              <input
                type="range"
                min={0.1}
                max={1.0}
                step={0.05}
                value={settings.walkingFrequency}
                onChange={(e) => set({ walkingFrequency: Number(e.target.value) })}
              />
              <span className="range-val">{Math.round(settings.walkingFrequency * 100)}%</span>
            </div>
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Sleeping Frequency</label>
            <div className="range-row">
              <input
                type="range"
                min={0.05}
                max={1.0}
                step={0.05}
                value={settings.sleepingFrequency}
                onChange={(e) => set({ sleepingFrequency: Number(e.target.value) })}
              />
              <span className="range-val">{Math.round(settings.sleepingFrequency * 100)}%</span>
            </div>
          </div>
        </section>

        <section className="card card-pad">
          <h3 className="settings-card-title">
            <Monitor size={17} color="var(--accent)" />
            <span>Display & Overlay</span>
          </h3>

          <div className="form-group">
            <label className="form-label" htmlFor="display-select">
              Active Monitor
            </label>
            <select
              id="display-select"
              className="select"
              value={settings.displayId}
              onChange={(e) => set({ displayId: e.target.value })}
            >
              <option value="primary">Primary Monitor</option>
              {displays.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
              {displays.length > 1 && <option value="all">Span Across All Monitors</option>}
            </select>
          </div>

          <div className="setting-row">
            <div className="setting-info">
              <h4>Show Desktop Pets</h4>
              <p>Display animated cats above the Windows taskbar.</p>
            </div>
            <label className="switch">
              <input
                type="checkbox"
                checked={Boolean(settings.petsVisible)}
                onChange={(e) => set({ petsVisible: e.target.checked })}
              />
              <span className="switch-slider" />
            </label>
          </div>

          <div className="setting-row">
            <div className="setting-info">
              <h4>Always on Top</h4>
              <p>Keep pets visible above normal application windows.</p>
            </div>
            <label className="switch">
              <input
                type="checkbox"
                checked={Boolean(settings.alwaysOnTop)}
                onChange={(e) => set({ alwaysOnTop: e.target.checked })}
              />
              <span className="switch-slider" />
            </label>
          </div>

          <div className="setting-row">
            <div className="setting-info">
              <h4>Always Show Name Tags</h4>
              <p>Otherwise name tags appear gently on hover.</p>
            </div>
            <label className="switch">
              <input
                type="checkbox"
                checked={Boolean(settings.showNameTags)}
                onChange={(e) => set({ showNameTags: e.target.checked })}
              />
              <span className="switch-slider" />
            </label>
          </div>
        </section>

        <section className="card card-pad">
          <h3 className="settings-card-title">
            <Power size={17} color="var(--accent)" />
            <span>General & Startup</span>
          </h3>

          <div className="setting-row">
            <div className="setting-info">
              <h4>Sound Effects</h4>
              <p>Soft synthesized meows and chirps on interaction.</p>
            </div>
            <label className="switch">
              <input
                type="checkbox"
                checked={Boolean(settings.soundEnabled)}
                onChange={(e) => set({ soundEnabled: e.target.checked })}
              />
              <span className="switch-slider" />
            </label>
          </div>

          <div className="setting-row">
            <div className="setting-info">
              <h4>Start with Windows</h4>
              <p>Automatically launch your cats when you sign in.</p>
            </div>
            <label className="switch">
              <input
                type="checkbox"
                checked={Boolean(settings.startWithWindows)}
                onChange={(e) => set({ startWithWindows: e.target.checked })}
              />
              <span className="switch-slider" />
            </label>
          </div>

          {isElectronEnv() && (
            <div className="setting-row">
              <div className="setting-info">
                <h4>Local Data Folder</h4>
                <p>Inspect saved pets.json, settings.json, and PNG sprites.</p>
              </div>
              <button className="btn btn-secondary btn-sm" onClick={() => openStorageFolder()}>
                <FolderOpen size={14} />
                <span>Open Folder</span>
              </button>
            </div>
          )}
        </section>

        <section className="card card-pad">
          <h3 className="settings-card-title">
            <Cpu size={17} color="var(--accent)" />
            <span>Local Image Processing Engine</span>
          </h3>

          <div className="setting-row">
            <div className="setting-info">
              <h4>Python Runtime</h4>
              <p>
                {pythonStatus?.available
                  ? `Detected Python ${pythonStatus.version || ''}`
                  : 'Not detected — using built-in local Canvas engine.'}
              </p>
            </div>
            <span
              style={{
                fontSize: 12,
                fontWeight: 600,
                padding: '4px 9px',
                borderRadius: 999,
                background: pythonStatus?.available ? 'var(--bg-sage-soft)' : 'var(--bg-subtle)',
                color: pythonStatus?.available ? 'var(--sage)' : 'var(--text-muted)',
              }}
            >
              {pythonStatus?.available ? 'Ready' : 'Optional'}
            </span>
          </div>

          <div className="setting-row">
            <div className="setting-info">
              <h4>Pillow (Sprite Generation)</h4>
              <p>{pythonStatus?.pillow ? 'Installed and active.' : 'Install with: pip install Pillow'}</p>
            </div>
          </div>

          <div className="setting-row">
            <div className="setting-info">
              <h4>rembg (AI Background Removal)</h4>
              <p>
                {pythonStatus?.rembg
                  ? 'Installed — neural cutouts enabled.'
                  : 'Optional: pip install rembg onnxruntime'}
              </p>
            </div>
          </div>

          <p className="form-hint" style={{ marginTop: 10 }}>
            Privacy guarantee: Photos are always processed locally on your device. No paid APIs,
            accounts, or cloud uploads are ever required.
          </p>
        </section>
      </div>
    </div>
  );
}
