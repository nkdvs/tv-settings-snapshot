# Changelog

All notable changes to **NK - Settings Snapshot for TradingView** are documented here.

## [1.0.0] — 2026-12-20

Initial public release.

### Added

- **Import / Export CSV** — read the open TradingView indicator/strategy settings window, download
  a `Name,Value` CSV snapshot, and load a CSV back into the dialog. Import only fills fields; the
  user still confirms with OK on the chart. Shows a per-row diff summary after loading.
- **Presets** — save and restore named settings presets locally with up to three coloured tags,
  pinning, notes, script filter, search and five sort orders. Includes occurrence-aware diffs
  against another preset or the open dialog, inline results editing, and compact `K` formatting
  with exact raw values in tooltips.
- **Strategy Tester capture** — optional headline metrics attached to a preset (Total P&L amount
  and %, Max DD % and amount, Win Rate, Profit Factor, Trades), with a report-strip reader, a
  panel-scan fallback, and manual paste/edit entry.
- **Dialog quick buttons** — an optional pair of 28×28 px Export / Import CSV buttons inside the
  settings window footer, mounted in a closed Shadow DOM host and removable with zero page residue.
- **Settings & backup** — dialog shortcut toggle, capture defaults, default sort, date-stamped
  JSON pack export/import (`preset-backup-YYYY-MM-DD.json`) and clear-all.
- **Work With NK** — Customize, Request New and Feedback intents that open a prefilled mail
  draft or Telegram, with honeypot, dwell, cooldown and length validation, plus a **Copy email &
  draft** clipboard fallback for machines without a mail handler.
- **Privacy & isolation** — local-only storage, no network requests, no polling, no auto-submit,
  no remote code.
- **Brand assets** — single-source logo rendering (256 px transparent header mark from
  `NK-Logo-Web.png`, 16/32/48/128 toolbar icons from the rounded `app-icon.png` source) and a WebP
  panel glow.
- **Cross-platform build & packaging** — esbuild bundles, Node check scripts, and a zero-dependency
  `npm run package` zip step.
- **License & community files** — GPL-3.0-or-later, privacy, security, contributing, changelog,
  CI/release workflows, issue and PR templates.
- **Production polish** — footer now reads `© 2026 NK · GPL-3.0-or-later · Local only` with a
  link to the project license, plus crisp high-DPI README screenshots and an end-user-focused
  README with separate developer documentation.

### Changed

- Rebranded from the previous NK618 namespace to **nkdvs**. Existing local installs are migrated
  once on load from the legacy storage keys `nk618:presets` and `nk618:prefs` to `nkdvs:presets`
  and `nkdvs:prefs`; the legacy keys are then removed.
- Package identity is `nkdvs-tv-settings-snapshot`; repository is `nkdvs/tv-settings-snapshot`; the
  Chrome display name is `NK - Settings Snapshot for TradingView`.
