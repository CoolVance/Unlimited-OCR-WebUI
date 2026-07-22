# Unlimited-OCR WebUI 开发者文档

本文档旨在为二次开发或快速迭代提供核心架构指引，帮助开发者快速理解前端的运行逻辑与核心状态机。

## 1. 核心架构与文件结构

本项目采用轻量级的原生技术栈构建，没有使用 React/Vue 等重型框架，这保证了极高的运行效率和代码透明度。

- `main.py`: 后端 FastAPI 服务器，负责处理上传、调用外部 OCR 模型、历史记录管理以及静态资源的提供。
- `static/app.js`: 前端核心逻辑。超过 1400 行原生 JavaScript，包含了所有的状态机、DOM 渲染、事件委托、双向联动以及复杂交互。
- `static/style.css`: 所有的样式定义，包含 CSS 变量、响应式布局以及过渡动画。
- `tools/batch_clean_pdf.py`: (如果存在) 用于预处理 PDF（如去红印、底部涂白）的独立 Python 脚本。

## 2. 前端核心状态管理 (State Management)

在 `app.js` 顶部定义了全局的应用状态：

```javascript
let currentFile = null;      // 当前正在处理的文件对象 (包含历史 ID 和页面信息)
let isOcrRunning = false;    // 标记 OCR 是否正在流式输出中
let showBoxesOverlay = true; // 是否显示左侧 PDF 上的识别框
let pageLayoutCache = {};    // ★ 核心数据源：按页码缓存的所有版面块数据
```

### `pageLayoutCache` 数据结构
这是前端最重要的数据结构，所有的编辑、删除、重新渲染均基于此。
结构示例：
```json
{
  "1": [ // 第 1 页
    { 
      "type": "title", 
      "ymin": 100, "xmin": 50, "ymax": 150, "xmax": 800, 
      "text": "经过编辑的文本",
      "original_text": "模型原始返回的文本",
      "deleted": false,
      "isEditing": false
    }
  ]
}
```

## 3. 核心交互链路 (Core Interaction Loops)

### 3.1 识别与渲染链路
1. 用户点击“开始识别”。
2. 前端按页循环调用 `processOCRForPage`。
3. 后端返回流式 (Streaming) 数据，前端监听流式数据，不断更新 `outputRaw` 容器。
4. **实时解析**：流式更新期间，调用 `parseAndRenderOCRResult()` 函数，使用正则表达式 `blockRegex` 实时提取 `[ymin, xmin, ymax, xmax]` 坐标与文本。
5. **DOM 注入**：将解析结果包装在 `<div>` 中实时注入右侧面板。

### 3.2 智能联动与滚动同步 (Scroll Sync)
- **左到右**：监听左侧 PDF 面板的 `scroll` 事件，通过 `getCenterBlockFromLeftPanel()` 计算当前位于屏幕中央的坐标框，然后调用右侧面板的 `scrollTo` 将对应的卡片或文本块滚动到视野中。
- **右到左**：监听右侧面板（版面分析选项卡）的卡片点击事件，通过计算卡片绑定的坐标 `block.ymin`，反向滚动左侧面板。

### 3.3 文本编辑与视图切换
- **双击编辑**：在“纯文本/Markdown”面板双击内容块时，事件委托捕获点击，清空当前 DOM 内容并动态创建 `<textarea>`。失去焦点 (`blur`) 时，将新文本写回 `pageLayoutCache`，并触发 `MathJax` 重新渲染。
- **原始结果比对**：通过顶部的“查看原始结果”复选框 (`showOriginalCheckbox`)。当勾选时，渲染函数会优先读取 `block.original_text` 并忽略 `block.deleted` 状态。**注意：此模式下严禁发生覆盖或删除操作。**

### 3.4 高级批量删除 (Smart Batch Delete)
这是后续迭代中加入的复杂功能。
1. 在“版面分析”面板，支持原生操作系统的 `Shift` / `Ctrl` 多选逻辑。
2. 选中元素后点击“批量删除”，系统会扫描 `pageLayoutCache` 的**整个文档**，寻找文本完全一致的块（通常为页眉、页脚、水印）。
3. 弹出自定义的 `smartDeleteModal` 对话框，提示用户是否要一并删除这些“同类项”。
4. 删除操作并非销毁对象，而是将 `block.deleted = true`。这样在“查看原始结果”时仍然可以找回。

## 4. 二次开发避坑指南 (Gotchas)

1. **剪贴板权限 (Clipboard API)**：
   现代浏览器在 HTTP (非 Localhost) 的局域网环境下会禁用 `navigator.clipboard`。前端 `btnCopy` 的逻辑中已做兼容处理（降级使用 `document.execCommand('copy')`）。后续如需增加复制逻辑，请务必复用这套兼容机制。
2. **Margin Collapsing (边距折叠)**：
   Markdown 预览区的排版高度依赖于 CSS 原生的 Margin Collapsing。不要给包含 `<p>` 的容器随意增加 `margin` 或 `padding`，否则会导致段落间距撕裂。若需要仅提供相对定位而不影响布局，请依赖 `editContainer` 的局部定位，或确保容器本身是常规流式块级元素。
3. **Template Literal 空白符**：
   在拼接 `htmlContent += \`<div>...</div>\`` 时，一定要注意由于 `.output-container` 配置了 `white-space: pre-wrap;`，所有的代码换行和缩进都会被浏览器**忠实地渲染为可视空行**。拼接 DOM 字符串时请务必压缩在一行。
4. **历史加载时按钮状态**：
   通过历史记录自动加载文档时，不会走正常的“OCR 开始 -> OCR 结束”生命周期。必须在 `restoreHistoryItem` 和 `displayCachedOCRResult` 中手动恢复 `btnCopy` 等交互按钮的激活状态。

---
*文档更新时间: 2026-07-11*
