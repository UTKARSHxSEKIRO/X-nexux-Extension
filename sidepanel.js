let expandedToolsCount = 0;

document.getElementById('edit-config-btn').addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('dashboard.html') });
});

function renderDynamicSidebar() {
  chrome.storage.local.get(['enabledTools', 'customUserTools'], (result) => {
    const enabledTools = result.enabledTools || [];
    const customUserTools = result.customUserTools || [];
    const gridContainer = document.getElementById('tiles-grid-container');
    const leftWing = document.getElementById('left-wing-slots');
    const rightWing = document.getElementById('right-wing-slots');

    gridContainer.innerHTML = ''; leftWing.innerHTML = ''; rightWing.innerHTML = '';
    expandedToolsCount = 0;

    let activeToolObjects = customUserTools.filter(t => enabledTools.includes(t.id));

    if (activeToolObjects.length === 0) {
      gridContainer.innerHTML = '<div style="color:#8b949e; text-align:center; padding:20px; border: 1px dashed #30363d; border-radius: 6px;">Workspace empty. Drag a module to "Active" in the dashboard.</div>';
      return;
    }

    activeToolObjects.forEach((tool, index) => {
      const direction = tool.direction || (index % 2 === 0 ? 'right' : 'left');
      const tile = document.createElement('div');
      tile.className = 'tool-tile'; 
      tile.id = `tile-${tool.id}`;
      tile.innerHTML = direction === 'left' ? `<span>◁ ${tool.title.toUpperCase()}</span>` : `<span>${tool.title.toUpperCase()} ▷</span>`;
      gridContainer.appendChild(tile);

      const drawer = document.createElement('div');
      drawer.className = 'sidebar-drawer'; 
      drawer.id = `drawer-${tool.id}`;
      
      const sandboxFrame = document.createElement('iframe');
      sandboxFrame.style.width = '100%'; 
      sandboxFrame.style.height = '100%'; 
      sandboxFrame.style.border = 'none';
      sandboxFrame.srcdoc = tool.compiledSource; 
      
      drawer.appendChild(sandboxFrame);
      (direction === 'left' ? leftWing : rightWing).appendChild(drawer);

      tile.addEventListener('click', () => {
        if (drawer.style.display === 'block') {
          drawer.style.display = 'none';
          expandedToolsCount = Math.max(0, expandedToolsCount - 1);
        } else {
          if (expandedToolsCount >= 2) return alert("Maximum 2 tool sidebars can be expanded.");
          drawer.style.display = 'block'; expandedToolsCount++;
        }
      });
    });
  });
}

document.addEventListener('DOMContentLoaded', renderDynamicSidebar);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && (changes.enabledTools || changes.customUserTools)) renderDynamicSidebar();
});

// ==========================================
// THE GOD-MODE API & MEMORY BRIDGE
// ==========================================
window.addEventListener('message', (event) => {
  const request = event.data;
  if (!request || !request.action) return;
  
  if (request.action === "OPEN_TAB") chrome.tabs.create({ url: request.targetUrl });
  if (request.action === "DOWNLOAD_DATA") chrome.downloads.download({ url: request.fileData, filename: request.fileName || "export.json" });
  if (request.action === "NOTIFY") chrome.notifications.create({ type: 'basic', iconUrl: 'icon.png', title: 'X-Nexus', message: request.msg });

  if (request.action === "SAVE_MEMORY") {
    let storageObj = {};
    storageObj[request.key] = request.payload;
    chrome.storage.local.set(storageObj);
  }
  
  if (request.action === "LOAD_MEMORY") {
    chrome.storage.local.get([request.key], (res) => {
      // THE FIX: Broadcast memory to all iframes so it never gets lost
      document.querySelectorAll('iframe').forEach(iframe => {
        if(iframe.contentWindow) {
          iframe.contentWindow.postMessage({
            action: "MEMORY_DELIVERY",
            key: request.key,
            payload: res[request.key]
          }, "*");
        }
      });
    });
  }
});