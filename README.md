# CatCompanion — Animated Desktop Pets

Turn photographs of your real cats into lightweight, animated Windows desktop companions — **local-first, offline-ready, free, and open-source** with zero paid APIs or subscriptions.

## Features Implemented (v1.0)

- **Pet Creation Studio (`#/create`)**
  - Upload cat photographs (PNG, JPG, WebP) via click or drag-and-drop.
  - Local background removal with adjustable tolerance (no cloud uploads).
  - Three character styles: **Cartoon**, **Pixel Art**, and **Photo Cutout**.
  - Two animation modes: **Photo Head + Animated Body** (auto-matches fur colors) or **Full Photo Cutout**.
  - Live editable fur palette and instant 7-animation preview before saving.
- **7-State Sprite Sheet Animation Engine**
  - `idle`, `walking`, `sitting`, `stretching`, `playing`, `sleeping`, and `waking`.
  - Standardized 7×6 transparent PNG sprite sheets (`128×128` per frame).
- **Transparent Windows Desktop Companion (`#/overlay`)**
  - Borderless, transparent, always-on-top Electron overlay positioned along the active monitor's `workArea` (directly above the Windows taskbar).
  - Click-through by default (`setIgnoreMouseEvents(true, { forward: true })`) so normal desktop usage is never blocked.
  - Multi-monitor selection or span-all-monitors mode.
  - System tray menu (Open Studio, Add Pet, Show/Hide Pets, Always on Top, Quit).
- **Autonomous Behavior & Interactions**
  - Independent pet state machines, random direction flips, collision avoidance, and friendly pet-to-pet social interactions (hearts/sparkles & playful hops).
  - **Single click:** pet reacts with a meow/chirp and emote.
  - **Double click:** opens that pet's settings in the Studio.
  - **Drag:** pick up and drop anywhere; pets gently settle back onto the taskbar.
  - **Right click:** floating context menu to trigger any animation, edit, or hide.
- **Dual Local Image Processing**
  - **Python + Pillow (+ optional `rembg`)** scripts in `image-processing/` are invoked automatically by Electron when installed.
  - **Built-in Local Canvas Engine** fallback works immediately offline even if Python is not installed.
- **Local Persistence**
  - Profiles saved in `storage/pets.json`, preferences in `storage/settings.json`, and generated PNG cutouts & sprite sheets in `pets/<id>/`.
  - Two starter companions (**Mochi** and **Luna**) are seeded on first launch so the desktop feels alive immediately.

## Project Structure

```text
CatCompanion/
├── frontend/
│   ├── src/
│   │   ├── components/    # PetSprite, PetWorld, PetCard, Sidebar, Toast
│   │   ├── pages/         # DashboardPage, CreatePetPage, SettingsPage, PetOverlayPage
│   │   ├── styles/        # global.css, animations.css
│   │   └── utils/         # imageProcessor, storageClient, starterCats, soundFx
│   └── package.json
├── desktop/
│   ├── main.js            # Electron shell, tray, overlay, IPC, Python bridge
│   ├── preload.js         # Context bridge
│   ├── pet-window/
│   └── package.json       # Electron + electron-builder config
├── image-processing/
│   ├── requirements.txt
│   ├── process_image.py   # Background removal (rembg optional + Pillow fallback)
│   └── sprite_generator.py
├── pets/                  # Saved per-pet PNG cutouts & sprite sheets
├── storage/
│   ├── pets.json
│   └── settings.json
└── package.json
```

## Quick Start

### 1. Install Dependencies

On Windows PowerShell (if `npm.ps1` is blocked by execution policy, use `npm.cmd`):

```powershell
cd frontend
npm.cmd install

cd ..\desktop
npm.cmd install
```

### 2. Run the App

Build the frontend and launch Electron:

```powershell
cd ..
npm.cmd run build:frontend
npm.cmd start
```

Or preview the Studio UI directly in a browser:

```powershell
npm.cmd run dev:frontend
```

### 3. (Optional) Enable Python + Pillow / rembg Pipeline

CatCompanion works offline right away using its built-in Canvas processor. To also enable the Python + Pillow pipeline (and optional neural background removal with `rembg`):

```powershell
pip install -r image-processing\requirements.txt
# Optional neural background removal:
pip install rembg onnxruntime
```

Restart CatCompanion and check **Settings → Local Image Processing Engine** to confirm detection.

### 4. Build Windows Installer

```powershell
npm.cmd run build:win
```

The NSIS Windows installer will be generated in `dist-electron/`.

## Privacy

- 100% local-first: uploaded cat photos are never sent to external servers.
- No accounts, no subscriptions, and no paid APIs.
