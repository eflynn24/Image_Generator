# Image Studio

A local image-generation app with user accounts, prompt-based image edits, a private gallery, and opt-in share links. Image inference runs on your NVIDIA GPU using [Kandinsky 2.2](https://huggingface.co/kandinsky-community/kandinsky-2-2-decoder), licensed under Apache 2.0. No external image-generation API key or per-image model API is used.

## Requirements

- Docker Engine with Docker Compose v2, or Docker Desktop using Linux containers
- NVIDIA GPU with a current driver
- NVIDIA Container Toolkit configured for Docker on Linux; on Windows, Docker Desktop GPU access through WSL2
- A Supabase project for accounts, metadata, and private image storage

The containers include the web and model runtime, so host Node.js and Python are not needed for the Docker setup. The project runs Kandinsky 2.2 for image generation; it is not an ACE-Step service.

## Docker install

1. Install Docker and confirm `docker compose version` works.
2. Configure NVIDIA GPU access for Docker. On Linux, install the NVIDIA Container Toolkit and configure the Docker runtime. On Windows, use Docker Desktop with WSL2 GPU support and Linux containers.
3. Clone the repository and open a terminal in the project directory. On Windows, use a WSL2 or Git Bash terminal for the shell commands below.
4. Create a Supabase project. Copy `.env.example` to `.env.local` and add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`. Keep the service-role key private.
5. Run `supabase/schema.sql` in the Supabase SQL editor and enable email/password sign-in.
6. Make the scripts executable if needed, then build and start the app:

   ```bash
   chmod +x install.sh run.sh
   ./install.sh
   ./run.sh
   ```

   Alternatively, run them with `bash ./install.sh` and `bash ./run.sh`.
7. Open `http://127.0.0.1:3000`.

`install.sh` checks Docker Compose and GPU access, then builds the web and Kandinsky inference containers. `run.sh` starts them in the background. The web app is available on port `3000`; the local inference API is on port `8765`.

Use `docker compose --env-file .env.local logs --follow` to view logs and `docker compose --env-file .env.local down` to stop the services. Model weights are cached in the `huggingface-models` Docker volume. The first generation downloads roughly 16 GB from Hugging Face and may take several minutes.

Text-to-image output is up to 768px; edits preserve the source aspect ratio and resize to fit. Compute, electricity, disk use, and any Supabase usage beyond its free tier remain your responsibility.

The app's **Add image** flow supports whole-image prompt edits and brush-mask inpainting. Advanced controls provide negative prompts, seeds, inference steps, prompt guidance, edit strength, and 1–4 variants. Run the latest `supabase/schema.sql` when updating an existing database to enable generation-settings persistence.

## Development without Docker

For local development outside containers, install Node.js 20.9+, Python 3.11+, and a working NVIDIA driver. On Windows run `npm install`, `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\setup-local.ps1`, configure `.env.local`, then start with `npm run dev:local`. On Linux, `bash scripts/install.sh` installs JavaScript and inference dependencies; then configure `.env.local` and run `npm run dev:local`.

## Model and service

- The local FastAPI inference service is in `inference/server.py`.
- The Next.js API verifies the signed-in user, enforces a 20-generation rolling 24-hour limit, calls the local service, and saves PNGs to a private Supabase bucket.
- The model is loaded lazily on the first generation, then reused for later requests.
- Use `npm run dev:web` and `npm run dev:model` separately if you prefer two terminals.
- `npm run build` and `npm run typecheck` validate the web app.

## Before a commercial launch

Review the model card and applicable license terms, Supabase's current plan limits, and your content policy. Add public-content reporting/review, account and IP abuse controls, billing/cost monitoring for storage, and a deletion/export workflow. The per-account model limit is a starter guardrail, not a substitute for production abuse prevention.