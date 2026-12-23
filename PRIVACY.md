# Privacy

**NK - Settings Snapshot for TradingView** is a local-only Chrome extension. It does not run a server, does not
make network requests, and does not collect analytics, telemetry, crash reports, or usage data.

## What the extension stores

All data stays in your browser profile:

| Key | Storage area | Purpose |
|---|---|---|
| `nkdvs:presets` | `chrome.storage.local` | Saved presets (settings, tags, notes, optional tester results). |
| `nkdvs:prefs` | `chrome.storage.local` | Panel preferences (capture defaults, diff summary, default sort, theme/compact values). |
| `dialogShortcutsEnabled` | `chrome.storage.local` | Whether the Export / Import CSV quick buttons appear inside TradingView's settings window (on by default). |
| `nkdvs:cta:sent` | `localStorage` (extension page) | Timestamp of the last CTA mail handoff, used for the one-message-a-minute cooldown. |

Nothing is sent anywhere, and none of these keys leave your machine.

## One-time migration from older installs

On first load after the rename, the panel checks the previous keys `nk618:presets` and
`nk618:prefs`. If the new keys do not exist yet, it copies those values into `nkdvs:presets` and
`nkdvs:prefs`, then removes the legacy keys. This happens locally, once.

## Network activity, analytics and remote code

- **Zero network requests.** The panel, content script, and service worker never call `fetch`,
  `XMLHttpRequest`, `WebSocket`, or `sendBeacon`, and bundle no third-party runtime libraries.
- **Zero analytics, zero telemetry.** No tracking, accounts, or identifiers.
- **Zero remote code.** All JavaScript is bundled into the extension at build time. There is no
  `eval`, `new Function`, or remotely loaded script.

## External actions (only when you click)

The extension opens an external destination only on an explicit click:

- **Send via Mail** opens your default mail client with a `mailto:` draft addressed to the nkdvs
  inbox (`nksoft.inc@gmail.com`). The draft is editable and is sent only by you from your mail app.
- **Copy email & draft** writes the recipient, subject, message and reply address to your local
  clipboard using the browser Clipboard API. Nothing leaves your machine.
- **Telegram** opens `https://t.me/nkdvs` in a new tab.
- **GitHub** opens `https://github.com/nkdvs` in a new tab.
- **GPL-3.0-or-later** in the panel footer opens the project's `LICENSE` file on GitHub
  (`https://github.com/nkdvs/tv-settings-snapshot/blob/main/LICENSE`) in a new tab.

Clicking these buttons hands off to your browser/mail client under that service's own privacy
terms. The extension itself sends nothing.

## Page access

The content script runs only on `https://*.tradingview.com/chart/*`. It reads the open indicator or
strategy settings window and the Strategy Tester report when you trigger an action. It adds at most
one closed-Shadow-DOM node in the settings window footer while **Dialog quick buttons** is on, and
removes it when you switch the setting off. No data is read passively from other tabs or sites.

## Contact

Questions about privacy can be sent through the in-panel **Work With NK** form or to
`nksoft.inc@gmail.com`.
