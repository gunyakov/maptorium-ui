# maptorium-ui Changelog

## 4.2.0 (2026-7-29)

### ✨ Features

- Added a new "Pro" menu (`ProMenu.vue`) with advanced map tools:
  - **Inspect Map** — highlights raw vector tile layers using MapLibre Inspect (`MapInspector.ts`).
  - **Layer Inspector** (`LayerInspector.vue`) — live-edit paint properties of every layer currently on the map. Deliberately always starts closed on app launch regardless of its state when last closed.
  - **User Styles** (`useUserStyles.ts`) — save the current map look under a name, then reapply or delete it later, backed by the server's new User Styles API.

## 4.1.2 (2026-07-23)

### 🔧 Bugs

- Fixed the storage-folder picker (`FileSystemTree.vue`) on Windows: paths were being force-prefixed with a POSIX `/`, which corrupted every path built from a Windows drive letter and caused "Unable to read folder" on any click. Paths are now kept exactly as the server returns them, and folder auto-expansion matches real directory entries returned by the server instead of reconstructing path strings client-side.
- The storage-folder picker now correctly pre-selects and expands to a map's actual current storage folder when opened from the gear icon, instead of failing to resolve it.
- The storage-folder picker now only lists folders — files are filtered out, since they were never a valid selection for a storage location.

### 🌐 i18n

- Added a `root` label ("Computer" / "Компьютер") for the filesystem tree's synthetic root node in the `gb` and `ru` locales.

## 4.1.1 (2026-03-16)

### 🔧 Workflow

- Implelent GPS marker on position.
- Implement (finaly) follow gps function.
- Small other improvments

### 🔧 Bugs

- Rectify plenty bugs

## 4.0.0 (2026-02-25)

### ✨ Features

- Rebuilt the entire UI with Quasar to align with the new Electron-first desktop workflow.
- Persist POI data on the client side for offline availability and faster edits.

## 3.2.0 (2025-07-26)

### 🔧 Workflow

- Update dependency
- Implement JRC ECDIS CSV route reader

## 3.1.0 (2024-06-15)

### 🔧 Bugs

- Fix ArcGIS style bug
- Fix Base map menu background bug
- Fix layers map menu background bug

### 🔧 Workflow

- Add additional styles for MapBOX and Maptorium maps
- Add ability to input API key for MapBOX and Maptorium maps
- Remove unnecessary dependencies from package.json

## 3.0.0 (2024-05-16) - Complet NEW UI for better expirience

### 🔧 Workflow

- UI rewrited with VUE 3.
- Replace Leaflet support by Maplibre for full vector map support
- Change HTML Template

## 2.0.1 (2023-08-28)

### 🔧 Workflow

- GPS start/stop support from UI

## 2.0.0 (2023-08-27)

### 🔧 Workflow

- Main release after project split
