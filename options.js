document.addEventListener('DOMContentLoaded', () => {
  const apiKeyInput = document.getElementById('api-key-input');
  const modelInput = document.getElementById('model-select');
  const apiUrlInput = document.getElementById('api-url-input');
  const saveBtn = document.getElementById('save-settings');
  const statusMsg = document.getElementById('status-message');

  // 读取设置
  chrome.storage.local.get(['apiKey', 'model', 'apiUrl'], (data) => {
    if (data.apiKey) apiKeyInput.value = data.apiKey;
    if (data.model) modelInput.value = data.model;
    if (data.apiUrl) apiUrlInput.value = data.apiUrl;
  });

  // 保存设置
  saveBtn.addEventListener('click', () => {
    const payload = {
      apiKey: apiKeyInput.value.trim(),
      model: modelInput.value.trim() || "gemini-1.5-pro",
      apiUrl: apiUrlInput.value.trim()
    };

    saveBtn.textContent = "保存中...";
    
    chrome.storage.local.set(payload, () => {
      saveBtn.textContent = "保存设置";
      if (chrome.runtime.lastError) {
        statusMsg.textContent = "保存失败: " + chrome.runtime.lastError.message;
        statusMsg.style.color = "#FF453A";
      } else {
        statusMsg.textContent = "设置保存成功！已生效。";
        statusMsg.style.color = "#32D74B";
      }
      setTimeout(() => { statusMsg.textContent = ""; }, 3000);
    });
  });
});