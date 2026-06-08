// Waits for HTML to load so buttons are never "dead"
document.addEventListener('DOMContentLoaded', () => {
    
    // Connect JS to HTML Buttons
    const compilerToggleBtn = document.getElementById('compiler-toggle-btn');
    const compilerPanel = document.getElementById('compiler-panel');
    const stageFilesBtn = document.getElementById('stage-files-btn');
    const compilerFilePicker = document.getElementById('compiler-file-picker');
    const fetchGhBtn = document.getElementById('fetch-gh-btn');
    const compilerExecuteBtn = document.getElementById('compiler-execute-btn');
    
    const disabledZone = document.getElementById('disabled-zone');
    const enabledZone = document.getElementById('enabled-zone');
    const inventoryContainer = document.getElementById('unpacked-inventory-container');

    // Memory for staging files
    let stagedFilesMap = { manifest: null, html: null, cssFiles: [], jsFiles: [] };

    // ==========================================
    // 1. UI TOGGLES & LOCAL FILE UPLOAD
    // ==========================================
    compilerToggleBtn.addEventListener('click', () => {
        compilerPanel.style.display = compilerPanel.style.display === 'block' ? 'none' : 'block';
    });

    stageFilesBtn.addEventListener('click', () => {
        compilerFilePicker.click(); 
    });

    compilerFilePicker.addEventListener('change', (e) => {
        const files = Array.from(e.target.files);
        files.forEach(processStagedFile);
        compilerFilePicker.value = ''; // Reset input
    });

    function processStagedFile(file) {
        const name = file.name.toLowerCase();
        if (name.endsWith('.json')) { stagedFilesMap.manifest = file; renderStagedItem('tray-manifest', file.name, () => stagedFilesMap.manifest = null); }
        else if (name.endsWith('.html')) { stagedFilesMap.html = file; renderStagedItem('tray-html', file.name, () => stagedFilesMap.html = null); }
        else if (name.endsWith('.css')) { stagedFilesMap.cssFiles.push(file); renderStagedItem('tray-css', file.name, () => stagedFilesMap.cssFiles = stagedFilesMap.cssFiles.filter(f => f !== file)); }
        else if (name.endsWith('.js')) { stagedFilesMap.jsFiles.push(file); renderStagedItem('tray-js', file.name, () => stagedFilesMap.jsFiles = stagedFilesMap.jsFiles.filter(f => f !== file)); }
    }

    function renderStagedItem(trayId, filename, removeCallback) {
        const tray = document.getElementById(trayId);
        // Clear placeholder text if it's the first file
        if(tray.querySelector('span[style]')) tray.innerHTML = ''; 

        const div = document.createElement('div');
        div.className = 'staged-file-item';
        div.innerHTML = `<span>📄 ${filename}</span><button style="background:none; border:none; color:#da3637; cursor:pointer; font-weight:bold;">X</button>`;
        div.querySelector('button').onclick = () => { div.remove(); removeCallback(); };
        tray.appendChild(div);
    }

    // ==========================================
    // 2. GITHUB STREAMER
    // ==========================================
    fetchGhBtn.addEventListener('click', async () => {
        const owner = document.getElementById('gh-owner').value;
        const repo = document.getElementById('gh-repo').value;
        const list = document.getElementById('github-file-list');
        
        if (!owner || !repo) return alert("Enter both owner and repo.");
        
        list.innerHTML = 'Scanning repository...';
        try {
            const res = await fetch(`https://api.github.com/repos/${owner}/${repo}/contents/`);
            if (res.status === 403) return alert("GitHub API Rate Limit hit. Please wait an hour or use local files.");
            if (!res.ok) return alert(`GitHub Error: ${res.status}. Is the repo public and spelled correctly?`);
            
            const files = await res.json();
            list.innerHTML = '';
            files.forEach(file => {
                if(file.type === 'file' && file.download_url) {
                    const btn = document.createElement('button');
                    btn.className = 'btn'; 
                    btn.style.cssText = "background:#21262d; border-color:#30363d; margin:2px; font-weight:normal; font-size:12px;";
                    btn.innerText = `+ Stream ${file.name}`;
                    btn.onclick = async () => {
                        btn.innerText = "Downloading...";
                        const content = await (await fetch(file.download_url)).text();
                        processStagedFile(new File([content], file.name, {type: "text/plain"}));
                        btn.innerText = "✓ Added";
                    };
                    list.appendChild(btn);
                }
            });
        } catch (e) { 
            alert("Network error. Check console for details."); 
            console.error(e);
        }
    });

    // ==========================================
    // 3. COMPILER ENGINE
    // ==========================================
    compilerExecuteBtn.addEventListener('click', async () => {
        if (!stagedFilesMap.manifest || !stagedFilesMap.html) return alert("Error: You must stage at least a Manifest (.json) and Layout (.html)");

        try {
            let config = JSON.parse(await stagedFilesMap.manifest.text());
            let html = await stagedFilesMap.html.text();
            let css = (await Promise.all(stagedFilesMap.cssFiles.map(f => f.text()))).join('\n');
            let js = (await Promise.all(stagedFilesMap.jsFiles.map(f => f.text()))).join('\n');

            const payload = {
                id: config.id || "tool-" + Date.now(),
                title: config.title || "Untitled Module",
                description: config.description || "",
                direction: config.direction || "right",
                compiledSource: `<!DOCTYPE html><html><head><style>body{color:#c9d1d9; font-family:sans-serif; margin:0; padding:10px; background-color:#161b22;}${css}</style></head><body>${html}<script>${js}<\/script></body></html>`
            };

            chrome.storage.local.get(['customUserTools'], (res) => {
                const tools = res.customUserTools || [];
                if (tools.some(t => t.id === payload.id)) return alert("A module with this ID is already installed. Purge it from the Maintenance list first.");
                
                tools.push(payload);
                chrome.storage.local.set({ customUserTools: tools }, () => {
                    alert(`Success! "${payload.title}" has been compiled.`);
                    location.reload(); 
                });
            });
        } catch (e) { 
            alert("Compilation Failed: The Manifest JSON has a syntax error."); 
            console.error(e);
        }
    });

    // ==========================================
    // 4. DRAG & DROP WORKSPACE
    // ==========================================
    function createTileElement(config, targetZone) {
        const tile = document.createElement('div');
        tile.className = 'tile'; 
        tile.id = config.id; 
        tile.setAttribute('draggable', 'true');
        tile.innerHTML = `<div>${config.title}</div><div style="font-weight:normal; font-size:12px; color:#8b949e; margin-top:5px;">${config.description}</div>`;
        
        tile.addEventListener('dragstart', (e) => {
            tile.classList.add('dragging');
            e.dataTransfer.setData('text/plain', tile.id);
        });
        tile.addEventListener('dragend', () => tile.classList.remove('dragging'));
        
        targetZone.appendChild(tile);
    }

    [disabledZone, enabledZone].forEach(zone => {
        zone.addEventListener('dragover', (e) => e.preventDefault()); // Allows drop
        zone.addEventListener('drop', (e) => {
            e.preventDefault();
            const id = e.dataTransfer.getData('text/plain');
            const tile = document.getElementById(id);
            if (tile) {
                zone.appendChild(tile);
                saveTileState();
            }
        });
    });

    function saveTileState() {
        const activeIds = Array.from(enabledZone.children).map(tile => tile.id);
        chrome.storage.local.set({ enabledTools: activeIds });
    }

    // ==========================================
    // 5. INVENTORY & STARTUP RENDERER
    // ==========================================
    chrome.storage.local.get(['enabledTools', 'customUserTools'], (res) => {
        const enabled = res.enabledTools || [];
        const tools = res.customUserTools || [];
        
        // 1. Build Drag & Drop Tiles
        tools.forEach(config => {
            const targetZone = enabled.includes(config.id) ? enabledZone : disabledZone;
            createTileElement(config, targetZone);
        });

        // 2. Build Inventory Manager
        inventoryContainer.innerHTML = '';
        if(tools.length === 0) {
            inventoryContainer.innerHTML = '<div style="color:#8b949e; font-style:italic;">No modules installed. Use the compiler above to add some.</div>';
        } else {
            tools.forEach(tool => {
                const row = document.createElement('div');
                row.className = 'inventory-item';
                row.innerHTML = `<div><strong>${tool.title}</strong> <span style="font-size:10px; color:#8b949e;">(${tool.id})</span></div><button class="btn" style="background:#da3637; border-color:#da3637;">🗑️ Purge Data</button>`;
                row.querySelector('button').onclick = () => {
                    if(confirm(`Permanently delete the module "${tool.title}"?`)) {
                        const newTools = tools.filter(t => t.id !== tool.id);
                        const newEnabled = enabled.filter(id => id !== tool.id);
                        chrome.storage.local.set({ customUserTools: newTools, enabledTools: newEnabled }, () => location.reload());
                    }
                };
                inventoryContainer.appendChild(row);
            });
        }
    });
});