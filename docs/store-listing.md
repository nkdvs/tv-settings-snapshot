# Chrome Web Store listing draft

Use this as the copy and disclosure checklist for the first public submission of **NK - Settings
Snapshot for TradingView**. Verify character limits in the current Chrome Web Store developer
dashboard before submitting.

## Store listing

- **Name:** `NK - Settings Snapshot for TradingView`
- **Short description (max 132 chars):** `Save, compare, and restore TradingView indicator and strategy settings with local presets.`
- **Category:** Productivity (or Tools if Productivity is unavailable; choose the closest match)
- **Language:** English
- **Homepage URL:** `https://github.com/nkdvs/tv-settings-snapshot`
- **Support URL:** `https://github.com/nkdvs/tv-settings-snapshot/issues`
- **Privacy policy URL:** `https://github.com/nkdvs/tv-settings-snapshot/blob/main/PRIVACY.md`

### Detailed description

Save and restore TradingView indicator and strategy settings from a compact Chrome side panel.

- Export the open settings window as a `Name,Value` CSV snapshot and load a snapshot back into
  the dialog. Import only fills the fields; you review the values and click OK on the chart to
  apply.
- Save named presets locally with up to three colour-coded tags, pinning, notes, filtering,
  search and five sort orders.
- Compare a preset against another preset or the open dialog with an inline Diff card, then
  apply only the changes you want.
- Optionally capture Strategy Tester headline metrics (Total P&L, Max Drawdown, Win Rate, Profit
  Factor, Trades) and edit or paste them manually when needed.
- Toggle a pair of 28×28 px Export / Import CSV quick buttons inside TradingView's settings window
  footer next to Defaults. They live in an isolated closed Shadow DOM and remove cleanly when
  switched off.
- Back up presets to a date-stamped JSON pack and import packs from other installs.

Everything is stored locally in your browser profile. The extension makes no network requests,
uses no analytics or telemetry, bundles no remote code, and only opens external links or a mail
draft when you explicitly click those buttons. GPL-3.0-or-later.

TradingView is a trademark of its respective owner. This extension is an independent tool and is
not affiliated with, endorsed by, or sponsored by TradingView.

## Single purpose

Manage TradingView indicator and strategy settings from a Chrome side panel: snapshot settings to
CSV, fill or apply them to an open settings dialog, and keep local named presets with optional
Strategy Tester results.

## Permissions justification

| Permission / match | Justification |
|---|---|
| `storage` | Stores saved presets, panel preferences and the dialog-shortcut toggle in `chrome.storage.local` on the user's device. |
| `sidePanel` | Opens the extension UI in Chrome's side panel when the toolbar icon is clicked (`chrome.sidePanel.setPanelBehavior`). |
| `https://*.tradingview.com/chart/*` (content script) | Reads/writes the open TradingView indicator or strategy settings window and reads the Strategy Tester report only after a user action. |

No `host_permissions`, no `tabs` permission, no `clipboardWrite` permission is requested; the
Clipboard API is used only on a direct click of **Copy email & draft** inside the extension page.

## Privacy practices questionnaire (draft answers)

- Does the extension collect or use user data? **No.**
- Does it use remote code? **No** — all JavaScript is bundled at build time; there is no `eval`,
  `new Function` or remotely loaded script.
- Does it sell or transfer data to third parties? **No.**
- Does it use or transfer data for purposes unrelated to its single purpose? **No.**
- Does it use or transfer data to determine creditworthiness or for lending purposes? **No.**
- Data handling: settings snapshots, presets and tester figures remain in browser storage on the
  user's device. See `PRIVACY.md` for the full list of storage keys and the one-time legacy
  migration keys.

## Assets checklist

- [ ] Store icon 128×128 (`extension/icons/icon128.png`, black/transparent background checked).
- [ ] At least one screenshot, 1280×800 or 640×400, captured from the production build with
      synthetic data — source captures are in `docs/assets/` (see that folder's README).
- [ ] Optional small promo tile 440×280.
- [ ] Optional marquee promo tile 1400×560.
- [ ] Confirm the release tag `v1.0.0` produced `dist/nkdvs-tv-settings-snapshot-v1.0.0.zip` with
      `manifest.json` at the zip root and no preview harness in `sidepanel.js`.
- [ ] Paste the privacy policy URL above into the developer dashboard before review.
