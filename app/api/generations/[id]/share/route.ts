import { NextResponse } from "next/server";
import { getBearerToken, getSupabaseServerClient } from "@/lib/supabase";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const token = getBearerToken(request);
  if (!token) return NextResponse.json({ error: "Sign in to manage sharing." }, { status: 401 });

  try {
    const { id } = await context.params;
    const { isPublic } = (await request.json()) as { isPublic?: unknown };
    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      return NextResponse.json({ error: "This image could not be found." }, { status: 404 });
    }
    if (typeof isPublic !== "boolean") {
      return NextResponse.json({ error: "Choose whether this image should be shared." }, { status: 400 });
    }
    if (isPublic && !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return NextResponse.json({ error: "Add SUPABASE_SERVICE_ROLE_KEY to enable public share links." }, { status: 503 });
    }

    const supabase = getSupabaseServerClient(token);
    const { data: userData, error: authError } = await supabase.auth.getUser(token);
    if (authError || !userData.user) {
      return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401 });
    }

    const { data, error } = await supabase
      .from("generations")
      .update({ is_public: isPublic })
      .eq("id", id)
      .eq("owner_id", userData.user.id)
      .select("id,is_public,share_token")
      .single();
    if (error) {
      console.error("Could not update sharing:", error.message);
      return NextResponse.json({ error: "Could not update sharing for this image." }, { status: 500 });
    }

    const shareUrl = isPublic
      ? new URL(`/share/${data.share_token}`, request.url).toString()
      : null;
    return NextResponse.json({ isPublic: data.is_public, shareUrl });
  } catch (error) {
    console.error("Share request failed:", error);
    return NextResponse.json({ error: "Could not update sharing for this image." }, { status: 500 });
  }
}
