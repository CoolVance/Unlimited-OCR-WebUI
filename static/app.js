/**
 * Unlimited-OCR WebUI Frontend Application Logic
 */

document.addEventListener('DOMContentLoaded', () => {
    // -------------------------------------------------------------------------
    // Client ID Initialization
    // -------------------------------------------------------------------------
    let clientId = localStorage.getItem('unlimited_ocr_client_id');
    if (!clientId) {
        clientId = crypto.randomUUID();
        localStorage.setItem('unlimited_ocr_client_id', clientId);
    }

    // -------------------------------------------------------------------------
    // DOM Elements
    // -------------------------------------------------------------------------
    
    // Config Elements
    const promptInput = document.getElementById('ocr-prompt');
    const modeGundam = document.getElementById('mode-gundam');
    const modeBase = document.getElementById('mode-base');
    const enableNgram = document.getElementById('enable-ngram');
    const ngramSlider = document.getElementById('ngram-size');
    const ngramVal = document.getElementById('ngram-val');
    const windowSlider = document.getElementById('window-size');
    const windowVal = document.getElementById('window-val');
    const maxTokensSlider = document.getElementById('max-tokens');
    const tokensVal = document.getElementById('tokens-val');
    const tempSlider = document.getElementById('temperature');
    const tempVal = document.getElementById('temp-val');
    const repPenaltySlider = document.getElementById('rep-penalty');
    const repVal = document.getElementById('rep-val');
    const freqPenaltySlider = document.getElementById('freq-penalty');
    const freqVal = document.getElementById('freq-val');
    const presPenaltySlider = document.getElementById('pres-penalty');
    const presVal = document.getElementById('pres-val');
    const toppSlider = document.getElementById('topp-size');
    const toppVal = document.getElementById('topp-val');
    const topkSlider = document.getElementById('topk-size');
    const topkVal = document.getElementById('topk-val');
    const minpSlider = document.getElementById('minp-size');
    const minpVal = document.getElementById('minp-val');
    const minTokensSlider = document.getElementById('min-tokens');
    const minTokensVal = document.getElementById('min-tokens-val');
    const samplingSeedInput = document.getElementById('sampling-seed');
    const ignoreEosCheckbox = document.getElementById('ignore-eos');

    // Workspace & Upload Elements
    const dropZone = document.getElementById('drop-zone');
    const fileInput = document.getElementById('file-input');
    const btnBrowse = document.getElementById('btn-browse');
    const viewerContainer = document.getElementById('viewer-container');
    const btnToggleBoxes = document.getElementById('btn-toggle-boxes');
    const btnClearFile = document.getElementById('btn-clear-file');
    const leftPanel = document.querySelector('.panel-left .panel-body');

    // Output & Tabs
    const tabBtns = document.querySelectorAll('.tab-btn');
    const tabContents = document.querySelectorAll('.tab-content');
    const btnCopy = document.getElementById('btn-copy');
    const btnOcr = document.getElementById('btn-ocr');
    const outputContainers = document.querySelectorAll('.output-container');
    
    // Stats & Output Content
    const ocrStats = document.getElementById('ocr-stats');
    const statTokens = document.getElementById('stat-tokens');
    const statLatency = document.getElementById('stat-latency');
    const ocrStatusText = document.getElementById('ocr-status-text');
    const ocrLoader = document.getElementById('ocr-loader');
    const outputClean = document.getElementById('output-clean');
    const outputLayout = document.getElementById('output-layout');
    const outputRaw = document.getElementById('output-raw');
    
    const toast = document.getElementById('toast');

    // History UI
    const btnHistory = document.getElementById('btn-history');
    const historySidebar = document.getElementById('history-sidebar');
    const historyOverlay = document.getElementById('history-overlay');
    const btnCloseHistory = document.getElementById('btn-close-history');
    const historyList = document.getElementById('history-list');
    const showOriginalCheckbox = document.getElementById('show-original-checkbox');
    const batchDeleteBar = document.getElementById('batch-delete-bar');
    const batchDeleteText = document.getElementById('batch-delete-text');
    const btnBatchDelete = document.getElementById('btn-batch-delete');
    const btnBatchCancel = document.getElementById('btn-batch-cancel');
    
    const smartDeleteOverlay = document.getElementById('smart-delete-overlay');
    const smartDeleteModal = document.getElementById('smart-delete-modal');
    const smartDeleteMsg = document.getElementById('smart-delete-msg');
    const smartDeleteSimilarBox = document.getElementById('smart-delete-similar-box');
    const smartDeleteSimilarMsg = document.getElementById('smart-delete-similar-msg');
    const btnSmartDeleteCancel = document.getElementById('btn-smart-delete-cancel');
    const btnSmartDeleteSelected = document.getElementById('btn-smart-delete-selected');
    const btnSmartDeleteAll = document.getElementById('btn-smart-delete-all');

    // -------------------------------------------------------------------------
    // Application State
    // -------------------------------------------------------------------------
    let currentFile = null;      // Holds the active uploaded file info
    let isOcrRunning = false;
    let showBoxesOverlay = true; // Bounding box toggler
    
    // Cache parsed layout blocks per page
    // Format: { pageNum: [ { type, ymin, xmin, ymax, xmax, text }, ... ] }
    let pageLayoutCache = {};
    let activeHoveredBlock = { pageNum: -1, index: -1 };
    
    let lastSelectedCardIndex = -1; // For shift-click multiselect

    function syncCardHover(pageNum, index, scrollToCard) {
        document.querySelectorAll('.layout-block-card.highlighted').forEach(c => c.classList.remove('highlighted'));
        if (pageNum !== -1 && index !== -1) {
            const card = document.getElementById(`layout-card-${pageNum}-${index}`);
            if (card) {
                card.classList.add('highlighted');
                if (scrollToCard) {
                    const layoutTab = document.getElementById('tab-layout-analysis');
                    if (layoutTab && layoutTab.classList.contains('active')) {
                        const container = document.getElementById('output-layout');
                        isSyncingRight = true;
                        
                        const containerRect = container.getBoundingClientRect();
                        const cardRect = card.getBoundingClientRect();
                        
                        if (cardRect.top < containerRect.top || cardRect.bottom > containerRect.bottom) {
                            card.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        }
                        
                        setTimeout(() => { isSyncingRight = false; }, 300);
                    }
                }
            }
        }
    }

    // -------------------------------------------------------------------------
    // Helper: Generate CSS Cropped Image HTML
    // -------------------------------------------------------------------------
    function generateCroppedImageHtml(pageNum, xmin, ymin, xmax, ymax) {
        if (xmax <= xmin || ymax <= ymin) return '';
        const imgElement = document.querySelector(`.canvas-wrapper[data-page-num="${pageNum}"] .preview-image`);
        const pageUrl = imgElement ? imgElement.src : '';
        if (!pageUrl) return '';

        const widthPct = (xmax - xmin);
        const heightPct = (ymax - ymin);
        
        return `
        <div class="image-crop-container" style="
            width: 100%;
            position: relative;
            overflow: hidden;
            margin: 10px 0;
            border-radius: 6px;
            box-shadow: 0 4px 12px rgba(0,0,0,0.1);
            border: 1px solid var(--border-color);
            background: var(--bg-secondary);
        ">
            <div style="padding-bottom: ${ heightPct / widthPct * 100 }%;"></div>
            <img src="${pageUrl}" style="
                position: absolute;
                top: ${ -ymin / heightPct * 100 }%;
                left: ${ -xmin / widthPct * 100 }%;
                width: ${ 1000 / widthPct * 100 }%;
                height: ${ 1000 / heightPct * 100 }%;
                max-width: none;
                pointer-events: none;
            ">
        </div>`;
    }

    // -------------------------------------------------------------------------
    // Intelligent Scroll Sync
    // -------------------------------------------------------------------------
    let isSyncingLeft = false;
    let isSyncingRight = false;
    let scrollSyncTimeoutLeft = null;
    let scrollSyncTimeoutRight = null;

    function getCenterBlockFromLeftPanel() {
        const panelRect = leftPanel.getBoundingClientRect();
        const centerY = panelRect.top + panelRect.height / 2;
        
        const wrappers = Array.from(document.querySelectorAll('.canvas-wrapper'));
        for (const wrapper of wrappers) {
            const rect = wrapper.getBoundingClientRect();
            if (rect.top <= centerY && rect.bottom >= centerY) {
                const pageNum = parseInt(wrapper.dataset.pageNum);
                const blocks = pageLayoutCache[pageNum];
                if (!blocks || blocks.length === 0) continue;
                
                const relativeY = centerY - rect.top;
                const normY = (relativeY / rect.height) * 1000;
                
                let closestIdx = 0;
                let minDiff = Infinity;
                for (let i = 0; i < blocks.length; i++) {
                    const blockCenter = (blocks[i].ymin + blocks[i].ymax) / 2;
                    const diff = Math.abs(blockCenter - normY);
                    if (diff < minDiff) {
                        minDiff = diff;
                        closestIdx = i;
                    }
                }
                return { pageNum, index: closestIdx };
            }
        }
        return null;
    }

    function getCenterBlockFromRightPanel(container, isLayoutTab) {
        const containerRect = container.getBoundingClientRect();
        const centerY = containerRect.top + containerRect.height / 2;
        
        const selector = isLayoutTab ? '.layout-block-card' : '.syncable-block';
        const elements = Array.from(container.querySelectorAll(selector));
        if (elements.length === 0) return null;
        
        let closest = null;
        let minDiff = Infinity;
        for (const el of elements) {
            const rect = el.getBoundingClientRect();
            const elCenter = rect.top + rect.height / 2;
            const diff = Math.abs(elCenter - centerY);
            if (diff < minDiff) {
                minDiff = diff;
                closest = el;
            }
        }
        
        if (closest) {
            const match = closest.id.match(/-(\d+)-(\d+)$/);
            if (match) return { pageNum: parseInt(match[1]), index: parseInt(match[2]) };
        }
        return null;
    }

    leftPanel.addEventListener('scroll', (e) => {
        if (isOcrRunning) return;
        if (isSyncingLeft) return;
        
        const activeTab = document.querySelector('.tab-content.active');
        if (!activeTab || activeTab.id === 'tab-raw-output') return;
        
        isSyncingRight = true;
        
        const target = getCenterBlockFromLeftPanel();
        if (target) {
            const cardId = activeTab.id === 'tab-layout-analysis' 
                ? `layout-card-${target.pageNum}-${target.index}`
                : `clean-block-${target.pageNum}-${target.index}`;
                
            const el = document.getElementById(cardId);
            if (el) {
                const container = activeTab.querySelector('.output-container');
                const containerRect = container.getBoundingClientRect();
                const elRect = el.getBoundingClientRect();
                const targetScrollTop = container.scrollTop + (elRect.top - containerRect.top) - (containerRect.height / 2) + (elRect.height / 2);
                
                container.scrollTo({ top: targetScrollTop, behavior: 'auto' });
            }
        }
        
        clearTimeout(scrollSyncTimeoutRight);
        scrollSyncTimeoutRight = setTimeout(() => { isSyncingRight = false; }, 150);
    });

    outputContainers.forEach(container => {
        container.addEventListener('scroll', (e) => {
            if (isOcrRunning) return;
            if (isSyncingRight) return;
            
            const activeTab = container.closest('.tab-content');
            if (!activeTab || !activeTab.classList.contains('active')) return;
            if (activeTab.id === 'tab-raw-output') return;
            
            isSyncingLeft = true;
            
            const target = getCenterBlockFromRightPanel(container, activeTab.id === 'tab-layout-analysis');
            if (target) {
                const wrapper = document.querySelector(`.canvas-wrapper[data-page-num="${target.pageNum}"]`);
                if (wrapper) {
                    const blocks = pageLayoutCache[target.pageNum];
                    if (blocks && blocks[target.index]) {
                        const block = blocks[target.index];
                        const wrapperRect = wrapper.getBoundingClientRect();
                        const panelRect = leftPanel.getBoundingClientRect();
                        
                        const relativeTop = wrapperRect.top - panelRect.top + leftPanel.scrollTop;
                        const blockCenter = ((block.ymin + block.ymax) / 2 / 1000) * wrapper.clientHeight;
                        const targetScroll = relativeTop + blockCenter - (leftPanel.clientHeight / 2);
                        
                        leftPanel.scrollTo({ top: targetScroll, behavior: 'auto' });
                    }
                }
            }
            
            clearTimeout(scrollSyncTimeoutLeft);
            scrollSyncTimeoutLeft = setTimeout(() => { isSyncingLeft = false; }, 150);
        });
    });

    // -------------------------------------------------------------------------
    // Slider Listeners (Dynamic display update)
    // -------------------------------------------------------------------------
    // Sliders & Checkboxes (Dynamic display update)
    enableNgram.addEventListener('change', () => {
        ngramSlider.disabled = !enableNgram.checked;
        windowSlider.disabled = !enableNgram.checked;
        ngramSlider.style.opacity = enableNgram.checked ? 1 : 0.5;
        windowSlider.style.opacity = enableNgram.checked ? 1 : 0.5;
    });
    const syncSliders = (slider, input) => {
        slider.addEventListener('input', () => input.value = slider.value);
        input.addEventListener('input', () => slider.value = input.value);
        input.addEventListener('change', () => {
            let val = parseFloat(input.value);
            const min = parseFloat(input.min);
            const max = parseFloat(input.max);
            if (isNaN(val)) val = min;
            if (val < min) val = min;
            if (val > max) val = max;
            input.value = val;
            slider.value = val;
        });
    };

    syncSliders(ngramSlider, ngramVal);
    syncSliders(windowSlider, windowVal);
    syncSliders(maxTokensSlider, tokensVal);
    syncSliders(tempSlider, tempVal);
    if (repPenaltySlider && repVal) syncSliders(repPenaltySlider, repVal);
    if (freqPenaltySlider && freqVal) syncSliders(freqPenaltySlider, freqVal);
    if (presPenaltySlider && presVal) syncSliders(presPenaltySlider, presVal);
    if (toppSlider && toppVal) syncSliders(toppSlider, toppVal);
    if (topkSlider && topkVal) syncSliders(topkSlider, topkVal);
    if (minpSlider && minpVal) syncSliders(minpSlider, minpVal);
    if (minTokensSlider && minTokensVal) syncSliders(minTokensSlider, minTokensVal);

    // 高级扩展参数面板折叠/展开切换
    const btnToggleAdvanced = document.getElementById('btn-toggle-advanced');
    const advancedPanel = document.getElementById('advanced-panel');
    const advancedToggleText = document.getElementById('advanced-toggle-text');
    const advancedIcon = document.getElementById('advanced-icon');

    if (btnToggleAdvanced && advancedPanel) {
        btnToggleAdvanced.addEventListener('click', () => {
            const isCollapsed = advancedPanel.classList.contains('collapsed');
            if (isCollapsed) {
                advancedPanel.classList.remove('collapsed');
                if (advancedToggleText) advancedToggleText.textContent = '收起高级参数';
                if (advancedIcon) advancedIcon.style.transform = 'rotate(180deg)';
            } else {
                advancedPanel.classList.add('collapsed');
                if (advancedToggleText) advancedToggleText.textContent = '更多高级参数';
                if (advancedIcon) advancedIcon.style.transform = 'rotate(0deg)';
            }
        });
    }

    // -------------------------------------------------------------------------
    // Prompt Presets Chips
    // -------------------------------------------------------------------------
    const promptChips = document.querySelectorAll('.prompt-chip');
    promptChips.forEach(chip => {
        chip.addEventListener('click', () => {
            const promptVal = chip.getAttribute('data-prompt');
            promptInput.value = promptVal;
            promptChips.forEach(c => c.classList.remove('active'));
            chip.classList.add('active');
        });
    });

    promptInput.addEventListener('input', () => {
        const val = promptInput.value.trim();
        promptChips.forEach(chip => {
            if (chip.getAttribute('data-prompt') === val) {
                chip.classList.add('active');
            } else {
                chip.classList.remove('active');
            }
        });
    });

    // -------------------------------------------------------------------------
    // Tabs Toggler
    // -------------------------------------------------------------------------
    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const targetTab = btn.getAttribute('data-tab');
            
            tabBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            
            tabContents.forEach(content => {
                if (content.id === `tab-${targetTab}`) {
                    content.classList.add('active');
                } else {
                    content.classList.remove('active');
                }
            });
            
            // Clear selections and hide batch delete bar when switching tabs
            document.querySelectorAll('.layout-block-card.selected').forEach(c => c.classList.remove('selected'));
            if (typeof updateBatchDeleteBar === 'function') {
                updateBatchDeleteBar();
            }
        });
    });

    // -------------------------------------------------------------------------
    // History Sidebar Logic
    // -------------------------------------------------------------------------
    
    btnHistory.addEventListener('click', () => {
        historySidebar.classList.add('active');
        historyOverlay.classList.add('active');
        loadHistoryList();
    });

    const closeHistory = () => {
        historySidebar.classList.remove('active');
        historyOverlay.classList.remove('active');
    };
    
    btnCloseHistory.addEventListener('click', closeHistory);
    historyOverlay.addEventListener('click', closeHistory);

    async function loadHistoryList() {
        try {
            const res = await fetch(`/api/history?client_id=${clientId}`);
            if (!res.ok) throw new Error("Fetch failed");
            const data = await res.json();
            
            historyList.innerHTML = '';
            
            if (data.length === 0) {
                historyList.innerHTML = '<div class="history-empty">暂无历史记录</div>';
                return;
            }

            data.forEach(item => {
                const div = document.createElement('div');
                div.className = 'history-item';
                div.innerHTML = `
                    <div class="history-item-title">${item.filename}</div>
                    <div class="history-item-meta">
                        <span>${item.pages.length} 页</span>
                        <span>${new Date(item.timestamp * 1000).toLocaleString()}</span>
                    </div>
                    <button class="btn-delete-history" title="删除记录">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                    </button>
                `;

                div.addEventListener('click', (e) => {
                    if (e.target.closest('.btn-delete-history')) return; // ignore delete click
                    restoreHistoryItem(item);
                });

                const btnDelete = div.querySelector('.btn-delete-history');
                btnDelete.addEventListener('click', async (e) => {
                    e.stopPropagation();
                    if (confirm(`确定要删除 ${item.filename} 的记录吗？`)) {
                        await fetch(`/api/history/${item.file_id}?client_id=${clientId}`, { method: 'DELETE' });
                        if (currentFile && currentFile.file_id === item.file_id) resetApp();
                        loadHistoryList();
                        showToast("记录已删除", "success");
                    }
                });

                historyList.appendChild(div);
            });
        } catch (e) {
            console.error(e);
            showToast("加载历史记录失败", "error");
        }
    }

    function restoreHistoryItem(item) {
        closeHistory();
        resetApp(false);
        
        currentFile = item;
        pageLayoutCache = item.layout_blocks || {};
        
        dropZone.style.display = 'none';
        viewerContainer.style.display = 'flex';
        
        btnOcr.classList.remove('disabled');
        btnClearFile.classList.remove('disabled');
        btnToggleBoxes.classList.remove('disabled');
        btnCopy.classList.remove('disabled');
        
        // This will inject images and call displayCachedOCRResult
        loadAllPages();
        
        showToast(`已恢复记录: ${item.filename}`, 'success');
    }

    // -------------------------------------------------------------------------
    // File Upload & Management
    // -------------------------------------------------------------------------
    
    btnBrowse.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) {
            handleFileUpload(e.target.files[0]);
        }
    });

    ['dragenter', 'dragover'].forEach(eventName => {
        dropZone.addEventListener(eventName, (e) => {
            e.preventDefault();
            dropZone.classList.add('dragover');
        }, false);
    });

    ['dragleave', 'drop'].forEach(eventName => {
        dropZone.addEventListener(eventName, (e) => {
            e.preventDefault();
            dropZone.classList.remove('dragover');
        }, false);
    });

    dropZone.addEventListener('drop', (e) => {
        const dt = e.dataTransfer;
        const files = dt.files;
        if (files.length > 0) {
            handleFileUpload(files[0]);
        }
    });

    btnClearFile.addEventListener('click', () => {
        if (isOcrRunning) return;
        resetApp();
    });

    async function handleFileUpload(file) {
        showToast('正在上传并预处理文档...', 'success');
        resetApp(false); 

        const formData = new FormData();
        formData.append('file', file);
        formData.append('client_id', clientId);

        try {
            const response = await fetch('/api/upload', {
                method: 'POST',
                body: formData
            });

            if (!response.ok) {
                const err = await response.json();
                throw new Error(err.detail || '上传文件失败');
            }

            const data = await response.json();
            currentFile = data;
            pageLayoutCache = {};

            dropZone.style.display = 'none';
            viewerContainer.style.display = 'flex';
            
            loadAllPages();

            btnOcr.classList.remove('disabled');
            btnClearFile.classList.remove('disabled');
            btnToggleBoxes.classList.remove('disabled');

            showToast(`成功导入文档: ${file.name}`, 'success');

        } catch (e) {
            showToast(e.message, 'error');
            resetApp();
        }
    }

    function loadAllPages() {
        if (!currentFile || !currentFile.pages || currentFile.pages.length === 0) return;
        
        viewerContainer.innerHTML = ''; // Clear previous

        let loadedCount = 0;
        currentFile.pages.forEach((page, idx) => {
            const wrapper = document.createElement('div');
            wrapper.className = 'canvas-wrapper';
            wrapper.dataset.pageNum = page.page_num;

            const img = document.createElement('img');
            img.className = 'preview-image';
            img.src = page.url;
            img.alt = `第 ${page.page_num} 页`;

            const canvas = document.createElement('canvas');
            canvas.className = 'overlay-canvas';
            
            canvas.addEventListener('mousemove', (e) => {
                if (!showBoxesOverlay) return;
                const blocks = pageLayoutCache[page.page_num];
                if (!blocks || blocks.length === 0) return;

                const rect = canvas.getBoundingClientRect();
                const x = e.clientX - rect.left;
                const y = e.clientY - rect.top;

                const normX = (x / rect.width) * 1000;
                const normY = (y / rect.height) * 1000;

                let foundIdx = -1;
                for (let i = blocks.length - 1; i >= 0; i--) {
                    const b = blocks[i];
                    if (normX >= b.xmin && normX <= b.xmax && normY >= b.ymin && normY <= b.ymax) {
                        foundIdx = i;
                        break;
                    }
                }

                if (foundIdx !== -1) {
                    if (activeHoveredBlock.pageNum !== page.page_num || activeHoveredBlock.index !== foundIdx) {
                        activeHoveredBlock = { pageNum: page.page_num, index: foundIdx };
                        drawLayoutBoxes();
                        syncCardHover(page.page_num, foundIdx, false);
                    }
                } else {
                    if (activeHoveredBlock.pageNum !== -1) {
                        activeHoveredBlock = { pageNum: -1, index: -1 };
                        drawLayoutBoxes();
                        syncCardHover(-1, -1, false);
                    }
                }
            });

            canvas.addEventListener('mouseleave', () => {
                if (activeHoveredBlock.pageNum !== -1) {
                    activeHoveredBlock = { pageNum: -1, index: -1 };
                    drawLayoutBoxes();
                    syncCardHover(-1, -1, false);
                }
            });
            
            canvas.addEventListener('click', () => {
                if (activeHoveredBlock.pageNum !== -1 && activeHoveredBlock.index !== -1) {
                    syncCardHover(activeHoveredBlock.pageNum, activeHoveredBlock.index, true);
                }
            });

            wrapper.appendChild(img);
            wrapper.appendChild(canvas);
            viewerContainer.appendChild(wrapper);

            img.onload = () => {
                resizeCanvasForPage(wrapper);
                loadedCount++;
                if (loadedCount === currentFile.pages.length) {
                    drawLayoutBoxes();
                }
            };
        });

        displayCachedOCRResult();
    }

    function resizeCanvasForPage(wrapper) {
        const img = wrapper.querySelector('.preview-image');
        const canvas = wrapper.querySelector('.overlay-canvas');
        if (img && canvas) {
            canvas.width = img.clientWidth;
            canvas.height = img.clientHeight;
        }
    }

    function resizeAllCanvases() {
        document.querySelectorAll('.canvas-wrapper').forEach(wrapper => {
            resizeCanvasForPage(wrapper);
        });
    }

    window.addEventListener('resize', () => {
        resizeAllCanvases();
        drawLayoutBoxes();
    });

    btnToggleBoxes.addEventListener('click', () => {
        let hasData = false;
        if (pageLayoutCache) {
            for (const key in pageLayoutCache) {
                if (pageLayoutCache[key] && pageLayoutCache[key].length > 0) {
                    hasData = true;
                    break;
                }
            }
        }
        
        if (!hasData) {
            showToast("暂无版面数据，请先点击“开始识别”", "error");
            return;
        }

        showBoxesOverlay = !showBoxesOverlay;
        btnToggleBoxes.classList.toggle('btn-primary', showBoxesOverlay);
        btnToggleBoxes.classList.toggle('btn-secondary', !showBoxesOverlay);
        drawLayoutBoxes();
    });

    // -------------------------------------------------------------------------
    // OCR Processing Logic & Stream SSE Reader
    // -------------------------------------------------------------------------
    let ocrAbortController = null;
    
    btnOcr.addEventListener('click', () => {
        if (!currentFile) return;
        if (isOcrRunning) {
            if (ocrAbortController) {
                ocrAbortController.abort();
            }
            return;
        }
        runOCRForAllPages();
    });

    async function runOCRForAllPages() {
        isOcrRunning = true;
        btnOcr.textContent = '停止识别';
        btnOcr.classList.add('btn-danger');
        btnBrowse.classList.add('disabled');
        btnClearFile.classList.add('disabled');
        btnCopy.classList.add('disabled');
        
        pageLayoutCache = {}; // clear cache for a new run
        drawLayoutBoxes();

        outputClean.innerHTML = '';
        outputLayout.innerHTML = '';
        outputRaw.textContent = '';

        ocrStats.style.display = 'flex';
        statTokens.textContent = '0';
        statLatency.textContent = '0.0s';
        ocrStatusText.textContent = '正在发起模型服务...';
        if (ocrLoader) ocrLoader.style.display = 'inline-block';

        const startTime = Date.now();
        let timerInterval = setInterval(() => {
            const seconds = ((Date.now() - startTime) / 1000).toFixed(1);
            statLatency.textContent = `${seconds}s`;
        }, 100);

        try {
            for (let i = 0; i < currentFile.pages.length; i++) {
                if (!isOcrRunning) break; // If cancelled
                const page = currentFile.pages[i];
                
                // Add page divider in UI
                const pageTitle = `--- 第 ${page.page_num} 页 ---`;
                
                outputRaw.appendChild(document.createTextNode(`${pageTitle}\n`));
                const rawPageContainer = document.createElement('span');
                outputRaw.appendChild(rawPageContainer);
                outputRaw.appendChild(document.createTextNode('\n'));

                outputClean.insertAdjacentHTML('beforeend', `<div class="page-divider" style="margin: 20px 0; border-bottom: 1px solid var(--border-color); color: var(--text-secondary); font-size: 12px;">${pageTitle}</div>`);
                const pageContainer = document.createElement('div');
                pageContainer.id = `page-container-${page.page_num}`;
                outputClean.appendChild(pageContainer);
                
                await processOCRForPage(page, i, pageContainer, rawPageContainer);
            }

            ocrStatusText.textContent = '解析完成';
            showToast('文档 OCR 识别完成', 'success');

            // Save history OCR result
            saveCurrentHistory();

        } catch (e) {
            console.error('OCR Error:', e);
            showToast(e.message, 'error');
            ocrStatusText.textContent = '处理出错';
        } finally {
            clearInterval(timerInterval);
            isOcrRunning = false;
            if (ocrLoader) ocrLoader.style.display = 'none';
            btnOcr.textContent = '开始识别';
            btnOcr.classList.remove('btn-danger');
            btnOcr.classList.remove('disabled');
            btnBrowse.classList.remove('disabled');
            btnClearFile.classList.remove('disabled');
            btnCopy.classList.remove('disabled');
            
            drawLayoutBoxes();
            generateLayoutBlocksUI();
        }
    }

    async function processOCRForPage(page, idx, pageContainer, rawPageContainer) {
        const mode = modeGundam.checked ? 'gundam' : 'base';
        const formData = new FormData();
        formData.append('filepath', page.filepath);
        formData.append('prompt', promptInput.value || 'document parsing.');
        formData.append('mode', mode);
        formData.append('enable_ngram', enableNgram.checked);
        formData.append('ngram_size', ngramSlider.value);
        formData.append('window_size', windowSlider.value);
        formData.append('temperature', tempSlider.value);
        formData.append('max_tokens', maxTokensSlider.value);
        if (repPenaltySlider) formData.append('repetition_penalty', repPenaltySlider.value);
        if (freqPenaltySlider) formData.append('frequency_penalty', freqPenaltySlider.value);
        if (presPenaltySlider) formData.append('presence_penalty', presPenaltySlider.value);
        if (toppSlider) formData.append('top_p', toppSlider.value);
        if (topkSlider) formData.append('top_k', topkSlider.value);
        if (minpSlider) formData.append('min_p', minpSlider.value);
        if (minTokensSlider) formData.append('min_tokens', minTokensSlider.value);
        if (samplingSeedInput && samplingSeedInput.value.trim() !== '') {
            formData.append('seed', samplingSeedInput.value.trim());
        }
        if (ignoreEosCheckbox) {
            formData.append('ignore_eos', ignoreEosCheckbox.checked);
        }

        ocrStatusText.textContent = `模型正在解析中 (第 ${page.page_num} 页)...`;
        
        pageLayoutCache[page.page_num] = [];

        ocrAbortController = new AbortController();

        try {
            const response = await fetch('/api/ocr/stream', {
                method: 'POST',
                body: formData,
                signal: ocrAbortController.signal
            });

            if (!response.ok) {
                const errText = await response.text();
                throw new Error(errText || `第 ${page.page_num} 页 OCR 触发失败`);
            }

        const reader = response.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let buffer = '';
        let currentRawText = "";
        let startTokens = parseInt(statTokens.textContent) || 0;

        while (true) {
            const { value, done } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n\n');
            buffer = lines.pop();

            for (const line of lines) {
                if (line.trim() === '') continue;
                if (line.startsWith('data: ')) {
                    const dataStr = line.slice(6);
                    if (dataStr.trim() === '[DONE]') break;

                    try {
                        const data = JSON.parse(dataStr);
                        if (data.error) throw new Error(data.error);
                        if (data.warning) showToast(data.warning, 'error');

                        if (data.text) {
                            currentRawText = data.text;
                            rawPageContainer.textContent = currentRawText;
                            parseAndRenderOCRResult(currentRawText, pageContainer, page.page_num);
                            
                            outputRaw.scrollTop = outputRaw.scrollHeight;
                            outputClean.scrollTop = outputClean.scrollHeight;
                        }

                        if (data.meta_info && data.meta_info.completion_tokens) {
                            statTokens.textContent = startTokens + parseInt(data.meta_info.completion_tokens);
                        }
                    } catch (err) {
                        console.error('Error parsing SSE data chunk', err);
                    }
                }
            }
        }
        
        // Ensure final parse is applied for this page
        parseAndRenderOCRResult(currentRawText, pageContainer, page.page_num);
        if (window.MathJax) {
            MathJax.typesetPromise([pageContainer, outputLayout]).catch(err => console.error(err));
        }
        } catch (e) {
            if (e.name === 'AbortError') {
                throw new Error('用户已手动停止识别');
            }
            throw e;
        }
    }

    // -------------------------------------------------------------------------
    // OCR Results Parser & Bounding Box Layout Renderer
    // -------------------------------------------------------------------------
    
    function parseAndRenderOCRResult(rawText, pageContainer, pageNum) {
        const blocks = [];
        const blockRegex = /(?:^|\n)(\w+)\s*\[(\d+),\s*(\d+),\s*(\d+),\s*(\d+)\]([\s\S]*?)(?=\n\w+\s*\[|$)/g;
        let match;
        let htmlContent = '';

        while ((match = blockRegex.exec(rawText)) !== null) {
            const type = match[1].toLowerCase();
            const xmin = parseInt(match[2]);
            const ymin = parseInt(match[3]);
            const xmax = parseInt(match[4]);
            const ymax = parseInt(match[5]);
            const text = match[6].trim();

            blocks.push({ type, ymin, xmin, ymax, xmax, text, original_text: text });

            let isImageBlock = (type === 'image' || type === 'figure' || type === 'chart' || type === 'plot');

            if (text || isImageBlock) {
                let innerHTML = '';
                if (type === 'title') innerHTML = `<h1>${text}</h1>`;
                else if (type === 'header') innerHTML = `<h2>${text}</h2>`;
                else if (type === 'table') innerHTML = `<div class="table-block"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align: middle; margin-right: 4px;"><path d="M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18"/></svg><strong>表格结构:</strong><br>${text}</div>`;
                else if (isImageBlock) {
                    if (text) innerHTML += `<div class="figure-block"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align: middle; margin-right: 4px;"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg><strong>插图/图表:</strong><br>${text}</div>`;
                    innerHTML += generateCroppedImageHtml(pageNum, xmin, ymin, xmax, ymax);
                }
                else innerHTML = `<p>${text}</p>`;
                
                htmlContent += `<div id="clean-block-${pageNum}-${blocks.length-1}" class="syncable-block">${innerHTML}</div>`;
            }
        }

        pageLayoutCache[pageNum] = blocks;
        drawLayoutBoxes();
        
        if (htmlContent) {
            pageContainer.innerHTML = htmlContent;
        } else {
            pageContainer.innerHTML = '';
            pageContainer.appendChild(document.createTextNode(rawText));
        }

        if (showBoxesOverlay && isOcrRunning && blocks.length > 0) {
            const lastBlock = blocks[blocks.length - 1];
            const wrapper = document.querySelector(`.canvas-wrapper[data-page-num="${pageNum}"]`);
            if (wrapper) {
                const wrapperRect = wrapper.getBoundingClientRect();
                const panelRect = leftPanel.getBoundingClientRect();
                const relativeTop = wrapperRect.top - panelRect.top + leftPanel.scrollTop;
                const blockY = (lastBlock.ymin / 1000) * wrapper.clientHeight;
                
                isSyncingLeft = true; 
                leftPanel.scrollTop = relativeTop + blockY - (leftPanel.clientHeight / 2);
                setTimeout(() => { isSyncingLeft = false; }, 50);
            }
        }
    }

    function drawLayoutBoxes() {
        const wrappers = document.querySelectorAll('.canvas-wrapper');
        
        wrappers.forEach(wrapper => {
            const canvas = wrapper.querySelector('.overlay-canvas');
            const pageNum = parseInt(wrapper.dataset.pageNum);
            if (!canvas) return;
            
            const ctx = canvas.getContext('2d');
            ctx.clearRect(0, 0, canvas.width, canvas.height);

            if (!showBoxesOverlay) return;

            const blocks = pageLayoutCache[pageNum];
            if (!blocks || blocks.length === 0) return;

            const canvasWidth = canvas.width;
            const canvasHeight = canvas.height;

            const typeStyles = {
                'title': { color: '#a855f7', label: '标题' },    
                'text': { color: '#3b82f6', label: '正文' },     
                'header': { color: '#10b981', label: '页眉' },   
                'table': { color: '#f59e0b', label: '表格' },    
                'figure': { color: '#ef4444', label: '图表' }    
            };
            const defaultStyle = { color: '#64748b', label: '框选' };
            const showOriginal = showOriginalCheckbox.checked;

            blocks.forEach((block, idx) => {
                if (block.deleted && !showOriginal) return;
                const style = typeStyles[block.type] || defaultStyle;
                
                const x = (block.xmin / 1000) * canvasWidth;
                const y = (block.ymin / 1000) * canvasHeight;
                const w = ((block.xmax - block.xmin) / 1000) * canvasWidth;
                const h = ((block.ymax - block.ymin) / 1000) * canvasHeight;

                const isHovered = (activeHoveredBlock.pageNum === pageNum && activeHoveredBlock.index === idx);

                ctx.fillStyle = isHovered ? 'rgba(168, 85, 247, 0.15)' : 'rgba(59, 130, 246, 0.03)';
                ctx.fillRect(x, y, w, h);

                ctx.strokeStyle = isHovered ? '#a855f7' : style.color;
                ctx.lineWidth = isHovered ? 3 : 1.5;
                ctx.setLineDash(isHovered ? [] : [4, 2]); 
                ctx.strokeRect(x, y, w, h);
                ctx.setLineDash([]); 

                // 当鼠标悬停在当前框上时，自动隐藏该框的标注标签，确保文字 100% 无遮挡
                if (w > 25 && h > 12 && !isHovered) {
                    const labelWidth = Math.min(w, 44);
                    const labelHeight = 16;
                    
                    // 智能位置避让：上方有空间时放于框外上方；接近顶端时放于框内，并采用半透明背景绝不遮挡文字内容
                    let labelY = y - labelHeight - 2;
                    let isInside = false;
                    if (labelY < 0) {
                        labelY = y + 2;
                        isInside = true;
                    }

                    ctx.save();
                    // 设置背景半透明度（框内 0.55，框外 0.75），确保底层文字透过标签清晰可见
                    ctx.globalAlpha = isInside ? 0.55 : (isHovered ? 0.80 : 0.70);
                    ctx.fillStyle = isHovered ? '#a855f7' : style.color;
                    ctx.fillRect(x, labelY, labelWidth, labelHeight);

                    // 绘制白色对比度标签文本
                    ctx.globalAlpha = 1.0;
                    ctx.fillStyle = '#ffffff';
                    ctx.font = 'bold 10px Inter, system-ui, sans-serif';
                    ctx.fillText(style.label, x + 4, labelY + 12);
                    ctx.restore();
                }
            });
        });
    }

    function generateLayoutBlocksUI() {
        outputLayout.innerHTML = '';
        if (!currentFile || !currentFile.pages) return;

        currentFile.pages.forEach(page => {
            const pageNum = page.page_num;
            const blocks = pageLayoutCache[pageNum] || [];
            if (blocks.length > 0) {
                const divider = document.createElement('div');
                divider.className = 'page-divider';
                divider.style.cssText = 'margin: 20px 0 10px 0; border-bottom: 1px solid var(--border-color); color: var(--text-secondary); font-size: 12px;';
                divider.textContent = `--- 第 ${pageNum} 页 ---`;
                outputLayout.appendChild(divider);

                const showOriginal = showOriginalCheckbox.checked;
                blocks.forEach((block, idx) => {
                    if (block.deleted && !showOriginal) return;
                    const card = document.createElement('div');
                    
                    const displayText = showOriginal ? (block.original_text !== undefined ? block.original_text : block.text) : block.text;
                    card.className = 'layout-block-card';
                    card.innerHTML = `
                        <div class="layout-block-card-header">
                            <span class="layout-block-type ${block.type}">${block.type}</span>
                            <span class="layout-block-coords">[${block.ymin}, ${block.xmin}, ${block.ymax}, ${block.xmax}]</span>
                        </div>
                        ${displayText ? `<div class="layout-block-text">${displayText}</div>` : ''}
                        ${ (block.type === 'image' || block.type === 'figure') ? generateCroppedImageHtml(pageNum, block.xmin, block.ymin, block.xmax, block.ymax) : '' }
                        ${(!displayText && block.type !== 'image' && block.type !== 'figure') ? `<div class="layout-block-text" style="color:var(--text-secondary);">(无文本内容)</div>` : ''}
                    `;

                    card.id = `layout-card-${pageNum}-${idx}`;
                    card.addEventListener('mouseenter', () => {
                        activeHoveredBlock = { pageNum, index: idx };
                        card.classList.add('highlighted');
                        drawLayoutBoxes();
                    });

                    card.addEventListener('mouseleave', () => {
                        activeHoveredBlock = { pageNum: -1, index: -1 };
                        card.classList.remove('highlighted');
                        drawLayoutBoxes();
                    });
                    
                    card.addEventListener('click', (e) => {
                        if (showOriginalCheckbox.checked) {
                            showToast('原始结果模式下不可操作，请取消勾选', 'error');
                            return;
                        }
                        
                        const allCards = Array.from(document.querySelectorAll('.layout-block-card'));
                        const currentIndex = allCards.indexOf(card);
                        
                        if (e.shiftKey && lastSelectedCardIndex !== -1) {
                            // Shift select
                            const start = Math.min(currentIndex, lastSelectedCardIndex);
                            const end = Math.max(currentIndex, lastSelectedCardIndex);
                            for (let i = start; i <= end; i++) {
                                allCards[i].classList.add('selected');
                            }
                        } else if (e.ctrlKey || e.metaKey) {
                            // Ctrl select: toggle
                            card.classList.toggle('selected');
                            lastSelectedCardIndex = currentIndex;
                        } else {
                            // Normal click: clear others, select this
                            allCards.forEach(c => c.classList.remove('selected'));
                            card.classList.add('selected');
                            lastSelectedCardIndex = currentIndex;
                        }
                        
                        updateBatchDeleteBar();
                        
                        const wrapper = document.querySelector(`.canvas-wrapper[data-page-num="${pageNum}"]`);
                        if (wrapper) {
                            const wrapperRect = wrapper.getBoundingClientRect();
                            const panelRect = leftPanel.getBoundingClientRect();
                            const relativeTop = wrapperRect.top - panelRect.top + leftPanel.scrollTop;
                            const blockY = (block.ymin / 1000) * wrapper.clientHeight;
                            
                            isSyncingLeft = true;
                            leftPanel.scrollTo({ top: relativeTop + blockY - (leftPanel.clientHeight / 2), behavior: 'smooth' });
                            setTimeout(() => { isSyncingLeft = false; }, 300);
                        }
                    });

                    outputLayout.appendChild(card);
                });
            }
        });
    }

    function displayCachedOCRResult() {
        let htmlContent = '';
        let pseudoRaw = '';
        let hasCache = false;
        const showOriginal = showOriginalCheckbox.checked;

        if (currentFile && currentFile.pages.length > 0) {
            for (let i = 1; i <= currentFile.pages.length; i++) {
                const blocks = pageLayoutCache[i];
                if (blocks && blocks.length > 0) {
                    hasCache = true;
                    pseudoRaw += `--- 第 ${i} 页 ---\n`;
                    htmlContent += `<div class="page-divider" style="margin: 20px 0; border-bottom: 1px solid var(--border-color); color: var(--text-secondary); font-size: 12px;">--- 第 ${i} 页 ---</div>`;
                    blocks.forEach((b, idx) => {
                        const displayText = showOriginal ? (b.original_text !== undefined ? b.original_text : b.text) : b.text;
                        pseudoRaw += `${b.type} [${b.ymin}, ${b.xmin}, ${b.ymax}, ${b.xmax}]${displayText}\n`;
                        
                        let isImageBlock = (b.type === 'image' || b.type === 'figure' || b.type === 'chart' || b.type === 'plot');
                        if (b.deleted && !showOriginal) return;
                        if (displayText || isImageBlock) {
                            let innerHTML = '';
                            if (b.type === 'title') innerHTML = `<h1>${displayText}</h1>`;
                            else if (b.type === 'header') innerHTML = `<h2>${displayText}</h2>`;
                            else if (b.type === 'table') innerHTML = `<div class="table-block"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align: middle; margin-right: 4px;"><path d="M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18"/></svg><strong>表格结构:</strong><br>${displayText}</div>`;
                            else if (isImageBlock) {
                                if (displayText) innerHTML += `<div class="figure-block"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align: middle; margin-right: 4px;"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg><strong>插图/图表:</strong><br>${displayText}</div>`;
                                innerHTML += generateCroppedImageHtml(i, b.xmin, b.ymin, b.xmax, b.ymax);
                            }
                            else innerHTML = `<p>${displayText}</p>`;
                            
                            htmlContent += `<div id="clean-block-${i}-${idx}" class="syncable-block">${innerHTML}</div>`;
                        }
                    });
                    pseudoRaw += '\n';
                }
            }
        }

        if (hasCache) {
            outputClean.innerHTML = htmlContent;
            outputRaw.textContent = pseudoRaw;
            generateLayoutBlocksUI();
            ocrStats.style.display = 'flex';
            ocrStatusText.textContent = '读取缓存记录';
            if (ocrLoader) ocrLoader.style.display = 'none';
            btnCopy.classList.remove('disabled');
            if (window.MathJax) {
                MathJax.typesetPromise([outputClean, outputLayout]).catch(err => console.error(err));
            }
        } else {
            outputClean.innerHTML = '';
            outputLayout.innerHTML = '';
            outputRaw.textContent = '';
            ocrStats.style.display = 'none';
        }
    }

    // -------------------------------------------------------------------------
    // Utilities & Global Actions
    // -------------------------------------------------------------------------
    
    // Double-click to edit Markdown Preview
    outputClean.addEventListener('dblclick', (e) => {
        if (showOriginalCheckbox.checked) {
            showToast('原始结果模式下不可编辑，请取消勾选后操作', 'error');
            return;
        }
        const block = e.target.closest('.syncable-block');
        if (!block) return;
        
        const parts = block.id.split('-');
        if (parts.length < 4) return;
        const pageNum = parseInt(parts[2]);
        const idx = parseInt(parts[3]);
        
        const blockData = pageLayoutCache[pageNum][idx];
        if (!blockData || blockData.isEditing) return;
        
        blockData.isEditing = true;
        
        const editContainer = document.createElement('div');
        editContainer.style.position = 'relative';

        const textarea = document.createElement('textarea');
        textarea.className = 'edit-textarea';
        textarea.value = blockData.text;
        textarea.style.width = '100%';
        textarea.style.minHeight = '100px';
        textarea.style.fontFamily = 'var(--font-mono)';
        textarea.style.padding = '8px 40px 8px 8px';
        textarea.style.borderRadius = '4px';
        textarea.style.border = '1px solid var(--color-accent)';
        textarea.style.backgroundColor = 'var(--bg-input)';
        textarea.style.color = 'var(--text-primary)';
        textarea.style.resize = 'vertical';
        textarea.style.outline = 'none';
        
        const delBtn = document.createElement('button');
        delBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>';
        delBtn.className = 'edit-delete-btn';
        delBtn.title = '删除此块';
        
        delBtn.addEventListener('mousedown', (ev) => {
            ev.preventDefault();
            if (confirm('确定要删除这部分内容吗？')) {
                blockData.deleted = true;
                blockData.isEditing = false;
                block.style.display = 'none';
                block.classList.remove('selected');
                drawLayoutBoxes();
                generateLayoutBlocksUI();
                saveCurrentHistory();
                updateBatchDeleteBar();
            }
        });
        
        editContainer.appendChild(textarea);
        editContainer.appendChild(delBtn);
        
        block.innerHTML = '';
        block.appendChild(editContainer);
        textarea.focus();
        
        textarea.addEventListener('blur', () => {
            if (blockData.deleted) return;
            blockData.text = textarea.value;
            blockData.isEditing = false;
            
            let innerHTML = '';
            const type = blockData.type;
            const text = blockData.text;
            const isImageBlock = (type === 'image' || type === 'figure' || type === 'chart' || type === 'plot');
            
            if (text || isImageBlock) {
                if (type === 'title') innerHTML = `<h1>${text}</h1>`;
                else if (type === 'header') innerHTML = `<h2>${text}</h2>`;
                else if (type === 'table') innerHTML = `<div class="table-block"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align: middle; margin-right: 4px;"><path d="M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18"/></svg><strong>表格结构:</strong><br>${text}</div>`;
                else if (isImageBlock) {
                    if (text) innerHTML += `<div class="figure-block"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align: middle; margin-right: 4px;"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg><strong>插图/图表:</strong><br>${text}</div>`;
                    innerHTML += generateCroppedImageHtml(pageNum, blockData.xmin, blockData.ymin, blockData.xmax, blockData.ymax);
                }
                else innerHTML = `<p>${text}</p>`;
            }
            
            block.innerHTML = innerHTML;
            if (window.MathJax) {
                MathJax.typesetPromise([block]).catch(err => console.error(err));
            }
            saveCurrentHistory();
        });
    });

    function updateBatchDeleteBar() {
        const activeTab = document.querySelector('.tab-btn.active').getAttribute('data-tab');
        const selected = document.querySelectorAll('.layout-block-card.selected');
        
        if (selected.length > 0 && activeTab === 'layout-analysis') {
            batchDeleteBar.style.display = 'flex';
            batchDeleteText.textContent = `已选择 ${selected.length} 项`;
        } else {
            batchDeleteBar.style.display = 'none';
        }
    }

    btnBatchCancel.addEventListener('click', () => {
        document.querySelectorAll('.layout-block-card.selected').forEach(b => b.classList.remove('selected'));
        updateBatchDeleteBar();
    });

    let currentSimilarBlocks = [];
    
    btnBatchDelete.addEventListener('click', () => {
        const selected = document.querySelectorAll('.layout-block-card.selected');
        if (selected.length === 0) return;
        
        const selectedTexts = new Set();
        selected.forEach(card => {
            const parts = card.id.split('-');
            if (parts.length >= 4) {
                const block = pageLayoutCache[parts[2]][parts[3]];
                if (block && block.text && block.text.trim().length > 0) {
                    selectedTexts.add(block.text);
                }
            }
        });
        
        currentSimilarBlocks = [];
        if (selectedTexts.size > 0) {
            for (const p in pageLayoutCache) {
                pageLayoutCache[p].forEach((b, idx) => {
                    if (!b.deleted && b.text && selectedTexts.has(b.text)) {
                        currentSimilarBlocks.push({ pageNum: parseInt(p), idx: idx, block: b });
                    }
                });
            }
        }
        
        smartDeleteMsg.textContent = `确定要删除选中的 ${selected.length} 项内容吗？`;
        
        // Show similar option if we found unselected similar items
        if (currentSimilarBlocks.length > selected.length) {
            smartDeleteSimilarBox.style.display = 'block';
            smartDeleteSimilarMsg.textContent = `我们在全文档中发现了共 ${currentSimilarBlocks.length} 个具有完全相同文本的元素（可能是重复出现的页眉/页脚/水印）。您希望一并删除它们吗？`;
            btnSmartDeleteAll.style.display = 'block';
            btnSmartDeleteAll.textContent = `删除所有同类项 (共 ${currentSimilarBlocks.length} 项)`;
        } else {
            smartDeleteSimilarBox.style.display = 'none';
            btnSmartDeleteAll.style.display = 'none';
        }
        
        smartDeleteOverlay.style.display = 'block';
        smartDeleteModal.style.display = 'block';
    });

    btnSmartDeleteCancel.addEventListener('click', () => {
        smartDeleteOverlay.style.display = 'none';
        smartDeleteModal.style.display = 'none';
    });

    btnSmartDeleteSelected.addEventListener('click', () => {
        const selected = document.querySelectorAll('.layout-block-card.selected');
        let changed = false;
        selected.forEach(card => {
            const parts = card.id.split('-');
            if (parts.length >= 4) {
                const pageNum = parseInt(parts[2]);
                const idx = parseInt(parts[3]);
                if (pageLayoutCache[pageNum] && pageLayoutCache[pageNum][idx]) {
                    pageLayoutCache[pageNum][idx].deleted = true;
                    card.style.display = 'none';
                    card.classList.remove('selected');
                    changed = true;
                }
            }
        });
        finishSmartDelete(changed);
    });

    btnSmartDeleteAll.addEventListener('click', () => {
        let changed = false;
        // Delete all similar blocks
        currentSimilarBlocks.forEach(item => {
            if (!item.block.deleted) {
                item.block.deleted = true;
                changed = true;
                const card = document.getElementById(`layout-card-${item.pageNum}-${item.idx}`);
                if (card) {
                    card.style.display = 'none';
                    card.classList.remove('selected');
                }
            }
        });
        
        // Also ensure any non-text selected items (like images) are deleted
        document.querySelectorAll('.layout-block-card.selected').forEach(card => {
            const parts = card.id.split('-');
            if (parts.length >= 4) {
                const pageNum = parseInt(parts[2]);
                const idx = parseInt(parts[3]);
                if (pageLayoutCache[pageNum] && pageLayoutCache[pageNum][idx] && !pageLayoutCache[pageNum][idx].deleted) {
                    pageLayoutCache[pageNum][idx].deleted = true;
                    card.style.display = 'none';
                    card.classList.remove('selected');
                    changed = true;
                }
            }
        });
        
        finishSmartDelete(changed);
    });

    function finishSmartDelete(changed) {
        smartDeleteOverlay.style.display = 'none';
        smartDeleteModal.style.display = 'none';
        updateBatchDeleteBar();
        if (changed) {
            displayCachedOCRResult();
            saveCurrentHistory();
            showToast('已成功批量删除');
        }
    }

    // Keyboard shortcuts for deletion
    document.addEventListener('keydown', (e) => {
        const isModalOpen = smartDeleteModal.style.display === 'block';

        if (isModalOpen) {
            if (e.key === 'Enter') {
                e.preventDefault();
                btnSmartDeleteSelected.click();
            } else if (e.key === 'Escape') {
                e.preventDefault();
                btnSmartDeleteCancel.click();
            }
            return;
        }

        const activeTab = document.querySelector('.tab-btn.active');
        if (activeTab && activeTab.getAttribute('data-tab') === 'layout-analysis') {
            if (e.key === 'Delete' || e.key === 'Backspace') {
                const activeTag = document.activeElement.tagName.toLowerCase();
                if (activeTag === 'input' || activeTag === 'textarea') return;

                const selected = document.querySelectorAll('.layout-block-card.selected');
                if (selected.length > 0) {
                    e.preventDefault();
                    btnBatchDelete.click();
                }
            }
        }
    });

    showOriginalCheckbox.addEventListener('change', () => {
        if (isOcrRunning) {
            showToast('识别过程中无法切换版本', 'error');
            showOriginalCheckbox.checked = !showOriginalCheckbox.checked;
            return;
        }
        displayCachedOCRResult();
    });

    btnCopy.addEventListener('click', () => {
        if (btnCopy.classList.contains('disabled')) return;

        const activeTab = document.querySelector('.tab-btn.active').getAttribute('data-tab');
        let textToCopy = '';

        if (activeTab === 'clean-text') {
            const showOriginal = showOriginalCheckbox.checked;
            if (currentFile && currentFile.pages.length > 0 && Object.keys(pageLayoutCache).length > 0) {
                for (let i = 1; i <= currentFile.pages.length; i++) {
                    const blocks = pageLayoutCache[i];
                    if (blocks && blocks.length > 0) {
                        textToCopy += `--- 第 ${i} 页 ---\n\n`;
                        blocks.forEach(b => {
                            if (b.deleted && !showOriginal) return;
                            const displayText = showOriginal ? (b.original_text !== undefined ? b.original_text : b.text) : b.text;
                            if (!displayText && b.type !== 'image' && b.type !== 'figure') return;
                            if (b.type === 'title') textToCopy += `# ${displayText}\n\n`;
                            else if (b.type === 'header') textToCopy += `## ${displayText}\n\n`;
                            else if (b.type === 'table') textToCopy += `\n${displayText}\n\n`;
                            else if (b.type === 'figure') textToCopy += `> [插图/图表]: ${displayText}\n\n`;
                            else textToCopy += `${displayText}\n\n`;
                        });
                    }
                }
            }
            textToCopy = textToCopy.trim();
            if (!textToCopy) textToCopy = outputClean.innerText;
        } else if (activeTab === 'layout-analysis') {
            textToCopy = JSON.stringify(pageLayoutCache, null, 2);
        } else {
            textToCopy = outputRaw.textContent;
        }

        if (!navigator.clipboard || !window.isSecureContext) {
            // Fallback for insecure contexts (e.g. HTTP over LAN)
            try {
                const textarea = document.createElement('textarea');
                textarea.value = textToCopy;
                textarea.style.position = 'fixed';
                textarea.style.opacity = '0';
                document.body.appendChild(textarea);
                textarea.select();
                document.execCommand('copy');
                document.body.removeChild(textarea);
                showToast('内容已复制到剪贴板！', 'success');
            } catch (err) {
                showToast('复制失败：您的浏览器不支持此操作', 'error');
            }
            return;
        }

        navigator.clipboard.writeText(textToCopy).then(() => {
            showToast('内容已复制到剪贴板！', 'success');
        }).catch(err => {
            showToast('复制失败：' + err, 'error');
        });
    });

    function saveCurrentHistory() {
        if (!currentFile || !currentFile.file_id) return;
        fetch(`/api/history/${currentFile.file_id}/save`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                client_id: clientId,
                ocr_result: 'success',
                layout_blocks: pageLayoutCache
            })
        }).catch(e => console.error("Failed to save history", e));
    }

    function resetApp(clearFileState = true) {
        if (clearFileState) {
            currentFile = null;
            pageLayoutCache = {};
            viewerContainer.innerHTML = '';
            
            dropZone.style.display = 'flex';
            viewerContainer.style.display = 'none';
            fileInput.value = '';

            btnOcr.classList.add('disabled');
            btnClearFile.classList.add('disabled');
            btnToggleBoxes.classList.add('disabled');
        }

        outputClean.innerHTML = '';
        outputLayout.innerHTML = '';
        outputRaw.textContent = '';
        
        ocrStats.style.display = 'none';
        btnCopy.classList.add('disabled');
        activeHoveredBlock = { pageNum: -1, index: -1 };
    }

    function showToast(message, type = 'success') {
        toast.textContent = message;
        toast.className = 'toast show';
        
        if (type === 'success') toast.classList.add('success');
        if (type === 'error') toast.classList.add('error');

        setTimeout(() => {
            toast.classList.remove('show');
        }, 3000);
    }
});
