# Screenshots

These captures come from the verify preview harness with synthetic preset data only — no real
account names, balances, or personal chart details. Re-capture if the footer or major panel UI
changes before a release.

- [x] `panel-import-export.png` — dark side panel on the **Import / Export** tab (380×1040), with
      the active script title, the Save to Presets card and the Work With NK card visible.
- [x] `panel-presets-diff.png` — **Presets** tab (380×1320) with a preset row expanded and its
      inline **Diff** card open, showing a few changed rows and the metric well.
- [x] `dialog-quick-buttons.png` — TradingView-style settings window footer mock (500×140) with
      the two 28×28 px Export and Import CSV buttons mounted beside the Defaults button. No
      account or chart details.

The side-panel captures are 380 px wide on a dark theme; the dialog footer uses the closed Shadow
DOM host from the built content script. After adding or replacing files, check that each relative
link in the root `README.md` points to the matching filename.
