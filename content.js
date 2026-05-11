const imageCache = new Map();
const state = { 
  hoverImage: null, 
  panelImage: null, 
  panelOpen: false,
  promptMode: "en_only" // 默认选项：输出中文
};

const host = document.createElement("div");
host.id = "pg-lens-extension-host";
host.style.cssText = "position: fixed; top: 0; left: 0; z-index: 2147483647; pointer-events: none;";
document.documentElement.appendChild(host);

const shadow = host.attachShadow({ mode: "open" });

const style = document.createElement("link");
style.rel = "stylesheet";
style.href = chrome.runtime.getURL("content.css");
shadow.appendChild(style);

const hoverTrigger = document.createElement("button");
hoverTrigger.id = "pg-hover-trigger";
hoverTrigger.type = "button";
hoverTrigger.style.pointerEvents = "auto"; 
hoverTrigger.style.position = "fixed"; 
hoverTrigger.innerHTML = `<img src="${chrome.runtime.getURL('icons/icon-128.png')}" style="width: 24px; height: 24px; object-fit: contain; pointer-events: none;" alt="lens">`;

const panel = document.createElement("aside");
panel.id = "pg-panel";
panel.innerHTML = `
  <div class="pg-glass-shell">
    <div class="pg-header">
      <div class="pg-title-group"><strong>词镜</strong></div>
      <div class="pg-header-actions">
        <button class="pg-icon-btn" id="pg-open-options" title="偏好设置">⚙</button>
        <button class="pg-icon-btn close-btn" id="pg-close" title="关闭">✕</button>
      </div>
    </div>
    <div class="pg-hero-preview">
      <div class="pg-image-container"><img id="pg-preview-image" alt="preview" /></div>
      <div class="pg-meta-info"><strong id="pg-image-title" class="truncate">获取中...</strong></div>
    </div>
    <section class="pg-section">
      
      <div class="pg-section-header" style="display: flex; justify-content: space-between; align-items: center;">
        <span class="pg-label">解析策略</span>
        <div class="pg-custom-select-wrapper" id="pg-mode-wrapper">
          <div class="pg-custom-select-trigger" id="pg-mode-trigger">
            <span id="pg-mode-label"> 输出英文</span>
            <span class="pg-arrow">▼</span>
          </div>
          <div class="pg-custom-select-options" id="pg-mode-options">
            <div class="pg-option" data-value="zh_only">
              <img src="${chrome.runtime.getURL('icons/icon-zh.png')}" class="pg-menu-icon">
              输出中文
            </div>
            <div class="pg-option selected" data-value="en_only">
              <img src="${chrome.runtime.getURL('icons/icon-en.png')}" class="pg-menu-icon">
              输出英文
            </div>
            <div class="pg-option" data-value="zh_en">
              <img src="${chrome.runtime.getURL('icons/icon-zhen.png')}" class="pg-menu-icon">
              中英对照
            </div>
            <div class="pg-option" data-value="structure">
              <img src="${chrome.runtime.getURL('icons/icon-detail.png')}" class="pg-menu-icon">
              详细拆解
            </div>
          </div>
        </div>
      </div>

      <div class="pg-textarea-wrapper">
        <textarea id="pg-prompt-input" placeholder="点击分析开始反推..."></textarea>
      </div>
      <div class="pg-status-bar" id="pg-status">等待操作...</div>
      <div class="pg-action-bar">
        <button class="pg-btn pg-btn-secondary" id="pg-copy">复制</button>
        <button class="pg-btn pg-btn-primary" id="pg-analyze">开始分析</button> 
      </div>
    </section>
  </div>
`;
shadow.append(hoverTrigger, panel);

const els = {
  previewImage: shadow.querySelector("#pg-preview-image"),
  imageTitle: shadow.querySelector("#pg-image-title"),
  input: shadow.querySelector("#pg-prompt-input"),
  status: shadow.querySelector("#pg-status"),
  copy: shadow.querySelector("#pg-copy"),
  analyze: shadow.querySelector("#pg-analyze"),
  close: shadow.querySelector("#pg-close"),
  openOptions: shadow.querySelector("#pg-open-options"),
  // 下拉菜单组件
  selectWrapper: shadow.querySelector("#pg-mode-wrapper"),
  selectTrigger: shadow.querySelector("#pg-mode-trigger"),
  selectLabel: shadow.querySelector("#pg-mode-label"),
  options: shadow.querySelectorAll(".pg-option")
};

// ==========================================
// 🌟 自定义下拉菜单交互逻辑 
// ==========================================
els.selectTrigger.addEventListener("click", (e) => {
  e.stopPropagation(); // 防止触发拖拽或外层关闭
  els.selectWrapper.classList.toggle("open");
});

els.options.forEach(option => {
  option.addEventListener("click", (e) => {
    e.stopPropagation();
    // 移除所有选中状态，添加当前选中
    els.options.forEach(opt => opt.classList.remove("selected"));
    option.classList.add("selected");
    // 更新显示文案与全局状态
    els.selectLabel.textContent = option.textContent;
    state.promptMode = option.dataset.value; 
    // 关闭下拉框
    els.selectWrapper.classList.remove("open");
  });
});

// 点击面板任意空白处，自动收起下拉菜单
panel.addEventListener("pointerdown", (e) => {
  if (!els.selectWrapper.contains(e.target)) {
    els.selectWrapper.classList.remove("open");
  }
});

// ==========================================
// 图片嗅探与面板交互逻辑
// ==========================================
const observer = new MutationObserver(() => {});
observer.observe(document.body, { childList: true, subtree: true });

document.addEventListener("pointermove", (e) => {
  const elementsUnderMouse = document.elementsFromPoint(e.clientX, e.clientY);
  let imgData = null;
  for (const el of elementsUnderMouse) {
    imgData = extractImageData(el);
    if (imgData) break;
  }
  if (!imgData) {
    hoverTrigger.style.display = "none";
    state.hoverImage = null;
    return;
  }
  state.hoverImage = imgData;
  const rect = imgData.element.getBoundingClientRect();
  hoverTrigger.style.display = "flex";
  hoverTrigger.style.top = (rect.top + rect.height * 0.05) + "px";
  hoverTrigger.style.left = (rect.left + rect.width * 0.05) + "px";
}, true);

hoverTrigger.addEventListener("click", () => {
  if (state.hoverImage) openPanel(state.hoverImage);
});

els.close.addEventListener("click", () => { state.panelOpen = false; panel.classList.remove("pg-open"); });
els.openOptions.addEventListener("click", () => chrome.runtime.sendMessage({ type: "open-options" }));

els.analyze.addEventListener("click", async () => {
  if (!state.panelImage) return;
  els.status.textContent = "AI 分析中，请稍候...";
  els.status.style.color = "#afafaf";
  
  try {
    const response = await chrome.runtime.sendMessage({
      type: "analyze-image",
      payload: { 
        imageUrl: state.panelImage.src,
        mode: state.promptMode // 发送全局状态中的模式选择
      }
    });
    if (response && response.ok) {
      els.input.value = response.data.prompts.full.zh;
      els.status.textContent = "分析完成！";
      els.status.style.color = "#d4d4d4";
    } else {
      throw new Error((response && response.error) || "请求失败");
    }
  } catch (error) {
    els.status.textContent = "报错: " + error.message;
    els.status.style.color = "#FF453A";
  }
});

els.copy.addEventListener("click", async () => {
  if (!els.input.value) return;
  await navigator.clipboard.writeText(els.input.value);
  els.status.textContent = "已复制内容！";
  els.status.style.color = "#d4d4d4";
});

function openPanel(imgData) {
  state.panelImage = imgData;
  state.panelOpen = true;
  panel.classList.add("pg-open");
  els.previewImage.src = imgData.src;
  els.imageTitle.textContent = imgData.alt || "网页图片提取成功";
  els.input.value = "";
  els.status.textContent = "就绪。";
  els.status.style.color = "#F5F5F7";
}

function extractImageData(element) {
  if (element.tagName === "IMG") {
    let url = element.currentSrc || element.src;
    const srcset = element.getAttribute("srcset");
    if (srcset) {
      const sources = srcset.split(",").map(s => s.trim().split(/\s+/));
      if (sources.length > 0) url = sources[sources.length - 1][0]; 
    }
    const rect = element.getBoundingClientRect();
    if (url && rect.width >= 96 && rect.height >= 96) return { src: url, alt: element.alt, element: element };
  }
  const bgNode = element.closest("[style*='background-image'], .pinWrapper");
  if (bgNode) {
    const bgImage = window.getComputedStyle(bgNode).backgroundImage;
    if (bgImage && bgImage.startsWith("url(")) {
      const url = bgImage.slice(4, -1).replace(/["']/g, "");
      const rect = bgNode.getBoundingClientRect();
      if (url && rect.width >= 96 && rect.height >= 96) return { src: url, alt: "背景图", element: bgNode };
    }
  }
  return null;
}

// 自由拖拽逻辑
const dragArea = shadow.querySelector(".pg-glass-shell");
let isDragging = false;
let dragStartX = 0, dragStartY = 0, initialLeft = 0, initialTop = 0;

dragArea.addEventListener("pointerdown", (e) => {
  const targetTag = e.target.tagName;
  // 避开按钮、输入框、下拉框内部，以及右下角的拉伸区域
  if (targetTag === "BUTTON" || targetTag === "TEXTAREA" || e.target.closest("#pg-mode-wrapper") || e.target.closest("button") || (e.offsetX > dragArea.clientWidth - 20 && e.offsetY > dragArea.clientHeight - 20)) return;
  isDragging = true;
  dragStartX = e.clientX; dragStartY = e.clientY;
  const rect = panel.getBoundingClientRect();
  initialLeft = rect.left; initialTop = rect.top;
  dragArea.setPointerCapture(e.pointerId);
});

dragArea.addEventListener("pointermove", (e) => {
  if (!isDragging) return;
  panel.style.left = (initialLeft + (e.clientX - dragStartX)) + "px";
  panel.style.top = (initialTop + (e.clientY - dragStartY)) + "px";
  panel.style.right = "auto"; 
});

dragArea.addEventListener("pointerup", (e) => { isDragging = false; dragArea.releasePointerCapture(e.pointerId); });
dragArea.addEventListener("pointercancel", () => { isDragging = false; });