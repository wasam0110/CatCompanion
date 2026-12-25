import React, { useEffect } from 'react';
import PetWorld from '../components/PetWorld.jsx';
import { hideOverlay, openStudio, updatePet } from '../utils/storageClient.js';

export default function PetOverlayPage({ pets, settings }) {
  useEffect(() => {
    document.body.classList.add('overlay-mode');
    return () => {
      document.body.classList.remove('overlay-mode');
    };
  }, []);

  if (!settings.petsVisible) return null;

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'transparent', pointerEvents: 'none' }}>
      <PetWorld
        pets={pets}
        settings={settings}
        isOverlay={true}
        floorHeight={0}
        onEditPet={(pet) => openStudio(`/create?edit=${encodeURIComponent(pet.id)}`)}
        onOpenStudio={() => openStudio('/')}
        onHidePet={(id) => updatePet(id, { enabled: false })}
        onHideAll={() => hideOverlay()}
      />
    </div>
  );
}
