import os
import time
import subprocess
import requests
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright

def create_test_image(path):
    """Create a high-quality test image with text for OCR verification."""
    img = Image.new('RGB', (800, 200), color=(255, 255, 255))
    d = ImageDraw.Draw(img)
    try:
        font = ImageFont.truetype("C:\\Windows\\Fonts\\arial.ttf", 36)
    except IOError:
        try:
            font = ImageFont.truetype("arial.ttf", 36)
        except IOError:
            font = ImageFont.load_default()
    d.text((50, 70), "Unlimited-OCR local test. Hello DeepMind!", fill=(0, 0, 0), font=font)
    img.save(path)
    print(f"Created test image at: {path}")

def is_port_open(port):
    try:
        r = requests.get(f"http://127.0.0.1:{port}", timeout=1)
        return True
    except requests.exceptions.RequestException:
        return False

def main():
    base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    test_image_path = os.path.join(base_dir, "tests", "test_page.png")
    create_test_image(test_image_path)

    # 1. Start FastAPI server in background
    print("Starting FastAPI server in the background...")
    python_exe = os.path.join(base_dir, "venv", "Scripts", "python.exe")
    main_py = os.path.join(base_dir, "main.py")
    server_process = subprocess.Popen(
        [python_exe, main_py],
        text=True,
        cwd=base_dir
    )
    
    # Wait for server to start
    print("Waiting for server to listen on port 18000...")
    for _ in range(30):
        if is_port_open(18000):
            print("FastAPI backend is up and running!")
            break
        time.sleep(0.5)
    else:
        server_process.terminate()
        stdout, stderr = server_process.communicate()
        print(f"Server failed to start. Stdout: {stdout}\nStderr: {stderr}")
        raise RuntimeError("FastAPI server failed to start.")

    # 2. Run Playwright automated browser test
    print("Initializing Playwright browser...")
    try:
        with sync_playwright() as p:
            # Launch browser (headless by default)
            browser = p.chromium.launch(headless=True)
            page = browser.new_page()
            
            # Open WebUI
            print("Navigating to http://localhost:18000...")
            page.goto("http://localhost:18000")
            
            # Verify title
            assert "Unlimited-OCR Local WebUI" in page.title()
            print("Title verified successfully.")

            # Upload file using the file input element
            print("Uploading test image...")
            file_input = page.locator("#file-input")
            file_input.set_input_files(test_image_path)
            
            # Wait for preview image to load
            page.wait_for_selector(".preview-image")
            time.sleep(2)  # Give image time to render and trigger canvas sizing
            print("Image uploaded and preview loaded.")

            # Verify OCR button is enabled
            btn_ocr = page.locator("#btn-ocr")
            assert "disabled" not in (btn_ocr.get_attribute("class") or "")
            print("Start OCR button is active.")

            # Click Start OCR
            print("Clicking Start OCR button...")
            btn_ocr.click()
            
            # Wait for the OCR status stats to appear
            page.wait_for_selector("#ocr-stats")
            
            # Wait for text to stream and finish (should say "解析完成" in ocr-status-text)
            print("Waiting for OCR inference streaming to complete...")
            status_text = page.locator("#ocr-status-text")
            
            # Timeout after 60 seconds
            for _ in range(120):
                text = status_text.inner_text()
                if text == "解析完成" or "处理出错" in text or "error" in text:
                    break
                time.sleep(0.5)

            print(f"OCR finished with status: {status_text.inner_text()}")
            assert status_text.inner_text() == "解析完成"

            # Verify output content exists
            output_clean = page.locator("#output-clean")
            output_text = output_clean.inner_text()
            print(f"Extracted clean OCR Text:\n{output_text}")
            
            assert "Unlimited-OCR" in output_text
            assert "Hello DeepMind" in output_text
            print("OCR text output verified successfully!")

            # Take a screenshot of the results for verification visual validation
            screenshot_path = os.path.join(base_dir, "assets", "screenshot.png")
            page.screenshot(path=screenshot_path)
            print(f"Captured test verification screenshot at: {screenshot_path}")

            browser.close()
    except Exception as e:
        print(f"Test encountered an exception: {e}")
        server_process.terminate()
        raise e
    finally:
        # 3. Clean up
        print("Terminating server process...")
        server_process.terminate()
        server_process.wait()
        
        # Remove test file
        if os.path.exists(test_image_path):
            os.remove(test_image_path)

        print("E2E Automated test completed successfully!")

if __name__ == "__main__":
    main()
