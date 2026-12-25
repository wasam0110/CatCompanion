import React, { useState } from 'react';
import { Edit3, Trash2 } from 'lucide-react';
import PetSprite from './PetSprite.jsx';

export default function PetCard({ pet, onToggle, onEdit, onDelete, animationSpeed = 1 }) {
  const [hovered, setHovered] = useState(false);

  return (
    <article
      className={`pet-card ${pet.enabled === false ? 'disabled' : ''}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div className="pet-card-stage">
        <span className="pet-card-badge">{pet.style || 'cartoon'}</span>
        <label className="switch pet-card-toggle" title={pet.enabled === false ? 'Enable pet' : 'Disable pet'}>
          <input
            type="checkbox"
            checked={pet.enabled !== false}
            onChange={(e) => onToggle(pet.id, e.target.checked)}
          />
          <span className="switch-slider" />
        </label>

        <PetSprite
          spriteSheetUrl={pet.spriteSheetDataUrl}
          state={hovered ? 'walking' : 'sitting'}
          size={112}
          speed={animationSpeed}
          facing={1}
          pixelated={pet.style === 'pixel'}
        />
      </div>

      <div className="pet-card-body">
        <div className="pet-card-title-row">
          <h3 className="pet-name">{pet.name}</h3>
          <div className="palette-dots" title="Extracted fur palette">
            <span className="palette-dot" style={{ background: pet.palette?.primary || '#d48d57' }} />
            <span className="palette-dot" style={{ background: pet.palette?.secondary || '#945d36' }} />
            <span className="palette-dot" style={{ background: pet.palette?.belly || '#f7ece0' }} />
          </div>
        </div>

        <div className="pet-meta">
          <span>{pet.isStarter ? 'Starter companion' : pet.angleCount >= 2 ? `${pet.angleCount} angles` : 'Custom photo'}</span>
          <span>•</span>
          <span>{pet.mode === 'full' ? 'Real cutout' : 'Animated body'}</span>
          {pet.frameSize >= 256 && (
            <>
              <span>•</span>
              <span style={{ color: 'var(--accent)', fontWeight: 700 }}>HD</span>
            </>
          )}
        </div>

        <div className="pet-card-actions">
          <button className="btn btn-secondary btn-sm" style={{ flex: 1 }} onClick={() => onEdit(pet)}>
            <Edit3 size={14} />
            <span>Edit</span>
          </button>
          <button
            className="btn btn-danger btn-sm"
            onClick={() => onDelete(pet)}
            title={`Remove ${pet.name}`}
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>
    </article>
  );
}
