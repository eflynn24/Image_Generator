import { NextResponse } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase";

export const runtime = "nodejs";

export async function POST() {
  try {
    const admin = getSupabaseAdminClient();
    const guestId = crypto.randomUUID();
    const guestPassword = crypto.randomUUID() + crypto.randomUUID();
    const guestEmail = `guest-${guestId}@guest.image-studio.local`;

    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email: guestEmail,
      password: guestPassword,
      email_confirm: true,
    });
    if (createError || !created.user) {
      console.error("Could not create guest account:", createError?.message);
      return NextResponse.json(
        { error: "Could not start a guest session. Check the Supabase service-role configuration." },
        { status: 500 },
      );
    }

    const { data: signedIn, error: signInError } = await admin.auth.signInWithPassword({
      email: guestEmail,
      password: guestPassword,
    });
    if (signInError || !signedIn.session) {
      console.error("Could not sign in guest account:", signInError?.message);
      return NextResponse.json(
        { error: "Guest account was created but could not be opened." },
        { status: 500 },
      );
    }

    return NextResponse.json({ session: signedIn.session });
  } catch (error) {
    console.error("Guest session request failed:", error);
    return NextResponse.json(
      { error: "Guest sessions are not configured correctly." },
      { status: 500 },
    );
  }
}
