<p align="center">
  <img src="public/brand/app-icon.png" alt="NK Settings Snapshot icon" width="88" />
</p>

<h1 align="center">NK — Settings Snapshot for TradingView</h1>

<p align="center">
  Snapshot, compare, and restore TradingView indicator and strategy settings from a Chrome side panel.
</p>

<p align="center">
  <a href="https://github.com/nkdvs/tv-settings-snapshot/releases">
    <img src="https://img.shields.io/github/v/release/nkdvs/tv-settings-snapshot?label=release" alt="Latest release" />
  </a>
  <img src="https://img.shields.io/badge/Chrome-114%2B-blue" alt="Chrome 114 or later" />
  <img src="https://img.shields.io/badge/data-local%20only-success" alt="Local only" />
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/license-GPL--3.0--or--later-blue.svg" alt="GPL-3.0-or-later" />
  </a>
</p>

<p align="center">
  <a href="#install-in-30-seconds">Install</a> ·
  <a href="#quick-start">Quick Start</a> ·
  <a href="#privacy">Privacy</a> ·
  <a href="#custom-builds--support">Support</a> ·
  <a href="#developers">Developers</a>
</p>

<p align="center">
  <img src="docs/assets/panel-import-export.png?v=2" alt="Import and Export view" width="310" />
  &nbsp;
  <img src="docs/assets/panel-presets-diff.png?v=2" alt="Presets with an expanded preset and inline Diff" width="310" />
</p>

## What You Can Do

- **Export and import CSV snapshots** — save the open settings window as a `Name,Value` CSV, or
  load one back. Import fills the fields only: review them and click OK on the chart to apply.
- **Build a preset library** — save the current settings with up to three colour-coded tags, a
  name and notes; pin favourites and filter or sort by script, text or date.
- **Compare before applying** — inline **Diff** shows changed settings against another preset or
  the open dialog, and **Apply** fills the dialog without submitting it.
- **Keep Strategy Tester context** — optionally attach headline metrics (Total P&L, Max Drawdown,
  Win Rate, Profit Factor, Trades), or paste/edit them manually.
- **Use quick buttons inside TradingView** — toggle two compact Export / Import CSV buttons that
  sit beside **Defaults** in the settings window footer. Switch them off in Settings to remove them.
- **Back up and restore** — export all presets as a date-stamped JSON backup and import packs from
  another install.
- **Ask for custom work** — **Customize**, **Request New** and **Feedback** open a prefilled mail
  draft or Telegram. **Copy email & draft** copies the draft if no mail app is configured.

<p align="center">
  <img src="docs/assets/dialog-quick-buttons.png?v=2" alt="Export and Import CSV quick buttons in the TradingView settings dialog footer" width="520" />
</p>

## Install in 30 Seconds

Requires **Chrome 114+** (or a Chromium browser with side panel support).

1. Download the latest zip from [GitHub Releases](https://github.com/nkdvs/tv-settings-snapshot/releases)
   and unzip it.
2. Open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked**, and select the
   unzipped folder.
3. Click the toolbar icon to open the side panel.

## Quick Start

1. Open a TradingView chart with an indicator or strategy settings window open.
2. Open the side panel and click **Export CSV** to save a snapshot, or name and **Save preset** to
   keep it in your local library.
3. To restore settings, use **Import CSV** or **Apply** on a preset. The fields are filled in the
   open dialog; check the values and click OK on the chart when ready. Nothing is submitted for you.

## Privacy

Everything stays in your browser profile. The extension makes **no network requests**, includes no
analytics or telemetry, and bundles no remote code. Settings, presets and optional Strategy Tester
figures are stored locally; external links open only when you click them. Read
[PRIVACY.md](PRIVACY.md) for the full disclosure.

## Custom Builds & Support

Need something tailored — branding, colours, defaults, a different workflow, or a new tool?

- Telegram: [@nkdvs](https://t.me/nkdvs)
- GitHub: [@nkdvs](https://github.com/nkdvs)
- Issues and feature requests: [GitHub Issues](https://github.com/nkdvs/tv-settings-snapshot/issues)

## Developers

Contributions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for setup and guardrails, and
[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) for architecture, data formats and testing.

## License

Licensed under **GPL-3.0-or-later**, copyright © 2026 nkdvs. See [LICENSE](LICENSE) for the full
GNU General Public License v3.0 text.

This is an independent tool and is not affiliated with, endorsed by, or sponsored by TradingView.
TradingView is a trademark of its respective owner.
