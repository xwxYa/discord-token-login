# Discord Token Login

Minimalist browser extension for switching Discord accounts via tokens in one click. Works on both **Chromium** and **Firefox** (Manifest V3).

## Features

- One-click login into the active `discord.com` tab
- Group management & drag-and-drop sorting (accounts and groups)
- Fetch username & avatar from Discord, or read the active tab's token
- Import / export accounts as JSON (paste-friendly for Firefox popups)
- Instant popup render with zero startup animation or blur overhead

## Install

Download the latest archive from [Releases](https://github.com/xwxYa/discord-token-login/releases):

- **Chromium**: unzip the package → open `chrome://extensions` → enable **Developer mode** → **Load unpacked** → select the extracted folder.
- **Firefox**:
  - **Temporary**: open `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on** → select `manifest.json` (or `.xpi`).
  - **Permanent**: install the signed `.xpi` from Releases.
  - On first use in Firefox, click **Allow** on the top bar inside the popup to grant `https://discord.com/*` access.

## Usage

- **Add account**: click **+** at the bottom-right. Use **Get Token** on an open Discord tab to auto-fill token, name, and avatar.
- **Switch account**: click any account card while on a `discord.com` tab.
- **Right-click**:
  - Account card → `Update Account` / `Delete Account`
  - Group icon → `Import Accounts` / `Export Accounts` / `Delete Group`

## Build

Zero dependencies (Node.js built-ins only):

```bash
cd Extension
npm run build
```

Output is written to `Extension/build/`.

## Privacy

Tokens are stored locally in `chrome.storage.local` and never sent to any third-party server. The only network request is to `https://discord.com/api/v10/users/@me` when you click **Fetch**.

## Credits & License

Originally based on [WiLuX-Source/Discord-Token-Login](https://github.com/WiLuX-Source/Discord-Token-Login). See [LICENSE](LICENSE).
