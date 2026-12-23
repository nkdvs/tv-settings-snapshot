# Contributing

Thanks for helping improve **NK - Settings Snapshot for TradingView**.

For the architecture, data formats, build details and harness usage, read
[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).

## Prerequisites

- Node.js **>= 22** (see `engines` in `package.json`)
- npm
- Chrome 114+ (the extension uses `chrome.sidePanel`)

## Setup

```bash
npm ci
npm run typecheck
npm test
npm run build
npm run build:verify
```

- `npm run build` runs `scripts/build.mjs` and writes the production extension to `extension/`
  (load it unpacked from `chrome://extensions` with Developer mode on).
- `npm run build:verify` builds with the preview harness enabled so
  `tests/harness/fake-sidepanel.html` works. Do not package or release this build.
- `npm run package` (`scripts/package.mjs`) zips the production `extension/` into `dist/` and
  refuses to run if the preview harness is present.

## Codebase guardrails

These are enforced by the checks in `tests/` (run by `npm test`) and expected in every PR:

- **No polling.** No `setInterval` / `requestAnimationFrame` loops. Waits are clue-based
  (`waitForSelector`, `waitForValue`) with named timeout constants, never bare numeric `sleep()`
  calls.
- **No auto-submit.** The extension fills fields in the TradingView dialog and never clicks OK or
  submits the dialog. The user confirms the change on the chart.
- **Closed Shadow DOM only** for the dialog shortcut host. The content script must not inject
  global styles, touch `document.head`, or mount anything else on the page. The host is gated by
  `dialogShortcutsEnabled` and removed when switched off.
- **Escape panel HTML.** Every dynamic interpolation rendered into `sidepanel.ts` template strings
  goes through `esc()`. Prefer safe DOM APIs (`createElement`, `textContent`) in the content script.
- **No legacy names in `src/` or built bundles.** `tests/check-isolation.mjs` guards this.
- **Keep storage compatibility.** Do not rename `nkdvs:presets`, `nkdvs:prefs`,
  `dialogShortcutsEnabled`, `nkdvs:cta:sent`, or the one-time legacy migration keys
  `nk618:presets` / `nk618:prefs` without a migration plan.
- **Keep panel IDs in sync.** `tests/check-panel-ids.mjs` requires every `byId()` in
  `src/sidepanel/sidepanel.ts` to exist in `sidepanel.html` and vice versa.

## Pull request checklist

- [ ] `npm run typecheck` passes
- [ ] `npm test` passes (all eight checks in `tests/`)
- [ ] `npm run build` succeeds
- [ ] `npm run build:verify` succeeds if you touched the preview harness or side panel
- [ ] No secrets, personal emails, or machine-specific paths added
- [ ] Behaviour changes are described in the PR and, when user-facing, in `CHANGELOG.md`
- [ ] Guardrails above are respected

## Harnesses

- `tests/harness/fake-sidepanel.html` — preview the built panel with synthetic preset data.
- `tests/harness/fake-tradingview.html` — smoke-test the built content script against a fake
  settings dialog and Tester report strip.

## Licensing of contributions

By submitting a contribution you agree that it is licensed under **GPL-3.0-or-later**, the same
license as this project (see [LICENSE](LICENSE)).
