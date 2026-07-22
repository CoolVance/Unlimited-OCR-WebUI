import requests
import base64
import json

def encode_image(img_path):
    with open(img_path, "rb") as f:
        return "data:image/png;base64," + base64.b64encode(f.read()).decode('utf-8')

def test_prompt(prompt_text):
    print(f"\n--- Testing Prompt with skip_special_tokens=False: '{prompt_text}' ---")
    url = "http://127.0.0.1:10000/generate"
    
    img_data_url = encode_image("assets/test_table.png")
    
    payload = {
        "text": f"<image>{prompt_text}",
        "image_data": img_data_url,
        "stream": False,
        "sampling_params": {
            "temperature": 0.0,
            "max_new_tokens": 1024,
            "skip_special_tokens": False
        }
    }
    
    try:
        response = requests.post(url, json=payload, timeout=30)
        result = response.json()
        print("OUTPUT:")
        print(result.get("text", result)[:1000])
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    test_prompt("document parsing.")
