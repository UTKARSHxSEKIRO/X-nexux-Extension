// Opens the custom side panel when you click the extension icon in the toolbar
chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch((error) => console.error("SidePanel Error:", error));