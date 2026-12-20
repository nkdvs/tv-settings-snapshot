// The service worker has one job: make the toolbar icon open the side panel. Applied on the worker's
// own start as well as on install, because a flag reset by a browser update would otherwise leave an
// icon that silently does nothing.
const LABEL = '[nkdvs-background]'

async function openPanelOnIconClick(): Promise<void> {
  if (!chrome.sidePanel?.setPanelBehavior) {
    console.warn(LABEL, 'chrome.sidePanel.setPanelBehavior is unavailable')
    return
  }
  try {
    await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })
    console.info(LABEL, 'the toolbar icon opens the side panel')
  } catch (err) {
    console.warn(LABEL, 'the panel behavior could not be applied', err)
  }
}

void openPanelOnIconClick()
chrome.runtime.onInstalled.addListener(() => void openPanelOnIconClick())
