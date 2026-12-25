import React from 'react';
import { Cat, Home, PlusCircle, Settings, Eye, EyeOff, Cpu } from 'lucide-react';

export default function Sidebar({
  activeRoute,
  onNavigate,
  petsVisible,
  onToggleOverlay,
  enabledCount,
  pythonStatus,
}) {
  const navItems = [
    { id: '/', label: 'Dashboard', icon: Home },
    { id: '/create', label: 'Create Pet', icon: PlusCircle },
    { id: '/settings', label: 'Settings', icon: Settings },
  ];

  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark">
          <Cat size={22} />
        </div>
        <div>
          <div className="brand-title">CatCompanion</div>
          <div className="brand-sub">Desktop Pets Studio</div>
        </div>
      </div>

      <nav className="nav-list">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              className={`nav-item ${activeRoute === item.id ? 'active' : ''}`}
              onClick={() => onNavigate(item.id)}
            >
              <Icon size={18} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="sidebar-footer">
        <div className="overlay-status-card">
          <div className="status-row">
            <span className={`status-dot ${petsVisible ? 'live' : ''}`} />
            <span>{petsVisible ? 'Desktop pets active' : 'Desktop pets hidden'}</span>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {enabledCount} {enabledCount === 1 ? 'companion' : 'companions'} enabled
          </div>
          <button
            className={`btn btn-sm btn-block ${petsVisible ? 'btn-secondary' : 'btn-primary'}`}
            onClick={onToggleOverlay}
          >
            {petsVisible ? <EyeOff size={14} /> : <Eye size={14} />}
            <span>{petsVisible ? 'Hide Pets' : 'Show Desktop Pets'}</span>
          </button>
        </div>

        <div className="engine-chip" title="Local image processing engine">
          <Cpu size={13} />
          <span>
            {pythonStatus?.available && pythonStatus?.pillow
              ? `Python + Pillow${pythonStatus.rembg ? ' + rembg' : ''}`
              : 'Local Canvas Engine'}
          </span>
        </div>
      </div>
    </aside>
  );
}
