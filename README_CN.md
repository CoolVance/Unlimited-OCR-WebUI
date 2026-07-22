# Unlimited-OCR-WebUI

[English](README.md) | [中文说明文档](README_CN.md)

![Unlimited-OCR-WebUI Screenshot](assets/screenshot.png)

**Unlimited-OCR-WebUI** 是一个本地运行的高级文档 OCR 与版面分析可视化 Web 平台。本项目基于 **FastAPI** 与现代前端技术构建，直接调用并对接本地 **SGLang** 后端推理服务（原生支持 DeepSeek-OCR / DeepSeek-VL2 系列模型）。

---

## ✨ 主要功能 (Features)

* 📄 **全面的格式支持**：支持上传单张图片（`PNG`, `JPG`, `WEBP`, `BMP`）及多页 `PDF` 文档。
* 📜 **连贯的长文档阅读**：PDF 垂直平铺排布显示，取消了繁琐的左右翻页。
* 🔄 **双侧滚动条联动**：左侧（原文档图片）与右侧（OCR 结果文本）拥有同步的双向滚动联动，方便图文对照校对。
* ⚡ **连续自动化 OCR**：点击一键识别后，后台会自动对多页文档进行串行流式识别，并在右侧输出完整的内容拼装。
* 🎯 **所见即所得的版面标注**：自动解析 OCR 接口返回的坐标数据，并在左侧原图上动态绘制版面标注框（如标题、正文、表格、图表），支持鼠标悬停**自动隐去标签**，实现 100% 毫无遮挡阅读！
* 🏷️ **Prompt 快捷预设芯片 (Preset Chips)**：
  * 📄 `document parsing.`：通用全量 Markdown 排版 + 表格 HTML + 数学公式解析。
  * 📝 `ocr.`：纯文本识别模式，忽略复杂格式，对手写体落款、印章容错率极高，防复读死循环。
  * 🔍 `<|det|>`：版面坐标检测模式，标定图像中所有段落、表格、图表的像素位置 `[ymin, xmin, ymax, xmax]`。
* 🎛️ **全套 SGLang 接口原生采样参数控制**：
  * **核心常用参数**：解析精度模式 (640px/1024px)、**重复惩罚 (Repetition Penalty)**、N-Gram 阻断、最大 Token 数。
  * **折叠面板高级参数**：频率惩罚 (Frequency)、存在惩罚 (Presence)、Top-P (核采样)、Top-K 采样、Min-P 采样、最小 Token、随机种子 (Seed)、忽略 EOS 等。
* 📜 **历史记录管理**：自动记录并支持一键恢复最近处理的文档历史。

---

## ⚙️ 安装与配置 (Installation)

确保你已经在本地系统中安装了 **Python 3.8+**。

1. **克隆本项目代码**：
   ```bash
   git clone https://github.com/your-username/Unlimited-OCR-WebUI.git
   cd Unlimited-OCR-WebUI
   ```

2. **创建并激活虚拟环境**：
   ```bash
   python -m venv venv
   # Windows 系统：
   venv\Scripts\activate
   # macOS/Linux 系统：
   source venv/bin/activate
   ```

3. **安装依赖环境**：
   ```bash
   pip install -r requirements.txt
   ```
   *(如果需要运行自动化端到端测试，请额外安装 `pip install -r requirements-dev.txt`)*

---

## 🚀 启动与使用 (Usage)

在终端中执行以下命令以启动本地 Web 服务器：

```bash
python main.py
# 或使用 uvicorn 直接启动：
python -m uvicorn main:app --host 0.0.0.0 --port 18000
```

服务启动后，请打开浏览器，访问以下地址进入 WebUI 界面：
👉 **http://127.0.0.1:18000**

---

## 💡 遇到复读死循环时的调优指南 (Troubleshooting Repetition)

如果在识别公文、合同底部的**模糊手写签名、印章**时模型出现连续重复字符（如 `王、王、王...`）：
1. **调高重复惩罚**：在主控制栏将 **`重复惩罚 (Repetition)`** 设为 **`1.15` ~ `1.30`**（使用 SGLang 内核原生 Logit 概率衰减，彻底消灭死循环）。
2. **切换纯文本模式**：点击提示词预设芯片 **`📝 ocr.`**，忽略排版格式纯提取文本。
3. **微调 N-Gram 阻断**：将 **`N-Gram 阻断`** 设为 `10` ~ `15`。

---

## 🎛️ SGLang 接口采样参数参考

| 参数名称 | 接口字段 | 默认值 | 作用与使用场景 |
| :--- | :--- | :--- | :--- |
| **重复惩罚** | `repetition_penalty` | `1.15` | SGLang 原生对出现过的字符施加 Logit 衰减，彻底避免死循环复读。 |
| **频率惩罚** | `frequency_penalty` | `0.30` | 根据字符历史出现的总词频按比例施加惩罚，强力平抑高频标点/高频字重复。 |
| **存在惩罚** | `presence_penalty` | `0.00` | 只要字符在上下文出现过一次即施加固定惩罚，鼓励模型预测新词/新排版词汇。 |
| **Top-P (核采样)** | `top_p` | `1.00` | 仅保留累计概率达到 P 的最可能候选词集合（0.0~1.0）。 |
| **Top-K 采样** | `top_k` | `-1` | 限制仅从概率最高的 K 个候选词中采样（`-1` 表示禁用）。 |
| **Min-P 采样** | `min_p` | `0.00` | 过滤掉相对概率低于 `Top1概率 * Min-P` 的低概率字词，有效防止低概率幻觉。 |
| **随机种子** | `sampling_seed` | `None` | 指定任意整数（如 `42`），可实现 **100% 精确可复现** 的模型生成结果。 |
| **忽略 EOS** | `ignore_eos` | `False` | 勾选后强制模型忽略 EOS 停止符，持续生成直至达到最大 Token 上限。 |

---

## 🛠️ 端到端自动化测试 (Testing)

本项目包含了基于 Playwright 的端到端自动化测试脚本：

```bash
playwright install chromium
python tests/test_webui.py
```

---

## 📄 许可协议 (License)

本项目基于 **MIT 协议** 开源，详情请参阅 [LICENSE](LICENSE) 文件。
