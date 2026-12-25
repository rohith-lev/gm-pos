# GM Garments POS — Desktop App

## Option 1: Instant Desktop Install (Recommended — Zero Build Needed)
1. Open `https://pos.gmgarments.com` in **Google Chrome** or **Microsoft Edge** on the counter PC.
2. Click the **Install GM Garments POS** icon on the right side of the address bar (or Menu → **Save and share → Install page as app...**).
3. It creates a standalone **GM Garments POS** desktop shortcut and opens in its own app window without browser tabs.

## Option 2: Build Standalone Windows `.exe` Installer (Electron)
Run on a Windows PC (or with Wine on Linux):

```bash
cd electron
npm install
npm run build:win
```

The installer will be generated at `electron/dist/GM Garments POS Setup 1.0.0.exe`.
