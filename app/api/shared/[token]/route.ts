import { NextResponse } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase";

export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string }> },
) {
  const { token } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(token)) {
    return NextResponse.json({ error: "This share link is invalid or has been disabled." }, { status: 404 });
  }

  try {
    const supabase = getSupabaseAdminClient();
    const { data, error } = await supabase
      .from("generations")
      .select("owner_id,prompt,model,image_path,created_at")
      .eq("share_token", token)
      .eq("is_public", true)
      .eq("status", "succeeded")
      .single();
    if (error || !data || !data.image_path.startsWith(`${data.owner_id}/`)) {
      return NextResponse.json({ error: "This share link is invalid or has been disabled." }, { status: 404 });
    }

    const { data: signedImage, error: signedUrlError } = await supabase.storage
      .from("generated-images")
      .createSignedUrl(data.image_path, 10 * 60);
    if (signedUrlError) {
      console.error("Could not sign shared image:", signedUrlError.message);
      return NextResponse.json({ error: "This image is temporarily unavailable." }, { status: 500 });
    }

    return NextResponse.json({
      prompt: data.prompt,
      model: data.model,
      createdAt: data.created_at,
      imageUrl: signedImage.signedUrl,
    });
  } catch (error) {
    console.error("Public share request failed:", error);
    return NextResponse.json({ error: "Public sharing is not configured correctly." }, { status: 503 });
  }
}
