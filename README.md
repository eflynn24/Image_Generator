# Image Studio

A local image-generation app with user accounts, prompt-based image edits, a private gallery, and opt-in share links. Image inference runs on your NVIDIA GPU using [Kandinsky 2.2](https://huggingface.co/kandinsky-community/kandinsky-2-2-decoder), licensed under Apache 2.0. No OpenAI key or per-image model API is used.

## Requirements

- Node.js 20.9 or newer
- Python 3.11 or newer
- NVIDIA GPU with a current driver; this project is configured for CUDA 12.8
- A Supabase project for accounts, metadata, and private image storage

The model runs locally; compute, electricity, disk use, and any Supabase usage beyond its free tier are still your responsibility. The first generation downloads roughly 16 GB of model weights from Hugging Face and may take several minutes. Text-to-image output is up to 768px; edits preserve the source aspect ratio and resize to fit.

## One-time setup

1. Install Node.js and Python, then open a fresh terminal.
2. Run `npm install`.
3. Run `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\setup-local.ps1`. The process-only bypass avoids changing machine policy. It creates `.venv` and installs CUDA-enabled PyTorch and inference dependencies, including the Hugging Face model-download client. Model weights download the first time you generate.
4. Create a Supabase project. Copy `.env.example` to `.env.local` and fill in `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`. Keep the service role key server-only.
5. Run `supabase/schema.sql` in the Supabase SQL editor and enable email/password sign-in.
6. Launch the model service and web app together with `npm run dev:local`.
7. Open `http://127.0.0.1:3000`.

### Linux (NVIDIA GPU)

Install Node.js 20.9+, Python 3.11+, and a working NVIDIA driver, then run:

```bash
bash scripts/install.sh
```

The script installs the locked JavaScript dependencies, CUDA-enabled PyTorch, and the Python inference dependencies. It creates `.env.local` from `.env.example` if needed; add your Supabase credentials before running `npm run dev:local`. The first image generation downloads about 16 GB of model weights.

The app's **Add image** flow uses prompt-based image-to-image editing. Edits use stronger prompt guidance to better follow requested transformations; substantial changes may alter more details from the source image. Brush-mask inpainting is not included in this local model path.

## Model and service

- The local FastAPI inference service is in `inference/server.py`.
- The Next.js API verifies the signed-in user, enforces a 20-generation rolling 24-hour limit, calls the local service, and saves PNGs to a private Supabase bucket.
- The model is loaded lazily on the first generation, then reused for later requests.
- Use `npm run dev:web` and `npm run dev:model` separately only if you prefer two terminals.
- `npm run build`, `npm run typecheck`, and `npm audit` validate the web app.

## Before a commercial launch

Review the model card and applicable license terms, Supabase's current plan limits, and your content policy. Add public-content reporting/review, account and IP abuse controls, billing/cost monitoring for storage, and a deletion/export workflow. The per-account model limit is a starter guardrail, not a substitute for production abuse prevention.
