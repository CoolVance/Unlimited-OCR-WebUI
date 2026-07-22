# Unlimited-OCR-WebUI

[English](README.md) | [中文说明文档](README_CN.md)

![Unlimited-OCR-WebUI Screenshot](assets/screenshot.png)

**Unlimited-OCR-WebUI** is a modern, high-performance local Web interface for Advanced Document OCR and Layout Analysis. Built with **FastAPI** and modern frontend technologies, it seamlessly integrates with local **SGLang** inference engines hosting models like DeepSeek-OCR and DeepSeek-VL2 series.

---

## ✨ Features

* 📄 **Multi-Format Support**: Upload single images (`PNG`, `JPG`, `WEBP`, `BMP`) or multi-page `PDF` documents.
* 📜 **Seamless Reading Experience**: PDFs are rendered in a continuous vertical layout, eliminating tedious page flips.
* 🔄 **Synchronized Dual-Side Scrolling**: Bidirectional synchronized scrolling between original document images (left) and OCR output (right) for easy proofreading.
* ⚡ **Continuous Automated OCR**: One-click serial streaming OCR for multi-page documents with real-time text assembly.
* 🎯 **Smart WYSIWYG Layout Overlay**: Automatically parses spatial coordinates and renders interactive layout bounding boxes (`Title`, `Text`, `Header`, `Table`, `Figure`). Labels automatically hide on hover to ensure zero text obstruction!
* 🏷️ **Prompt Preset Chips**:
  * 📄 `document parsing.`: Full Markdown parsing + HTML Tables + LaTeX Formulas.
  * 📝 `ocr.`: Pure text recognition, highly tolerant to handwritten signatures and stamps, preventing repetition loops.
  * 🔍 `<|det|>`: Spatial layout detection outputting bounding box coordinates `[ymin, xmin, ymax, xmax]`.
* 🎛️ **Full SGLang Interface Parameters Control**:
  * **Primary Controls**: Resolution Mode (`Gundam 640px` / `Base 1024px`), **Repetition Penalty**, N-Gram Blocking, Max Tokens.
  * **Advanced Panel**: Frequency Penalty, Presence Penalty, Top-P, Top-K, Min-P, Min Tokens, Sampling Seed, Ignore EOS.
* 📜 **History Management**: Automatically records and recovers past document OCR sessions.

---

## ⚙️ Installation

Ensure you have **Python 3.8+** installed on your system.

1. **Clone the repository**:
   ```bash
   git clone https://github.com/your-username/Unlimited-OCR-WebUI.git
   cd Unlimited-OCR-WebUI
   ```

2. **Create and activate a virtual environment**:
   ```bash
   python -m venv venv
   # On Windows:
   venv\Scripts\activate
   # On macOS/Linux:
   source venv/bin/activate
   ```

3. **Install dependencies**:
   ```bash
   pip install -r requirements.txt
   ```
   *(Optional for running E2E automated tests: `pip install -r requirements-dev.txt`)*

---

## 🚀 Quickstart

Run the server using Python or Uvicorn:

```bash
python main.py
# Or directly via Uvicorn:
python -m uvicorn main:app --host 0.0.0.0 --port 18000
```

Open your browser and navigate to:
👉 **http://127.0.0.1:18000**

---

## 💡 Troubleshooting Repetition Loops

If you encounter infinite character loops (e.g. `Wang, Wang, Wang...`) when processing blurry handwritten signatures or stamps:
1. **Increase Repetition Penalty**: Set **`Repetition Penalty`** to **`1.15` ~ `1.30`** in the control panel. This applies SGLang native logit decay to eliminate degenerate loops.
2. **Switch to Pure Text Prompt**: Click the **`📝 ocr.`** preset chip to ignore layout markup and extract text cleanly.
3. **Adjust N-Gram Blocking**: Set **`N-Gram Size`** to `10` ~ `15`.

---

## 🎛️ SGLang Parameters Reference

| Parameter | API Field | Default | Description |
| :--- | :--- | :--- | :--- |
| **Repetition Penalty** | `repetition_penalty` | `1.15` | SGLang native logit decay for generated tokens. Prevents infinite loops. |
| **Frequency Penalty** | `frequency_penalty` | `0.30` | Penalizes tokens based on their total cumulative frequency. |
| **Presence Penalty** | `presence_penalty` | `0.00` | Applies flat penalty if token appeared once, encouraging vocabulary expansion. |
| **Top-P (Nucleus)** | `top_p` | `1.00` | Retains cumulative probability top P candidate token set (0.0 ~ 1.0). |
| **Top-K Sampling** | `top_k` | `-1` | Limits candidate sampling to top K tokens (`-1` to disable). |
| **Min-P Sampling** | `min_p` | `0.00` | Filters tokens below relative probability `(Top1_prob * Min-P)`. |
| **Sampling Seed** | `sampling_seed` | `None` | Fixed seed (e.g. `42`) for 100% reproducible generation. |
| **Ignore EOS** | `ignore_eos` | `False` | Forces model to ignore EOS token until Max Tokens is reached. |

---

## 🛠️ Testing

Automated Playwright E2E testing is included:

```bash
playwright install chromium
python tests/test_webui.py
```

---

## 📄 License

Distributed under the **MIT License**. See [LICENSE](LICENSE) for details.
