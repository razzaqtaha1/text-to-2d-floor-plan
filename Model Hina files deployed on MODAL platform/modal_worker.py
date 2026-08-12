import modal
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import base64
import os


EVALUATION_MODE = os.getenv("EVAL_MODE", "true").lower() == "true"


image = (
    modal.Image.debian_slim()
    .pip_install(
        "fastapi", 
        "pydantic", 
        "torch", 
        "diffusers", 
        "transformers", 
        "accelerate", 
        "peft", 
        "opencv-python-headless"
    )
   
    .add_local_dir("./resplan_lora_final", remote_path="/root/resplan_lora_final")
    .add_local_python_source("Furnished_Floorplan")
)


app = modal.App("fyp-floorplan-engine", image=image)


web_app = FastAPI()
web_app.add_middleware(
    CORSMiddleware, 
    allow_origins=["*"], 
    allow_credentials=True, 
    allow_methods=["*"], 
    allow_headers=["*"]
)

class UserPrompt(BaseModel):
    prompt: str

def get_base64_image(image_path):
    if os.path.exists(image_path):
        with open(image_path, "rb") as img_file:
            return base64.b64encode(img_file.read()).decode('utf-8')
    return None

@web_app.get("/health")
async def health():
    return {
        "status": "online" if EVALUATION_MODE else "disabled",
        "engine_active": EVALUATION_MODE,
        "debug_eval_mode_raw": os.getenv("EVAL_MODE"),  
    }

@web_app.post("/generate-floorplan")
async def generate(request: UserPrompt):

    if not EVALUATION_MODE:
        return {
            "status": "disabled",
            "message": "Evaluation complete. Engine offline.",
            "layout": [],
            "images": {}
        }


    user_text = request.prompt.lower()
    
    architectural_keywords = ["bedroom", "bathroom", "kitchen", "living", "balcony", "layout", "apartment", "house", "room", "floor", "plan", "bhk"]
    
    is_valid = any(keyword in user_text for keyword in architectural_keywords)
    
    if not is_valid:
        print(f" BLOCKED WEIRD PROMPT: {request.prompt}")
        return {
            "status": "error",
            "message": "Invalid prompt. Please describe an architectural layout (e.g., '2 bedrooms and 1 kitchen').",
            "layout": [],
            "images": {}
        }
  
    
    import torch
    from diffusers import StableDiffusionPipeline, UNet2DConditionModel
    from peft import PeftModel
    import Furnished_Floorplan
    
    print(f"REACT REQUESTED: {request.prompt}")
    
    base_id = "runwayml/stable-diffusion-v1-5"
    lora_path = "/root/resplan_lora_final" 
    DEVICE = "cuda"

    unet = UNet2DConditionModel.from_pretrained(base_id, subfolder="unet", torch_dtype=torch.float16).to(DEVICE)
    unet = PeftModel.from_pretrained(unet, lora_path)
    pipe = StableDiffusionPipeline.from_pretrained(base_id, unet=unet, torch_dtype=torch.float16, safety_checker=None).to(DEVICE)
    pipe.enable_attention_slicing()

    final_prompt = f"Architectural floor plan of an apartment. {request.prompt}."
    neg_prompt = "3d render, photo, realistic, furniture, brown floor, shadows, perspective, blue tiles"

    with torch.inference_mode():
        image = pipe(final_prompt, negative_prompt=neg_prompt, num_inference_steps=25, guidance_scale=11.0).images[0]

    raw_path = "output/raw_gen.png"
    os.makedirs("output", exist_ok=True)
    image.save(raw_path)

    print(" Processing with Furnished_Floorplan...")
  
    Furnished_Floorplan.process_floor_plan(raw_path, "output", "raw_gen", title="furnished", show_furniture=True, show_details=True)
    
   
    _, raw_polys = Furnished_Floorplan.process_floor_plan(raw_path, "output", "raw_gen", title="bare", show_furniture=False, show_details=False)

  
    extracted_json_layout = []
    for room_name, poly, cx, cy, rw, rh, idx, total in raw_polys:
        polygon_coords = [[int(pt[0]), int(pt[1])] for pt in poly]
        extracted_json_layout.append({"room_name": room_name, "polygon": polygon_coords})

    return {
        "status": "success",
        "layout": extracted_json_layout,
        "images": {
            "raw_ai": get_base64_image(raw_path),
            "furnished": get_base64_image("output/raw_gen_furnished.png")
        }
    }


@app.function(gpu="T4", secrets=[modal.Secret.from_name("floorplan-config")])
@modal.asgi_app()
def fastapi_app():
    return web_app