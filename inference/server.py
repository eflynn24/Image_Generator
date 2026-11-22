from __future__ import annotations

from io import BytesIO
from threading import Lock

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import Response
from PIL import Image, UnidentifiedImageError
import torch
from diffusers import (
    AutoPipelineForImage2Image,
    AutoPipelineForInpainting,
    AutoPipelineForText2Image,
)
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
_inpaint_pipeline = None
_load_lock = Lock()
_generation_lock = Lock()


def _pipelines():
    global _text_pipeline, _image_pipeline, _inpaint_pipeline
    if _text_pipeline is not None and _image_pipeline is not None:
        return _text_pipeline, _image_pipeline, _inpaint_pipeline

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
        if hasattr(text_pipeline, "vae"):
            text_pipeline.vae.enable_slicing()
        _text_pipeline = text_pipeline
        _image_pipeline = image_pipeline
        print("Local image model is ready.", flush=True)
        return _text_pipeline, _image_pipeline, _inpaint_pipeline


def _resize_source(source: Image.Image) -> Image.Image:
    source = source.convert("RGB")
    scale = min(MAX_IMAGE_EDGE / source.width, MAX_IMAGE_EDGE / source.height)
    width = max(64, round(source.width * scale / 64) * 64)
    height = max(64, round(source.height * scale / 64) * 64)
    return source.resize((width, height), Image.Resampling.LANCZOS)


def _make_grid(images: list[Image.Image]) -> bytes:
    if len(images) == 1:
        grid = images[0]
    else:
        width = max(image.width for image in images)
        height = max(image.height for image in images)
        columns = 2 if len(images) > 1 else 1
        rows = (len(images) + columns - 1) // columns
        grid = Image.new("RGB", (columns * width, rows * height), "white")
        for index, image in enumerate(images):
            grid.paste(image, ((index % columns) * width, (index // columns) * height))
    output = BytesIO()
    grid.save(output, format="PNG")
    return output.getvalue()


def _get_inpaint_pipeline():
    global _inpaint_pipeline
    if _inpaint_pipeline is not None:
        return _inpaint_pipeline
    with _load_lock:
        if _inpaint_pipeline is not None:
            return _inpaint_pipeline
        print("Loading Kandinsky 2.2 inpainting pipeline...", flush=True)
        pipeline = AutoPipelineForInpainting.from_pretrained(
            "kandinsky-community/kandinsky-2-2-decoder-inpaint",
            torch_dtype=torch.float16,
            use_safetensors=True,
        )
        pipeline.enable_model_cpu_offload()
        if hasattr(pipeline, "vae"):
            pipeline.vae.enable_slicing()
        _inpaint_pipeline = pipeline
        return pipeline


def _generate(
    prompt: str,
    negative_prompt: str,
    size: str,
    source_bytes: bytes | None,
    mask_bytes: bytes | None,
    steps: int,
    guidance: float,
    strength: float,
    seed: int | None,
    variant_count: int,
) -> bytes:
    text_pipeline, image_pipeline, _ = _pipelines()
    with _generation_lock, torch.inference_mode():
        generator = torch.Generator(device="cuda")
        if seed is not None:
            generator.manual_seed(seed)

        if source_bytes is None:
            width, height = IMAGE_SIZES[size]
            result = text_pipeline(
                prompt=prompt,
                negative_prompt=negative_prompt,
                prior_guidance_scale=guidance,
                width=width,
                height=height,
                num_inference_steps=steps,
                num_images_per_prompt=variant_count,
                generator=generator,
            )
        elif mask_bytes is not None:
            try:
                with Image.open(BytesIO(source_bytes)) as opened:
                    source_image = _resize_source(opened)
                with Image.open(BytesIO(mask_bytes)) as opened:
                    mask_image = _resize_source(opened).convert("L")
            except (UnidentifiedImageError, OSError) as error:
                raise ValueError("The uploaded file or mask is not supported.") from error

            inpaint_pipeline = _get_inpaint_pipeline()
            result = inpaint_pipeline(
                prompt=prompt,
                negative_prompt=negative_prompt,
                image=source_image,
                mask_image=mask_image,
                strength=strength,
                guidance_scale=guidance,
                width=source_image.width,
                height=source_image.height,
                num_inference_steps=steps,
                num_images_per_prompt=variant_count,
                generator=generator,
            )
        else:
            try:
                with Image.open(BytesIO(source_bytes)) as opened:
                    source_image = _resize_source(opened)
            except (UnidentifiedImageError, OSError) as error:
                raise ValueError("The uploaded file is not a supported image.") from error

            result = image_pipeline(
                prompt=prompt,
                negative_prompt=negative_prompt,
                image=source_image,
                strength=strength,
                guidance_scale=guidance,
                width=source_image.width,
                height=source_image.height,
                num_inference_steps=steps,
                num_images_per_prompt=variant_count,
                generator=generator,
            )
        if torch.cuda.is_available():
            torch.cuda.empty_cache()
        return _make_grid(result.images)


app = FastAPI(title="Image Studio Local Model")


@app.get("/health")
def health():
    return {
        "status": "ok",
        "model": MODEL_ID,
        "loaded": _text_pipeline is not None,
        "inpainting_loaded": _inpaint_pipeline is not None,
        "cuda": torch.cuda.is_available(),
        "gpu": torch.cuda.get_device_name(0) if torch.cuda.is_available() else None,
    }


@app.post("/generate")
async def generate(
    prompt: str = Form(...),
    negative_prompt: str = Form(""),
    size: str = Form("square"),
    image: UploadFile | None = File(default=None),
    mask: UploadFile | None = File(default=None),
    steps: int = Form(30),
    guidance: float = Form(1.0),
    strength: float = Form(0.8),
    seed: int | None = Form(None),
    variant_count: int = Form(1),
):
    prompt = prompt.strip()
    if not 3 <= len(prompt) <= MAX_PROMPT_LENGTH:
        raise HTTPException(
            status_code=400,
            detail=f"Prompt must be between 3 and {MAX_PROMPT_LENGTH:,} characters.",
        )
    if size not in IMAGE_SIZES:
        raise HTTPException(status_code=400, detail="Choose a supported image size.")
    if not 20 <= steps <= 50:
        raise HTTPException(status_code=400, detail="Steps must be between 20 and 50.")
    if not 1 <= guidance <= 10:
        raise HTTPException(status_code=400, detail="Guidance must be between 1 and 10.")
    if not 0.1 <= strength <= 1:
        raise HTTPException(status_code=400, detail="Strength must be between 0.1 and 1.")
    if not 1 <= variant_count <= 4:
        raise HTTPException(status_code=400, detail="Choose between 1 and 4 variants.")
    if seed is not None and not 0 <= seed <= 4294967295:
        raise HTTPException(status_code=400, detail="Seed must be between 0 and 4294967295.")

    source_bytes = None
    mask_bytes = None
    if image is not None:
        if image.content_type not in {"image/png", "image/jpeg", "image/webp"}:
            raise HTTPException(
                status_code=400,
                detail="Use a PNG, JPEG, or WebP source image.",
            )
        source_bytes = await image.read(MAX_IMAGE_BYTES + 1)
        if len(source_bytes) > MAX_IMAGE_BYTES:
            raise HTTPException(status_code=413, detail="Source images must be smaller than 20 MB.")
    if mask is not None:
        if mask.content_type not in {"image/png", "image/jpeg", "image/webp"}:
            raise HTTPException(status_code=400, detail="Use a PNG, JPEG, or WebP mask.")
        mask_bytes = await mask.read(MAX_IMAGE_BYTES + 1)
        if len(mask_bytes) > MAX_IMAGE_BYTES:
            raise HTTPException(status_code=413, detail="Masks must be smaller than 20 MB.")
        if source_bytes is None:
            raise HTTPException(status_code=400, detail="A source image is required for mask editing.")

    try:
        png_bytes = await run_in_threadpool(
            _generate,
            prompt,
            negative_prompt.strip()[:1000],
            size,
            source_bytes,
            mask_bytes,
            steps,
            guidance,
            strength,
            seed,
            variant_count,
        )
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error
    except Exception as error:
        print(f"Local model request failed: {error}", flush=True)
        raise HTTPException(
            status_code=500,
            detail="Local image generation failed. Check the model server log.",
        ) from error

    return Response(content=png_bytes, media_type="image/png")
