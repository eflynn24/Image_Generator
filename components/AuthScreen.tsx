"use client";

import { ArrowRight, LockKeyhole, Sparkles } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { FormEvent } from "react";

type Props = {
  supabase: SupabaseClient | null;
  authMode: "signin" | "signup";
  authEmail: string;
  authPassword: string;
  authMessage: string;
  authBusy: boolean;
  guestBusy: boolean;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onModeChange: (mode: "signin" | "signup") => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onGuest: () => void;
};

export function AuthScreen(props: Props) {
  const { authMode } = props;
  return (
    <main className="auth-screen">
      <div className="auth-art">
        <div className="auth-orb auth-orb-one" /><div className="auth-orb auth-orb-two" />
        <div className="auth-art-copy">
          <span className="eyebrow">AN IDEA, A WORLD OF POSSIBILITIES</span>
          <h1>Imagine it.<br /><em>Then make it.</em></h1>
          <p>A little studio for the things you haven’t seen yet.</p>
        </div>
        <div className="auth-art-footer"><Sparkles size={15} /> Made for your next big idea</div>
      </div>
      <section className="auth-panel">
        <a className="brand" href="/"><span className="brand-mark"><Sparkles size={17} /></span> Image Studio</a>
        <div className="auth-form-wrap">
          <span className="eyebrow">{authMode === "signin" ? "WELCOME BACK" : "GET STARTED"}</span>
          <h2>{authMode === "signin" ? "Sign in to your studio" : "Create your account"}</h2>
          <p className="muted">Your ideas and images, all in one place.</p>
          <form className="auth-form" onSubmit={props.onSubmit}>
            <label>Email address<input type="email" autoComplete="email" value={props.authEmail} onChange={(event) => props.onEmailChange(event.target.value)} required /></label>
            <label>Password<input type="password" autoComplete={authMode === "signin" ? "current-password" : "new-password"} minLength={8} value={props.authPassword} onChange={(event) => props.onPasswordChange(event.target.value)} required /></label>
            {props.authMessage && <p className="inline-message" role="alert">{props.authMessage}</p>}
            <button className="primary-button full-button" type="submit" disabled={!props.supabase || props.authBusy}>
              {props.authBusy ? "One moment…" : authMode === "signin" ? "Sign in" : "Create account"} <ArrowRight size={16} />
            </button>
          </form>
          {authMode === "signin" && (
            <>
              <div className="auth-divider"><span>or</span></div>
              <button className="guest-button full-button" type="button" onClick={props.onGuest} disabled={!props.supabase || props.guestBusy || props.authBusy}>
                {props.guestBusy ? "Starting guest session…" : "Continue as guest"}
              </button>
            </>
          )}
          <p className="auth-switch">
            {authMode === "signin" ? "New around here?" : "Already have an account?"}{" "}
            <button type="button" onClick={() => props.onModeChange(authMode === "signin" ? "signup" : "signin")}>
              {authMode === "signin" ? "Create an account" : "Sign in"}
            </button>
          </p>
        </div>
        <p className="auth-privacy"><LockKeyhole size={13} /> Your gallery is private until you choose to share.</p>
      </section>
    </main>
  );
}
