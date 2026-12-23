# Development

Technical reference for **NK - Settings Snapshot for TradingView**. For installation and a
feature overview see [README.md](../README.md); for contributing rules see
[CONTRIBUTING.md](../CONTRIBUTING.md).

## Architecture

The extension is framework-free TypeScript bundled by esbuild into three IIFE bundles in
`extension/`: `content.js`, `background.js` and `sidepanel/sidepanel.js`.

```
src/
├── manifest.json          MV3 manifest (Chrome 114+)
├── background.ts          Service worker: makes the toolbar icon open the side panel
├── shared/                DOM-free code shared by panel, content script and Node tests
│   ├── messages.ts        Command / Reply contract and shared result types
│   ├── types.ts           SnapshotValue and Setting
│   ├── csv.ts, csv-rows.ts  Name,Value CSV codec and quoting parser
│   ├── metric-value.ts    Locale-aware figure, ratio and label parsing
│   └── metric-aliases.ts  Strategy Tester label aliases
├── content/               Runs on TradingView chart pages
│   ├── index.ts           chrome.runtime.onMessage handler, commands, storage shortcut init
│   ├── selectors.ts       Single source of TradingView DOM anchors + row traversal
│   ├── read.ts, write.ts, plan.ts, dom.ts, tabs.ts
│   ├── metrics-reader.ts, tester-rules.ts, tester-summary.ts
│   ├── dialog-shortcuts.ts  Closed Shadow DOM Export/Import buttons in dialog footer
│   └── log.ts             Shared logger and error types
├── snapshot/              Preset engine and CTA rules
│   ├── presets.ts         Storage keys, schema, CRUD, diffs, sorting, packs, quick-paste parse
│   └── cta.ts             CTA inbox / Telegram / GitHub constants, drafts, validation, mailto
└── sidepanel/             Side panel UI
    ├── sidepanel.ts       State, rendering, events, storage, boot
    ├── sidepanel.html     Markup (Import / Export, Presets, Settings views and CTA card)
    ├── sidepanel.css      Styling and responsive breakpoints
    ├── preview.ts         Preview harness (compiled in only for `npm run build:verify`)
    └── env.d.ts           Declares the compile-time __NKDVS_PREVIEW__ flag
```

### How the pieces connect

- The panel calls `chrome.tabs.sendMessage(tabId, command)` with a typed `Command` (`status`,
  `exportCsv`, `importCsv`, `readForPreset`, `applyPreset`, `captureTester`, `readDialogSettings`)
  and receives a `Reply` from the content script. Failures return `{ ok: false, error, code }`;
  the panel shows a toast and stays active instead of disabling controls.
- Presets and preferences live in `chrome.storage.local`. The content script reads
  `dialogShortcutsEnabled` directly and reacts live to `chrome.storage.onChanged`.
- **Closed Shadow DOM isolation** — the content script adds no global stylesheet and never touches
  `document.head`/`document.body`. Its only page node is `div[data-nkdvs-dialog-host="1"]` with a
  `mode: 'closed'` shadow root, inserted after `button#property-actions` only while the setting is
  on and the dialog footer exists.
- **Clue-based waits, no polling** — actions run on click, waits observe the page
  (`waitForSelector`, `waitForValue`) with named timeout constants, and no `setInterval` or
  `requestAnimationFrame` loop exists. `tests/check-clue-based-waits.mjs` guards this.
- **React-safe input writing** — TradingView inputs are framework-controlled, so values are set
  through the native `HTMLInputElement` value setter plus an `input` event, and clicks dispatch a
  full pointer/mouse sequence. The extension never clicks OK or submits the dialog.
- **Safe rendering** — every dynamic value interpolated into the panel's HTML templates goes
  through `esc()`; the content script builds DOM nodes with `createElement`/`textContent`.
- **Preview harness** — `src/sidepanel/preview.ts` exposes `window.__nkdvsPreview` only when built
  with `npm run build:verify` (`__NKDVS_PREVIEW__ = true`). Production builds fold the flag to
  `false`, so the harness is removed from `extension/sidepanel/sidepanel.js`.

### Permissions & local data

| Permission / match | Why it is used |
|---|---|
| `storage` | Saves presets, preferences and the dialog-shortcut toggle in `chrome.storage.local`. |
| `sidePanel` | Lets the toolbar icon open the side panel (`chrome.sidePanel.setPanelBehavior`). |
| `https://*.tradingview.com/chart/*` | Runs the content script only on TradingView chart pages to read/write the open dialog and read the tester report. |

No host permissions, no network requests, no analytics, no telemetry and no remote code. All data
stays in the browser profile: `nkdvs:presets`, `nkdvs:prefs`, `dialogShortcutsEnabled`
(`chrome.storage.local`) and `nkdvs:cta:sent` (`localStorage`). Existing installs from the previous
brand are migrated once from `nk618:presets` / `nk618:prefs`, then those legacy keys are removed.
External destinations (mail `mailto:`, Telegram, GitHub, license link) open only when clicked;
**Copy email & draft** only writes the draft text to your local clipboard. See
[PRIVACY.md](../PRIVACY.md) for the full disclosure.

**Scope notes**

- Only the **Inputs** tab rows that hold a text/date input, checkbox or dropdown are read and
  written. Colour swatches are skipped and counted in the panel.
- TradingView's DOM is reached through `src/content/selectors.ts`. If TradingView changes its
  markup, that is the one file to update.
- Tester capture applies to strategy reports; indicators simply report no tester.
- The panel defaults to the dark theme. A light palette and compact card rules exist in CSS, but
  their preferences currently have no UI toggle.

## Build & packaging

```bash
npm ci                  # Node >= 22
npm run typecheck       # tsc --noEmit (strict)
npm test                # 8 check scripts in tests/
npm run build           # production extension -> extension/
npm run build:verify    # preview-enabled build for tests/harness/
npm run watch           # rebuild on change
npm run package         # dist/nkdvs-tv-settings-snapshot-v<version>.zip
```

- `scripts/build.mjs` is the sole esbuild entry: it copies static files, renders the brand mark
  and toolbar icons from `public/brand/`, and writes three bundles into `extension/`.
- `scripts/package.mjs` zips `extension/` into `dist/` and refuses to package a preview harness
  build. Always finish with `npm run build` before packaging or releasing.
- CI runs typecheck, tests and the production build on Node 22 (`ubuntu-latest`) and uploads
  `extension/`; the release workflow packages on `v*` tags and attaches the zip to the GitHub
  Release.

## CSV format

```csv
Name,Value
"Slow MA Length",20
"Source","close"
"Plot MAs",true
```

- Header row is `Name,Value`; columns are located by name (case-insensitive).
- Text labels and string values are JSON-quoted; numbers and booleans are written bare.
- Rows keep dialog order, including repeated titles (paired by occurrence).
- On read, quoted cells stay text, bare cells are coerced to number/boolean; the legacy
  `__indicatorName` row is skipped. Files without `Name`/`Value` columns or with no rows are rejected.

## Preset JSON schema

`Export all` downloads a date-stamped `preset-backup-YYYY-MM-DD.json`; `Import pack` accepts this
shape or a bare array of presets. Export output looks like:

```json
{
  "schema": 1,
  "exportedAt": "2026-12-20T00:00:00.000Z",
  "presets": [
    {
      "id": "p_example",
      "name": "Guarded Accumulation · 4H",
      "scriptTitle": "Regime Compact",
      "tags": ["4H", "Guarded", "Gold"],
      "notes": "Protective SL on",
      "pinned": false,
      "createdAt": 1797200000000,
      "updatedAt": 1797200000000,
      "settings": [
        { "label": "Slow MA Length", "value": 20 },
        { "label": "Source", "value": "close" }
      ],
      "results": {
        "source": "tester",
        "capturedAt": 1797200000000,
        "metrics": {
          "netProfit": "2,500.00 USD",
          "netProfitPct": "+26.0%",
          "maxDd": "−12.3%",
          "maxDdAmount": "−1,200.00 USD",
          "winRate": "53.33%",
          "profitFactor": "2.79",
          "trades": "30"
        }
      }
    }
  ]
}
```

- `results.source` is `tester`, `fallback` or `manual`; `results` is optional.
- Imported presets with colliding IDs get a fresh ID instead of overwriting existing ones. Packs
  with an unsupported `schema` are rejected.
- Locally, presets are stored under `chrome.storage.local` key `nkdvs:presets` as
  `{ "schema": 1, "presets": [ ... ] }`. Preferences live in `nkdvs:prefs`, the dialog shortcut
  toggle in `dialogShortcutsEnabled` (all `chrome.storage.local`), and the CTA cooldown timestamp in
  `nkdvs:cta:sent` (`localStorage`).

## Tests & harnesses

**Checks (`npm test`)** — eight Node scripts in `tests/`:

| Script | Asserts |
|---|---|
| `tests/check-csv.mjs` | CSV header, round-trip, type coercion, repeated titles, legacy row, refusals |
| `tests/check-plan.mjs` | Occurrence pairing for repeated setting titles |
| `tests/check-metric-value.mjs` | Number formats, ratios and report-cell metric mapping |
| `tests/check-presets.mjs` | Schema, CRUD, tags, diffs, five sorts, packs, quick paste + 2 mutation probes |
| `tests/check-cta.mjs` | CTA constants, starters, spam refusals, mailto and clipboard drafts |
| `tests/check-panel-ids.mjs` | Panel HTML IDs match `byId()` usage both ways, no duplicates/dead actions |
| `tests/check-clue-based-waits.mjs` | No bare numeric sleeps; named timeout constants intact |
| `tests/check-isolation.mjs` | Built bytes: no legacy names, no head/body mounts, one closed shadow host, no submit/polling |

**Browser harnesses** live in `tests/harness/`:

- `tests/harness/fake-sidepanel.html` loads the **`build:verify`** panel at 320, 380 and 520 px
  with eight preview scenarios (missing-dialog warning, after-import diff, CTA form, presets,
  expanded row, results fallback, diff view, settings).
- `tests/harness/fake-tradingview.html` is a fake settings window and report strip for
  smoke-testing the built content script, including `chrome.storage` stubs and
  `__setDialogShortcuts(enabled)`.
- `npm run package` refuses to run if the preview harness is present in the bundle; always finish
  with `npm run build` before packaging or releasing.

## License

GPL-3.0-or-later, copyright © 2026 nkdvs. See [LICENSE](../LICENSE).
