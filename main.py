import os
import uuid
import json
import base64
import shutil
import tempfile
import time
from typing import List, Optional, Dict, Any
from abc import ABC, abstractmethod

import requests
import fitz  # PyMuPDF
from fastapi import FastAPI, UploadFile, File, Form, HTTPException, Query
from fastapi.responses import StreamingResponse, HTMLResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

# ---------------------------------------------------------------------------
# SGLang Custom Logit Processor Configuration
# Since sglang is not installed on the Windows host, we pre-serialize the
# reference to sglang.srt.sampling.custom_logit_processor.DeepseekOCRNoRepeatNGramLogitProcessor
# to avoid pickling conflicts (avoids ModuleNotFoundError for 'main').
# ---------------------------------------------------------------------------
PROCESSOR_SERIALIZED_STR = '{"callable": "80049559000000000000008c2a73676c616e672e7372742e73616d706c696e672e637573746f6d5f6c6f6769745f70726f636573736f72948c26446565707365656b4f43524e6f5265706561744e4772616d4c6f67697450726f636573736f729493942e"}'


# ---------------------------------------------------------------------------
# FastAPI Server Initialization
# ---------------------------------------------------------------------------

app = FastAPI(title="Unlimited-OCR-WebUI Backend")

# Enable CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Directory Setup
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
STATIC_DIR = os.path.join(BASE_DIR, "static")
TEMP_DIR = os.path.join(STATIC_DIR, "temp")
HISTORY_FILE = os.path.join(BASE_DIR, "history.json")

os.makedirs(STATIC_DIR, exist_ok=True)
os.makedirs(TEMP_DIR, exist_ok=True)

# ---------------------------------------------------------------------------
# SGLang Endpoint Auto-Discovery (Supports Windows, WSL2, Docker)
# ---------------------------------------------------------------------------
def discover_sglang_url() -> str:
    env_url = os.environ.get("SGLANG_URL")
    if env_url:
        return env_url

    hosts = ["127.0.0.1", "localhost"]
    
    # Check WSL IP dynamically on Windows
    try:
        import subprocess
        out = subprocess.check_output(["wsl", "hostname", "-I"], text=True, timeout=2)
        for ip in out.strip().split():
            if ip not in hosts:
                hosts.append(ip)
    except Exception:
        pass

    for host in hosts:
        try:
            r = requests.post(
                f"http://{host}:10000/generate",
                json={"text": "test", "sampling_params": {"max_new_tokens": 1}},
                timeout=1
            )
            if r.status_code == 200:
                print(f"[SGLANG DISCOVERY] Successfully connected to SGLang at http://{host}:10000/generate")
                return f"http://{host}:10000/generate"
        except Exception:
            pass

    print("[SGLANG DISCOVERY] Warning: Could not auto-detect active SGLang server. Falling back to http://127.0.0.1:10000/generate")
    return "http://127.0.0.1:10000/generate"

# ---------------------------------------------------------------------------
# History Database Helpers
# ---------------------------------------------------------------------------

def load_history() -> dict:
    if os.path.exists(HISTORY_FILE):
        try:
            with open(HISTORY_FILE, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            return {}
    return {}

def save_history(history: dict):
    with open(HISTORY_FILE, "w", encoding="utf-8") as f:
        json.dump(history, f, ensure_ascii=False, indent=2)

# ---------------------------------------------------------------------------
# API Endpoints
# ---------------------------------------------------------------------------

@app.post("/api/upload")
async def upload_file(
    file: UploadFile = File(...),
    client_id: str = Form("default_client")
):
    """Upload an image or a PDF. Splits PDFs into pages."""
    file_id = str(uuid.uuid4())
    user_temp_dir = os.path.join(TEMP_DIR, file_id)
    os.makedirs(user_temp_dir, exist_ok=True)

    filename = file.filename
    ext = os.path.splitext(filename)[1].lower()
    file_path = os.path.join(user_temp_dir, f"original{ext}")

    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    pages = []
    if ext == ".pdf":
        try:
            doc = fitz.open(file_path)
            mat = fitz.Matrix(200 / 72, 200 / 72)  # Render pages at 200 DPI
            for i, page in enumerate(doc):
                page_filename = f"page_{i + 1:04d}.png"
                page_path = os.path.join(user_temp_dir, page_filename)
                pix = page.get_pixmap(matrix=mat, alpha=False)
                pix.save(page_path)
                
                # URL path relative to static mount
                pages.append({
                    "page_num": i + 1,
                    "url": f"/temp/{file_id}/{page_filename}",
                    "filepath": page_path
                })
            doc.close()
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Failed to process PDF: {str(e)}")
    elif ext in [".png", ".jpg", ".jpeg", ".webp", ".bmp"]:
        # For image files, just save it and return as a single page
        target_path = os.path.join(user_temp_dir, "page_0001.png")
        shutil.copyfile(file_path, target_path)
        pages.append({
            "page_num": 1,
            "url": f"/temp/{file_id}/page_0001.png",
            "filepath": target_path
        })
    else:
        raise HTTPException(status_code=400, detail="Unsupported file format. Please upload a PDF or an Image (PNG, JPG, JPEG, WEBP, BMP).")

    # Record history
    history = load_history()
    if client_id not in history:
        history[client_id] = []
    
    record = {
        "file_id": file_id,
        "filename": filename,
        "timestamp": time.time(),
        "pages": pages,
        "ocr_result": None,
        "layout_blocks": None
    }
    
    # Prepend to keep newest first
    history[client_id].insert(0, record)
    save_history(history)

    return {"file_id": file_id, "filename": filename, "pages": pages}


@app.get("/api/history")
def get_history(client_id: str = Query(...)):
    history = load_history()
    return history.get(client_id, [])


class SaveOCRRequest(BaseModel):
    client_id: str
    ocr_result: str
    layout_blocks: dict

@app.post("/api/history/{file_id}/save")
def save_history_record(file_id: str, req: SaveOCRRequest):
    history = load_history()
    client_history = history.get(req.client_id, [])
    for record in client_history:
        if record["file_id"] == file_id:
            record["ocr_result"] = req.ocr_result
            record["layout_blocks"] = req.layout_blocks
            break
    save_history(history)
    return {"status": "ok"}


@app.delete("/api/history/{file_id}")
def delete_history_record(file_id: str, client_id: str = Query(...)):
    history = load_history()
    client_history = history.get(client_id, [])
    history[client_id] = [r for r in client_history if r["file_id"] != file_id]
    save_history(history)
    
    # Clean up files
    user_temp_dir = os.path.join(TEMP_DIR, file_id)
    if os.path.exists(user_temp_dir):
        shutil.rmtree(user_temp_dir)
        
    return {"status": "ok"}


@app.post("/api/ocr/stream")
def stream_ocr(
    filepath: str = Form(...),
    prompt: str = Form("document parsing."),
    mode: str = Form("gundam"),
    enable_ngram: str = Form("true"),
    ngram_size: int = Form(15),
    window_size: int = Form(128),
    temperature: float = Form(0.0),
    max_tokens: int = Form(2048),
    min_tokens: int = Form(0),
    repetition_penalty: float = Form(1.15),
    frequency_penalty: float = Form(0.3),
    presence_penalty: float = Form(0.0),
    top_p: float = Form(1.0),
    top_k: int = Form(-1),
    min_p: float = Form(0.0),
    seed: Optional[int] = Form(None),
    ignore_eos: str = Form("false"),
):
    """Call SGLang generate endpoint and stream tokens back to client."""
    # Absolute file path check
    # Make sure we only read within the TEMP_DIR for security
    real_path = os.path.realpath(filepath)
    real_temp_dir = os.path.realpath(TEMP_DIR)
    if not real_path.startswith(real_temp_dir):
         # If it's a relative path starting with /temp, resolve it
         clean_path = filepath.lstrip("/").replace("temp/", "")
         real_path = os.path.realpath(os.path.join(TEMP_DIR, clean_path))
         if not real_path.startswith(real_temp_dir):
             raise HTTPException(status_code=400, detail="Invalid file path.")

    if not os.path.exists(real_path):
        raise HTTPException(status_code=404, detail="Image file not found.")

    # Read image and resize based on mode
    try:
        from PIL import Image
        import io
        with Image.open(real_path) as img:
            # Convert to RGB to ensure compatibility and remove alpha
            img = img.convert("RGB")
            
            # Determine target size based on mode
            max_size = 640 if mode == "gundam" else 1024
            
            # Calculate new dimensions preserving aspect ratio
            width, height = img.size
            if max(width, height) > max_size:
                if width > height:
                    new_width = max_size
                    new_height = int(height * (max_size / width))
                else:
                    new_height = max_size
                    new_width = int(width * (max_size / height))
                img = img.resize((new_width, new_height), Image.Resampling.LANCZOS)
            
            # Save to buffer
            buffer = io.BytesIO()
            img.save(buffer, format="PNG")
            img_bytes = buffer.getvalue()
            
        img_base64 = base64.b64encode(img_bytes).decode('utf-8')
        img_data_url = f"data:image/png;base64,{img_base64}"
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to read/resize image: {str(e)}")

    # Serialize the custom logit processor
    processor_str = PROCESSOR_SERIALIZED_STR

    # Payload matching SGLang multimodal endpoint format
    # SGLang expects image_data to be a list of image URLs/base64 strings corresponding to <image> tags
    sampling_params = {
        "temperature": temperature,
        "max_new_tokens": max_tokens,
        "skip_special_tokens": False,
        "repetition_penalty": repetition_penalty,
        "frequency_penalty": frequency_penalty,
        "presence_penalty": presence_penalty,
        "top_p": top_p,
        "top_k": top_k,
        "min_p": min_p
    }
    if min_tokens > 0:
        sampling_params["min_new_tokens"] = min_tokens
    if seed is not None:
        sampling_params["sampling_seed"] = seed
    if ignore_eos.lower() == "true":
        sampling_params["ignore_eos"] = True

    payload = {
        "text": f"<image>{prompt}",
        "image_data": [img_data_url],
        "stream": True,
        "sampling_params": sampling_params
    }

    if enable_ngram.lower() == "true":
        payload["custom_logit_processor"] = processor_str
        payload["custom_params"] = {
            "ngram_size": ngram_size,
            "window_size": window_size
        }

    def ocr_stream_generator():
        try:
            target_sglang_url = discover_sglang_url()
            print(f"[OCR LOG] Sending request to {target_sglang_url}. Prompt: {prompt!r}, Mode: {mode}, enable_ngram: {enable_ngram}, max_tokens: {max_tokens}, temp: {temperature}")
            print(f"[OCR LOG] Image Base64 length: {len(img_base64)}")
            
            # We call the SGLang server using requests with streaming
            response = requests.post(target_sglang_url, json=payload, stream=True, timeout=120)
            print(f"[OCR LOG] SGLang initial response status: {response.status_code}")
            
            # Fallback retry if custom logit processor is not enabled on server
            if response.status_code == 400 and "custom logit processor" in response.text:
                print("[OCR LOG] Custom logit processor failed (400). Falling back...")
                fallback_payload = payload.copy()
                fallback_payload.pop("custom_logit_processor", None)
                fallback_payload.pop("custom_params", None)
                yield f"data: {json.dumps({'warning': 'SGLang 未开启 --enable-custom-logit-processor，已自动降级为默认模式运行。'})}\n\n"
                response = requests.post(target_sglang_url, json=fallback_payload, stream=True, timeout=120)
                print(f"[OCR LOG] SGLang fallback response status: {response.status_code}")

            if response.status_code != 200:
                error_detail = response.text
                print(f"[OCR LOG] SGLang returned error code {response.status_code}: {error_detail}")
                yield f"data: {json.dumps({'error': f'SGLang returned error: {error_detail}'})}\n\n"
                return

            line_count = 0
            for line in response.iter_lines():
                if line:
                    line_count += 1
                    decoded = line.decode('utf-8')
                    if line_count <= 5 or line_count % 20 == 0:
                        print(f"[OCR LOG] Line {line_count}: {decoded[:120]}")
                    
                    if decoded.startswith("data: "):
                        data_str = decoded[6:]
                        if data_str.strip() == "[DONE]":
                            print(f"[OCR LOG] Received [DONE] after {line_count} lines")
                            yield f"{decoded}\n\n"
                            continue
                        
                        try:
                            data_obj = json.loads(data_str)
                            if "text" in data_obj:
                                text_val = data_obj["text"]
                                text_val = text_val.replace("<|det|>", "").replace("<|/det|>", "")
                                text_val = text_val.replace("<table>", "<table border=1 style='margin: auto; word-wrap: break-word;'>")
                                data_obj["text"] = text_val
                            
                            yield f"data: {json.dumps(data_obj, ensure_ascii=False)}\n\n"
                        except json.JSONDecodeError:
                            yield f"{decoded}\n\n"
            print(f"[OCR LOG] Stream finished. Total lines received from SGLang: {line_count}")
        except Exception as e:
            print(f"[OCR LOG] Exception during SGLang request: {e}")
            yield f"data: {json.dumps({'error': f'Failed to fetch OCR from SGLang: {str(e)}'})}\n\n"

    return StreamingResponse(ocr_stream_generator(), media_type="text/event-stream")

# Serve UI
@app.get("/", response_class=HTMLResponse)
async def serve_index():
    index_path = os.path.join(STATIC_DIR, "index.html")
    if os.path.exists(index_path):
        with open(index_path, "r", encoding="utf-8") as f:
            return f.read()
    return "<h3>WebUI index.html not found. WebUI files are compiling. Please refresh in a moment!</h3>"

# Mount remaining static files
app.mount("/", StaticFiles(directory=STATIC_DIR), name="static")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=18000, reload=True)
