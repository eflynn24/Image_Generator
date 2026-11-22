import { NextResponse } from "next/server";
import { getBearerToken, getSupabaseServerClient } from "@/lib/supabase";

export const runtime = "nodejs";

const modelId = "kandinsky-community/kandinsky-2-2-decoder";
const allowedModels = new Set([modelId]);
const allowedSizes = new Set(["square", "landscape", "portrait"]);
const allowedImageTypes = new Set(["image/png", "image/jpeg", "image/webp"]);
const maxUploadBytes = 20 * 1024 * 1024;

function errorResponse(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

async function markFailed(
  supabase: ReturnType<typeof getSupabaseServerClient>,
  generationId: string,
  message: string,
) {
  const { error } = await supabase
    .from("generations")
    .update({ status: "failed", error_message: message.slice(0, 500) })
    .eq("id", generationId);
  if (error) console.error("Could not mark generation as failed:", error.message);
}

export async function GET(request: Request) {
  const token = getBearerToken(request);
  if (!token) return errorResponse("Sign in to view your gallery.", 401);

  try {
    const supabase = getSupabaseServerClient(token);
    const { data: userData, error: authError } = await supabase.auth.getUser(token);
    if (authError || !userData.user) return errorResponse("Your session has expired. Sign in again.", 401);

    const { data, error } = await supabase
      .from("generations")
      .select("id,prompt,model,image_path,status,error_message,is_public,share_token,parent_generation_id,created_at")
      .eq("owner_id", userData.user.id)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) {
      console.error("Could not load gallery:", error.message);
      return errorResponse("Could not load your gallery.", 500);
    }

    const generations = await Promise.all(
      data.map(async (generation) => {
        if (!generation.image_path) return { ...generation, imageUrl: null };
        const { data: signedImage, error: signedUrlError } = await supabase.storage
          .from("generated-images")
          .createSignedUrl(generation.image_path, 60 * 60);
        if (signedUrlError) {
          console.error("Could not sign gallery image:", signedUrlError.message);
          return { ...generation, imageUrl: null };
        }
        return { ...generation, imageUrl: signedImage.signedUrl };
      }),
    );

    return NextResponse.json({ generations });
  } catch (error) {
    console.error("Gallery request failed:", error);
    return errorResponse("Gallery service is not configured correctly.", 500);
  }
}

export async function POST(request: Request) {
  const token = getBearerToken(request);
  if (!token) return errorResponse("Sign in before generating an image.", 401);
  let supabase: ReturnType<typeof getSupabaseServerClient> | null = null;
  let generationId: string | null = null;
  try {
    supabase = getSupabaseServerClient(token);
    const { data: userData, error: authError } = await supabase.auth.getUser(token);
    if (authError || !userData.user) return errorResponse("Your session has expired. Sign in again.", 401);

    const form = await request.formData();
    const prompt = String(form.get("prompt") ?? "").trim();
    const size = String(form.get("size") ?? "square");
    const requestedModel = String(form.get("model") ?? modelId);
    const negativePrompt = String(form.get("negativePrompt") ?? "").trim().slice(0, 1000);
    const steps = Number(form.get("steps") ?? 30);
    const guidance = Number(form.get("guidance") ?? 1);
    const strength = Number(form.get("strength") ?? 0.8);
    const seedValue = String(form.get("seed") ?? "").trim();
    const seed = seedValue ? Number(seedValue) : null;
    const variantCount = Number(form.get("variantCount") ?? 1);
    const source = form.get("image");
    const mask = form.get("mask");
    const sourceGenerationId = String(form.get("sourceGenerationId") ?? "").trim() || null;
    const parentId = sourceGenerationId;

    if (prompt.length < 3 || prompt.length > 4000) {
      return errorResponse("Prompt must be between 3 and 4,000 characters.", 400);
    }
    if (!allowedSizes.has(size)) return errorResponse("Choose a supported image size.", 400);
    if (!allowedModels.has(requestedModel)) return errorResponse("Choose a supported image model.", 400);
    if (!Number.isInteger(steps) || steps < 20 || steps > 50) return errorResponse("Steps must be between 20 and 50.", 400);
    if (!Number.isFinite(guidance) || guidance < 1 || guidance > 10) return errorResponse("Guidance must be between 1 and 10.", 400);
    if (!Number.isFinite(strength) || strength < 0.1 || strength > 1) return errorResponse("Strength must be between 0.1 and 1.", 400);
    if (seed !== null && (!Number.isInteger(seed) || seed < 0 || seed > 4294967295)) return errorResponse("Seed must be between 0 and 4294967295.", 400);
    if (!Number.isInteger(variantCount) || variantCount < 1 || variantCount > 4) return errorResponse("Choose between 1 and 4 variants.", 400);
    if (source && !(source instanceof File)) return errorResponse("The source image is invalid.", 400);
    if (source instanceof File && sourceGenerationId) {
      return errorResponse("Choose either an uploaded source or a gallery image, not both.", 400);
    }
    if (source instanceof File && source.size > maxUploadBytes) {
      return errorResponse("Source images must be smaller than 20 MB.", 413);
    }
    if (source instanceof File && !allowedImageTypes.has(source.type)) {
      return errorResponse("Use a PNG, JPEG, or WebP source image.", 400);
    }
    if (mask && !(mask instanceof File)) return errorResponse("The mask image is invalid.", 400);
    if (mask instanceof File && !allowedImageTypes.has(mask.type)) {
      return errorResponse("Use a PNG, JPEG, or WebP mask.", 400);
    }
    if (mask instanceof File && mask.size > maxUploadBytes) {
      return errorResponse("Masks must be smaller than 20 MB.", 413);
    }
    if (mask instanceof File && !(source instanceof File || sourceGenerationId)) {
      return errorResponse("A source image is required for mask editing.", 400);
    }

    let sourceImage: File | Blob | null = source instanceof File ? source : null;
    if (sourceGenerationId) {
      const { data: parent, error: parentError } = await supabase
        .from("generations")
        .select("id,image_path,status")
        .eq("id", sourceGenerationId)
        .eq("owner_id", userData.user.id)
        .eq("status", "succeeded")
        .single();
      if (parentError || !parent?.image_path) {
        return errorResponse("The selected source image could not be found in your gallery.", 404);
      }

      const { data: downloadedImage, error: downloadError } = await supabase.storage
        .from("generated-images")
        .download(parent.image_path);
      if (downloadError || !downloadedImage) {
        console.error("Could not load source image:", downloadError?.message);
        return errorResponse("The selected source image could not be loaded.", 500);
      }
      sourceImage = downloadedImage;
    }

    generationId = crypto.randomUUID();
    const settings = {
      negativePrompt,
      steps,
      guidance,
      strength,
      seed,
      variantCount,
      size,
      mode: mask instanceof File ? "inpaint" : sourceImage ? "img2img" : "text2img",
    };
    let insertError = (await supabase.rpc("create_generation", {
      p_id: generationId,
      p_prompt: prompt,
      p_model: requestedModel,
      p_parent_generation_id: parentId,
      p_settings: settings,
    })).error;
    if (insertError?.message.includes("Could not find the function")) {
      insertError = (await supabase.rpc("create_generation", {
        p_id: generationId,
        p_prompt: prompt,
        p_model: requestedModel,
        p_parent_generation_id: parentId,
      })).error;
    }
    if (insertError) {
      if (insertError.message.includes("20 generations per 24 hours")) {
        return errorResponse(insertError.message, 429);
      }
      console.error("Could not create generation record:", insertError.message);
      return errorResponse(`Could not start this generation: ${insertError.message}`, 500);
    }

    const inferenceForm = new FormData();
    inferenceForm.set("prompt", prompt);
    inferenceForm.set("size", size);
    inferenceForm.set("negativePrompt", negativePrompt);
    inferenceForm.set("steps", String(steps));
    inferenceForm.set("guidance", String(guidance));
    inferenceForm.set("strength", String(strength));
    inferenceForm.set("variantCount", String(variantCount));
    if (seed !== null) inferenceForm.set("seed", String(seed));

    const isEdit = sourceImage !== null;
    if (isEdit) {
      const fileName = source instanceof File ? source.name || "source.png" : "source.png";
      if (sourceImage) inferenceForm.set("image", sourceImage, fileName);
    }
    if (mask instanceof File) {
      inferenceForm.set("mask", mask, "mask.png");
    }

    const inferenceUrl = (
      process.env.LOCAL_IMAGE_SERVICE_URL ?? "http://127.0.0.1:8765"
    ).replace(/\/+$/, "");
    const inferenceResponse = await fetch(`${inferenceUrl}/generate`, {
        method: "POST",
        body: inferenceForm,
        signal: AbortSignal.timeout(1_800_000),
      });

    if (!inferenceResponse.ok) {
      const errorBody = await inferenceResponse.json().catch(() => null);
      const inferenceMessage =
        errorBody?.detail || `Local model service returned status ${inferenceResponse.status}.`;
      await markFailed(supabase, generationId, String(inferenceMessage));
      return errorResponse(
        String(inferenceMessage),
        inferenceResponse.status === 429 ? 429 : 502,
      );
    }

    const generatedBytes = new Uint8Array(await inferenceResponse.arrayBuffer());
    if (generatedBytes.byteLength === 0 || inferenceResponse.headers.get("content-type") !== "image/png") {
      await markFailed(supabase, generationId, "The local model service returned an invalid image.");
      return errorResponse("The local model service returned an invalid image.", 502);
    }

    const storagePath = `${userData.user.id}/${generationId}.png`;
    const { error: storageError } = await supabase.storage
      .from("generated-images")
      .upload(storagePath, generatedBytes, { contentType: "image/png", upsert: false });
    if (storageError) {
      console.error("Could not save generated image:", storageError.message);
      await markFailed(supabase, generationId, "Could not save the generated image.");
      return errorResponse("Image was generated but could not be saved. Please try again.", 500);
    }

    const { data: generation, error: updateError } = await supabase
      .from("generations")
      .update({ status: "succeeded", image_path: storagePath })
      .eq("id", generationId)
      .select("id,prompt,model,image_path,status,is_public,share_token,parent_generation_id,created_at")
      .single();
    if (updateError) {
      console.error("Could not finalize generation:", updateError.message);
      return errorResponse("Image was saved, but its gallery record could not be updated.", 500);
    }

    const { data: signedImage, error: signedUrlError } = await supabase.storage
      .from("generated-images")
      .createSignedUrl(storagePath, 60 * 60);
    if (signedUrlError) {
      console.error("Could not create image URL:", signedUrlError.message);
      return errorResponse("Image was saved, but could not be displayed.", 500);
    }

    return NextResponse.json({ generation, imageUrl: signedImage.signedUrl });
  } catch (error) {
    console.error("Generation request failed:", error);
    if (generationId && supabase) {
      const message = error instanceof Error ? error.message : "The generation request failed.";
      await markFailed(supabase, generationId, message);
    }
    if (error instanceof Error && error.message.includes("fetch failed")) {
      return errorResponse(
        "Local image model is not running. Start it with npm run dev:local and try again.",
        503,
      );
    }
    const message = error instanceof Error ? error.message : "The generation request failed.";
    return errorResponse(message, 500);
  }
}
