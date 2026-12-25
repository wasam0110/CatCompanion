# Desktop Pet Window

CatCompanion's transparent desktop pet overlay renders the built React route `#/overlay` inside a borderless, transparent, always-on-top, click-through `BrowserWindow` created by `desktop/main.js`.

Key behaviors:
- Matches the selected monitor's `workArea` so pets stay directly above the Windows taskbar.
- Uses `setIgnoreMouseEvents(true, { forward: true })` by default so normal desktop clicks pass straight through to underlying apps.
- Automatically toggles interactive capture when the pointer hovers over a pet or its context menu.
- Supports single-click reaction, double-click to edit in Studio, drag-and-drop repositioning, right-click interaction menu, and autonomous pet-to-pet social interactions.
