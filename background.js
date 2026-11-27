chrome.action.onClicked.addListener(({ windowId }) => {
  chrome.sidePanel.open({ windowId })
    .then(() => chrome.runtime.sendMessage({ windowId }).catch(() => {}))
    .catch(console.error);
});
