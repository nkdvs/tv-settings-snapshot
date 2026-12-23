// Shared setting shapes used by the content script, the side panel and the preset engine.
// This module has no DOM or runtime imports, so every bundle and the Node checks can use it.

/** A value exactly as the settings window presents it. */
export type SnapshotValue = string | number | boolean

/** One settings row: the title TradingView shows, and the value beside it. */
export interface Setting {
  label: string
  value: SnapshotValue
}
