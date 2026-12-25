import React from 'react';
import { Cat, Monitor, PlusCircle, Sparkles, Eye, EyeOff } from 'lucide-react';
import PetCard from '../components/PetCard.jsx';
import PetWorld from '../components/PetWorld.jsx';

export default function DashboardPage({
  pets,
  settings,
  onAddNew,
  onEditPet,
  onTogglePet,
  onDeletePet,
  onToggleOverlay,
}) {
  const enabledCount = pets.filter((p) => p.enabled !== false).length;

  return (
    <div>
      <header className="page-header">
        <div>
          <h1 className="page-title">Your Desktop Cats</h1>
          <p className="page-subtitle">
            Manage, preview, and bring your real cats to life right above the Windows taskbar.
          </p>
        </div>
        <div className="header-actions">
          <button className="btn btn-secondary" onClick={onToggleOverlay}>
            {settings.petsVisible ? <EyeOff size={16} /> : <Eye size={16} />}
            <span>{settings.petsVisible ? 'Hide Desktop Pets' : 'Open Desktop Pets'}</span>
          </button>
          <button className="btn btn-primary" onClick={onAddNew}>
            <PlusCircle size={16} />
            <span>Add New Pet</span>
          </button>
        </div>
      </header>

      <section className="stats-strip">
        <div className="stat-tile">
          <div className="stat-icon">
            <Cat size={20} />
          </div>
          <div>
            <div className="stat-value">{pets.length}</div>
            <div className="stat-label">Saved pet profiles</div>
          </div>
        </div>
        <div className="stat-tile">
          <div className="stat-icon sage">
            <Monitor size={20} />
          </div>
          <div>
            <div className="stat-value">{enabledCount}</div>
            <div className="stat-label">Active on desktop</div>
          </div>
        </div>
        <div className="stat-tile">
          <div className="stat-icon">
            <Sparkles size={20} />
          </div>
          <div>
            <div className="stat-value">7</div>
            <div className="stat-label">Animations per pet</div>
          </div>
        </div>
      </section>

      <section className="preview-shell">
        <div className="preview-topbar">
          <strong>Live Desktop Sandbox</strong>
          <span>Click to pet • Drag to toss & drop • Right-click for actions</span>
        </div>
        <div className="preview-desktop">
          <div className="preview-window-deco">
            <div className="preview-deco-dots">
              <span />
              <span />
              <span />
            </div>
            <div className="preview-deco-line" style={{ width: '78%' }} />
            <div className="preview-deco-line" style={{ width: '56%' }} />
            <div className="preview-deco-line" style={{ width: '64%' }} />
          </div>

          <PetWorld
            pets={pets}
            settings={settings}
            isOverlay={false}
            floorHeight={30}
            onEditPet={onEditPet}
            onHidePet={(id) => onTogglePet(id, false)}
          />

          <div className="preview-taskbar">
            <span>Windows</span>
            <div className="taskbar-icons">
              <span />
              <span />
              <span />
              <span />
              <span />
            </div>
            <span>{settings.alwaysOnTop ? 'Always on top' : 'Desktop'}</span>
          </div>
        </div>
      </section>

      <div className="section-heading">
        <h2>Created Pets ({pets.length})</h2>
        <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
          Hover any card to preview walking
        </span>
      </div>

      {pets.length === 0 ? (
        <div className="empty-state">
          <Cat size={32} color="#c7b9aa" />
          <h3>No cats yet</h3>
          <p>
            Upload a photograph of your real cat to create a personalized animated desktop companion.
          </p>
          <button className="btn btn-primary" onClick={onAddNew}>
            <PlusCircle size={16} />
            <span>Create Your First Pet</span>
          </button>
        </div>
      ) : (
        <div className="pet-grid">
          {pets.map((pet) => (
            <PetCard
              key={pet.id}
              pet={pet}
              animationSpeed={settings.animationSpeed || 1}
              onToggle={onTogglePet}
              onEdit={onEditPet}
              onDelete={onDeletePet}
            />
          ))}
        </div>
      )}
    </div>
  );
}
