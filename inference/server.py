from __future__ import annotations

from io import BytesIO
from threading import Lock

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import Response
from PIL import Image, UnidentifiedImageError
import torch
from diffusers import AutoPipelineForImage2Image, AutoPipelineForText2Image
from starlette.concurrency import run_in_threadpool


MODEL_ID = "kandinsky-community/kandinsky-2-2-decoder"
MAX_PROMPT_LENGTH = 4000
MAX_IMAGE_BYTES = 20 * 1024 * 1024
MAX_IMAGE_EDGE = 768
IMAGE_SIZES = {
    "square": (768, 768),
    "landscape": (768, 512),
    "portrait": (512, 768),
}

_text_pipeline = None
_image_pipeline = None
_load_lock = Lock()
_generation_lock = Lock()


def _pipelines():
    global _text_pipeline, _image_pipeline
    if _text_pipeline is not None and _image_pipeline is not None:
        return _text_pipeline, _image_pipeline

    with _load_lock:
        if _text_pipeline is not None and _image_pipeline is not None:
            return _text_pipeline, _image_pipeline
        if not torch.cuda.is_available():
            raise RuntimeError(
                "A CUDA-enabled NVIDIA GPU is required for local image generation."
            )

        print(f"Loading {MODEL_ID} on {torch.cuda.get_device_name(0)}...", flush=True)
        text_pipeline = AutoPipelineForText2Image.from_pretrained(
            MODEL_ID,
            torch_dtype=torch.float16,
            use_safetensors=True,
        )
        image_pipeline = AutoPipelineForImage2Image.from_pipe(text_pipeline)
        text_pipeline.enable_model_cpu_offload()
        _text_pipeline = text_pipeline
        _image_pipeline = image_pipeline
        print("Local image model is ready.", flush=True)
        return _text_pipeline, _image_pipeline


def _resize_source(source: Image.Image) -> Image.Image:
    source = source.convert("RGB")
    scale = min(MAX_IMAGE_EDGE / source.width, MAX_IMAGE_EDGE / source.height)
    width = max(64, round(source.width * scale / 64) * 64)
    height = max(64, round(source.height * scale / 64) * 64)
    return source.resize((width, height), Image.Resampling.LANCZOS)


def _generate(prompt: str, size: str, source_bytes: bytes | None) -> bytes:
    text_pipeline, image_pipeline = _pipelines()
    with _generation_lock, torch.inference_mode():
        if source_bytes is None:
            width, height = IMAGE_SIZES[size]
            result = text_pipeline(
                prompt=prompt,
                negative_prompt="",
                prior_guidance_scale=1.0,
                width=width,
                height=height,
                num_inference_steps=30,
            )
        else:
            try:
                with Image.open(BytesIO(source_bytes)) as opened:
                    source_image = _resize_source(opened)
            except (UnidentifiedImageError, OSError) as error:
                raise ValueError("The uploaded file is not a supported image.") from error

            result = image_pipeline(
                prompt=prompt,
                negative_prompt="",
                image=source_image,
                strength=0.8,
                width=source_image.width,
                height=source_image.height,
                num_inference_steps=30,
            )

        output = BytesIO()
        result.images[0].save(output, format="PNG")
        if torch.cuda.is_available():
            torch.cuda.empty_cache()
        return output.getvalue()


app = FastAPI(title="Image Studio Local Model")


@app.get("/health")
def health():
    return {
        "status": "ok",
        "model": MODEL_ID,
        "loaded": _text_pipeline is not None,
        "cuda": torch.cuda.is_available(),
        "gpu": torch.cuda.get_device_name(0) if torch.cuda.is_available() else None,
    }


@app.post("/generate")
async def generate(
    prompt: str = Form(...),
    size: str = Form("square"),
    image: UploadFile | None = File(default=None),
):
    prompt = prompt.strip()
    if not 3 <= len(prompt) <= MAX_PROMPT_LENGTH:
        raise HTTPException(
            status_code=400,
            detail=f"Prompt must be between 3 and {MAX_PROMPT_LENGTH:,} characters.",
        )
    if size not in IMAGE_SIZES:
        raise HTTPException(status_code=400, detail="Choose a supported image size.")

    source_bytes = None
    if image is not None:
        if image.content_type not in {"image/png", "image/jpeg", "image/webp"}:
            raise HTTPException(
                status_code=400,
                detail="Use a PNG, JPEG, or WebP source image.",
            )
        source_bytes = await image.read(MAX_IMAGE_BYTES + 1)
        if len(source_bytes) > MAX_IMAGE_BYTES:
            raise HTTPException(status_code=413, detail="Source images must be smaller than 20 MB.")

    try:
        png_bytes = await run_in_threadpool(_generate, prompt, size, source_bytes)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error
    except Exception as error:
        print(f"Local model request failed: {error}", flush=True)
        raise HTTPException(
            status_code=500,
            detail="Local image generation failed. Check the model server log.",
        ) from error

    return Response(content=png_bytes, media_type="image/png")
