import { generateSpriteSheetDataUrl } from './imageProcessor.js';

export function createStarterPets() {
  const mochiPalette = {
    primary: '#df9157',
    secondary: '#a85f30',
    belly: '#fbf0e3',
    earInner: '#eeaaa8',
    outline: '#3e291d',
  };

  const lunaPalette = {
    primary: '#454957',
    secondary: '#2b2e3a',
    belly: '#f1f2f5',
    earInner: '#e39aa5',
    outline: '#1e2028',
  };

  const now = new Date().toISOString();

  return [
    {
      id: 'starter_mochi',
      name: 'Mochi',
      style: 'cartoon',
      mode: 'hybrid',
      isStarter: true,
      enabled: true,
      breedNote: 'Ginger Tabby (Starter)',
      palette: mochiPalette,
      cutoutDataUrl: null,
      spriteSheetDataUrl: generateSpriteSheetDataUrl({
        headCanvas: null,
        palette: mochiPalette,
        style: 'cartoon',
        mode: 'hybrid',
      }),
      processingMethod: 'procedural-starter',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'starter_luna',
      name: 'Luna',
      style: 'cartoon',
      mode: 'hybrid',
      isStarter: true,
      enabled: true,
      breedNote: 'Tuxedo Slate (Starter)',
      palette: lunaPalette,
      cutoutDataUrl: null,
      spriteSheetDataUrl: generateSpriteSheetDataUrl({
        headCanvas: null,
        palette: lunaPalette,
        style: 'cartoon',
        mode: 'hybrid',
      }),
      processingMethod: 'procedural-starter',
      createdAt: now,
      updatedAt: now,
    },
  ];
}
