chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "analyze-image") {
    handleImageAnalysis(message.payload)
      .then(data => sendResponse({ ok: true, data }))
      .catch(error => sendResponse({ ok: false, error: error.message }));
    return true; 
  }
  if (message.type === "get-settings") {
    chrome.storage.local.get(['apiKey', 'model', 'apiUrl'], (result) => sendResponse({ ok: true, data: result || {} }));
    return true;
  }
  if (message.type === "save-settings") {
    chrome.storage.local.set(message.payload || {}, () => {
      sendResponse({ ok: !chrome.runtime.lastError, error: chrome.runtime.lastError?.message });
    });
    return true;
  }
  if (message.type === "open-options") {
    chrome.runtime.openOptionsPage();
    sendResponse({ ok: true });
    return false;
  }
});

// ==========================================
// 🚀 终极视觉解构引擎：四维精准控制版
// ==========================================
async function handleImageAnalysis(payload) {
  const { imageUrl, mode } = payload; 
  const data = await chrome.storage.local.get(['apiKey', 'model', 'apiUrl']);
  const apiKey = data.apiKey;
  const model = data.model ? data.model.trim() : "gemini-1.5-pro";
  let apiUrl = data.apiUrl ? data.apiUrl.trim() : "";

  if (!apiKey) throw new Error("请先点击右上角齿轮配置 API Key");

  let base64Data = "", mimeType = "image/jpeg";
  if (imageUrl.startsWith("data:")) {
    const [head, body] = imageUrl.split(',');
    mimeType = head.match(/:(.*?);/)[1] || "image/jpeg";
    base64Data = body;
  } else {
    try {
      const imgResponse = await fetch(imageUrl);
      if (!imgResponse.ok) throw new Error("无法读取目标图片");
      const blob = await imgResponse.blob();
      mimeType = blob.type || "image/jpeg";
      base64Data = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result.split(',')[1]);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    } catch (err) { throw new Error("抓取图片失败，目标网页可能存在防盗链限制。"); }
  }

  // 🌟 核心引擎：4种模式精准切换
  let systemPrompt = "";
  switch (mode) {
    case "zh_only":
      systemPrompt = "描述这张图，输出一段可以100%还原图片的中文AI提示词，禁止任何废话。";
      break;
    case "en_only":
      systemPrompt = "描述这张图，输出一段可以100%还原图片的英文AI提示词，禁止任何废话。";
      break;
    case "zh_en":
      systemPrompt = "描述这张图，输出一段可以100%还原图片的中/英文对照的AI提示词，禁止任何废话。";
      break;
    case "structure":
      systemPrompt = "详细反推这张图片的完整提示词，包含主体、风格、色彩、光影、构图、质感、分辨率、拍摄角度、细节描述分析这张图片的视觉元素、色调、氛围、直接输出中英双语提示词结果，禁止任何废话。";
      break;
    default:
      systemPrompt = "你是一个顶级的视觉反推引擎。请解析图片，直接输出纯英文的正向提示词（Prompt）。\n要求：用逗号严格分隔。绝对严禁输出任何中文或解释性废话。";
  }

  const isGeminiOfficial = (!apiUrl && model.toLowerCase().includes('gemini')) || (apiUrl && apiUrl.includes('generativelanguage.googleapis.com'));
  let finalEndpoint = "", requestOptions = {};

  if (isGeminiOfficial) {
    finalEndpoint = apiUrl || `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    if (!finalEndpoint.includes('?key=')) finalEndpoint += `?key=${apiKey}`;
    requestOptions = {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ parts: [{ text: systemPrompt }, { inline_data: { mime_type: mimeType, data: base64Data } }] }] })
    };
  } else {
    finalEndpoint = apiUrl || "https://api.openai.com/v1/chat/completions";
    requestOptions = {
      method: "POST", headers: { "Content-Type": "application/json", "Authorization": `Bearer ${apiKey}` },
      body: JSON.stringify({ model: model, messages: [{ role: "user", content: [{ type: "text", text: systemPrompt }, { type: "image_url", image_url: { url: `data:${mimeType};base64,${base64Data}` } }] }] })
    };
  }

  const response = await fetch(finalEndpoint, requestOptions);
  if (!response.ok) {
     if (response.status === 401 || response.status === 403) throw new Error("401/403: 密钥无效或无权限调用该模型");
     if (response.status === 404) throw new Error(`404: 找不到模型 ${model}，请检查名称`);
     if (response.status === 429) throw new Error("429: 请求过于频繁，请稍后重试");
     throw new Error(`API 报错 [${response.status}]`);
  }

  const apiResult = await response.json();
  let resultText = "";
  try {
    resultText = isGeminiOfficial ? apiResult.candidates[0].content.parts[0].text : apiResult.choices[0].message.content;
  } catch (e) { throw new Error("无法解析 AI 返回的数据结构"); }

  return { title: "AI 视觉解析完成", prompts: { full: { zh: resultText, en: "" }, short: { zh: "", en: "" } } };
}