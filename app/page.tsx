"use client";

import {
  AlertCircle,
  ArrowDownToLine,
  ArrowRight,
  Check,
  ChevronDown,
  Clock3,
  Copy,
  Globe2,
  ImagePlus,
  LockKeyhole,
  LogOut,
  Plus,
  Share2,
  Sparkles,
  Upload,
  WandSparkles,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { getSupabaseClient } from "@/lib/supabase";

type Generation = {
  id: string;
  prompt: string;
  model: string;
  image_path: string | null;
  imageUrl: string | null;
  status: "running" | "succeeded" | "failed";
  error_message?: string | null;
  is_public: boolean;
  share_token: string;
  parent_generation_id: string | null;
  created_at: string;
};

const models = [
  {
    id: "kandinsky-community/kandinsky-2-2-decoder",
    name: "Kandinsky 2.2",
    description: "Local · Apache 2.0",
  },
];

const examples = [
  "A tiny greenhouse on the moon, cinematic and dreamlike",
  "A sunlit still life of peaches and wildflowers",
  "A friendly robot exploring an overgrown library",
];

export default function Home() {
  const [supabase, setSupabase] = useState<ReturnType<typeof getSupabaseClient>>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authMessage, setAuthMessage] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [guestBusy, setGuestBusy] = useState(false);
  const [page, setPage] = useState<"create" | "library">("create");
  const [gallery, setGallery] = useState<Generation[]>([]);
  const [prompt, setPrompt] = useState("");
  const [model, setModel] = useState(models[0].id);
  const [size, setSize] = useState("square");
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourceGenerationId, setSourceGenerationId] = useState<string | null>(null);
  const [sourcePreview, setSourcePreview] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [generationError, setGenerationError] = useState("");
  const [activeResult, setActiveResult] = useState<Generation | null>(null);
  const [activeImageUrl, setActiveImageUrl] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadGallery = useCallback(async (currentSession: Session) => {
    const response = await fetch("/api/generations", {
      headers: { Authorization: `Bearer ${currentSession.access_token}` },
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || "Could not load your gallery.");
    setGallery(body.generations as Generation[]);
    setGenerationError("");
  }, []);

  useEffect(() => {
    const client = getSupabaseClient();
    setSupabase(client);
    if (!client) return;

    client.auth.getSession().then(({ data, error }) => {
      if (error) setAuthMessage(error.message);
      setSession(data.session);
      setUser(data.session?.user ?? null);
      if (data.session) {
        loadGallery(data.session).catch((reason: unknown) => {
          setGenerationError(reason instanceof Error ? reason.message : "Could not load your gallery.");
        });
      }
    });

    const { data: listener } = client.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      if (nextSession) {
        loadGallery(nextSession).catch((reason: unknown) => {
          setGenerationError(reason instanceof Error ? reason.message : "Could not load your gallery.");
        });
      } else {
        setGallery([]);
      }
    });
    return () => listener.subscription.unsubscribe();
  }, [loadGallery]);

  async function submitAuth(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    setAuthBusy(true);
    setAuthMessage("");
    const result = authMode === "signin"
      ? await supabase.auth.signInWithPassword({ email: authEmail, password: authPassword })
      : await supabase.auth.signUp({ email: authEmail, password: authPassword });
    setAuthBusy(false);
    if (result.error) {
      setAuthMessage(result.error.message);
      return;
    }
    if (authMode === "signup" && !result.data.session) {
      setAuthMessage("Check your email to confirm your account, then sign in.");
      return;
    }
    setAuthMessage("");
  }

  async function signOut() {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) setAuthMessage(error.message);
  }

  async function continueAsGuest() {
    if (!supabase) return;
    setGuestBusy(true);
    setAuthMessage("");
    const response = await fetch("/api/auth/guest", { method: "POST" });
    const body = await response.json().catch(() => null);
    setGuestBusy(false);
    if (!response.ok) {
      setAuthMessage(body?.error || "Could not start a guest session.");
      return;
    }
    if (!body?.session) {
      setAuthMessage("The guest session was not created.");
      return;
    }
    const { error } = await supabase.auth.setSession({
      access_token: body.session.access_token,
      refresh_token: body.session.refresh_token,
    });
    if (error) {
      setAuthMessage(error.message);
    }
  }

  function chooseFile(file: File | undefined) {
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setGenerationError("Choose a PNG, JPEG, or WebP image to edit.");
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setGenerationError("Source images must be smaller than 20 MB.");
      return;
    }
    if (sourcePreview?.startsWith("blob:")) URL.revokeObjectURL(sourcePreview);
    setSourceFile(file);
    setSourceGenerationId(null);
    setSourcePreview(URL.createObjectURL(file));
    setGenerationError("");
  }

  function clearSource() {
    if (sourcePreview?.startsWith("blob:")) URL.revokeObjectURL(sourcePreview);
    setSourceFile(null);
    setSourceGenerationId(null);
    setSourcePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function editGalleryImage(item: Generation) {
    if (!item.imageUrl) return;
    setSourceFile(null);
    setSourceGenerationId(item.id);
    setSourcePreview(item.imageUrl);
    setPrompt("");
    setPage("create");
    setGenerationError("");
    setActiveResult(null);
  }

  async function generateImage(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session) return;
    setGenerating(true);
    setGenerationError("");
    setActiveResult(null);
    setActiveImageUrl(null);

    const form = new FormData();
    form.set("prompt", prompt);
    form.set("model", model);
    form.set("size", size);
    if (sourceFile) form.set("image", sourceFile);
    if (sourceGenerationId) form.set("sourceGenerationId", sourceGenerationId);

    try {
      const response = await fetch("/api/generations", {
        method: "POST",
        headers: { Authorization: `Bearer ${session.access_token}` },
        body: form,
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Image generation failed.");
      const generation = { ...body.generation, imageUrl: body.imageUrl } as Generation;
      setActiveResult(generation);
      setActiveImageUrl(body.imageUrl as string);
      setGallery((current) => [generation, ...current.filter((item) => item.id !== generation.id)]);
      setPage("create");
    } catch (reason) {
      setGenerationError(reason instanceof Error ? reason.message : "Image generation failed.");
    } finally {
      setGenerating(false);
    }
  }

  async function toggleShare(item: Generation) {
    if (!session) return;
    const nextPublic = !item.is_public;
    try {
      const response = await fetch(`/api/generations/${item.id}/share`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ isPublic: nextPublic }),
      });
      const body = await response.json();
      if (!response.ok) {
        setGenerationError(body.error || "Could not update sharing.");
        return;
      }
      setGallery((current) => current.map((image) =>
        image.id === item.id ? { ...image, is_public: body.isPublic } : image,
      ));
      if (activeResult?.id === item.id) {
        setActiveResult({ ...activeResult, is_public: body.isPublic });
      }
      setGenerationError("");
      if (body.shareUrl) {
        try {
        await navigator.clipboard.writeText(body.shareUrl);
        setCopiedId(item.id);
        window.setTimeout(() => setCopiedId(null), 1800);
        } catch {
          setGenerationError("Image shared, but the link could not be copied. Copy it from the library.");
        }
      }
    } catch (reason) {
      setGenerationError(reason instanceof Error ? reason.message : "Could not update sharing.");
    }
  }

  async function copyShareLink(item: Generation) {
    const url = `${window.location.origin}/share/${item.share_token}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setGenerationError("Could not copy the share link. Check your browser clipboard permissions.");
    }
  }

  const isConfigured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
  const isGuest = Boolean(user?.is_anonymous || user?.email?.startsWith("guest-"));

  if (!isConfigured) {
    return (
      <main className="setup-screen">
        <div className="setup-card">
          <div className="brand"><span className="brand-mark"><Sparkles size={18} /></span> Image Studio</div>
          <div className="setup-icon"><WandSparkles size={24} /></div>
          <span className="eyebrow">YOUR CREATIVE WORKSPACE</span>
          <h1>Make room<br />for imagination.</h1>
          <p>Connect Supabase for accounts and storage, then run the open model locally.</p>
          <div className="setup-steps">
            <span><b>01</b> Copy <code>.env.example</code> to <code>.env.local</code></span>
            <span><b>02</b> Add Supabase URL/anon key and the server-only service role key</span>
            <span><b>03</b> Run <code>supabase/schema.sql</code> in the SQL editor</span>
            <span><b>04</b> Set up the local model (see README), then <code>npm run dev:local</code></span>
          </div>
          <div className="setup-note"><LockKeyhole size={15} /> No model API key or per-image charge.</div>
        </div>
      </main>
    );
  }

  if (!user) {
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
            <form className="auth-form" onSubmit={submitAuth}>
              <label>Email address<input type="email" autoComplete="email" value={authEmail} onChange={(event) => setAuthEmail(event.target.value)} required /></label>
              <label>Password<input type="password" autoComplete={authMode === "signin" ? "current-password" : "new-password"} minLength={8} value={authPassword} onChange={(event) => setAuthPassword(event.target.value)} required /></label>
              {authMessage && <p className="inline-message" role="alert">{authMessage}</p>}
              <button className="primary-button full-button" type="submit" disabled={authBusy}>
                {authBusy ? "One moment…" : authMode === "signin" ? "Sign in" : "Create account"} <ArrowRight size={16} />
              </button>
            </form>
            {authMode === "signin" && (
              <>
                <div className="auth-divider"><span>or</span></div>
                <button className="guest-button full-button" type="button" onClick={continueAsGuest} disabled={guestBusy || authBusy}>
                  {guestBusy ? "Starting guest session…" : "Continue as guest"}
                </button>
              </>
            )}
            <p className="auth-switch">
              {authMode === "signin" ? "New around here?" : "Already have an account?"}{" "}
              <button type="button" onClick={() => { setAuthMode(authMode === "signin" ? "signup" : "signin"); setAuthMessage(""); }}>
                {authMode === "signin" ? "Create an account" : "Sign in"}
              </button>
            </p>
          </div>
          <p className="auth-privacy"><LockKeyhole size={13} /> Your gallery is private until you choose to share.</p>
        </section>
      </main>
    );
  }

  return (
    <main className="studio-shell">
      <aside className="sidebar">
        <a className="brand" href="/" onClick={(event) => { event.preventDefault(); setPage("create"); }}>
          <span className="brand-mark"><Sparkles size={17} /></span><span>Image Studio</span>
        </a>
        <div className="workspace-label">WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          <button className={page === "create" ? "nav-item active" : "nav-item"} onClick={() => setPage("create")}><Plus size={17} /> Create new</button>
          <button className={page === "library" ? "nav-item active" : "nav-item"} onClick={() => setPage("library")}><Clock3 size={17} /> Your library <span className="nav-count">{gallery.length}</span></button>
        </nav>
        <div className="sidebar-bottom">
          <div className="privacy-chip"><LockKeyhole size={14} /><span><b>Your work is private</b><small>Share only what you choose</small></span></div>
          <div className="account-row">
            <div className="avatar">{isGuest ? "G" : (user.email?.[0] ?? "U").toUpperCase()}</div>
            <div className="account-email">{isGuest ? "Guest" : user.email}</div>
            <button className="icon-button subtle" onClick={signOut} aria-label="Sign out" title="Sign out"><LogOut size={16} /></button>
          </div>
        </div>
      </aside>

      <section className="studio-main">
        <header className="topbar">
          <div className="breadcrumb"><span>Studio</span><span className="crumb-slash">/</span><b>{page === "create" ? "Create" : "Your library"}</b></div>
          <div className="topbar-right"><span>Kandinsky 2.2 · local GPU</span><span className="topbar-separator" /><span className="avatar small">{isGuest ? "G" : (user.email?.[0] ?? "U").toUpperCase()}</span></div>
        </header>

        {page === "create" ? (
          <div className="create-page">
            <div className="create-heading">
              <div><span className="eyebrow">YOUR CREATIVE CANVAS</span><h1>What will you imagine?</h1><p>Start with a thought. We’ll help you bring it to life.</p></div>
              <div className="model-pill"><Sparkles size={14} /> Kandinsky 2.2 · local</div>
            </div>

            <form className="generator-card" onSubmit={generateImage}>
              <div className="prompt-heading"><label htmlFor="prompt">Describe your image</label><span>{prompt.length}/4,000</span></div>
              <textarea id="prompt" value={prompt} onChange={(event) => setPrompt(event.target.value.slice(0, 4000))} placeholder={sourcePreview ? "Describe how you want to transform this image…" : "A quiet cabin beside a misty lake at dawn, soft film grain, a warm light glowing through the window…"} minLength={3} maxLength={4000} required />
              {prompt.trim().length < 3 && <p className="prompt-hint">Enter at least 3 characters to enable image generation.</p>}
              <div className="suggestions">
                <span>TRY</span>{examples.map((example) => <button key={example} type="button" onClick={() => setPrompt(example)}>{example}</button>)}
              </div>
              {sourcePreview && (
                <div className="edit-source">
                  <div className="edit-source-heading"><div><ImagePlus size={15} /><b>Editing a source image</b><span>Describe the changes in your prompt; larger changes may alter source details</span></div><button type="button" className="icon-button" aria-label="Remove source image" onClick={clearSource}><X size={16} /></button></div>
                  <img className="edit-preview" src={sourcePreview} alt="Image being edited" />
                </div>
              )}
              <input ref={fileInputRef} className="visually-hidden" type="file" accept="image/*" onChange={(event) => chooseFile(event.target.files?.[0])} />
              <div className="generator-controls">
                <button className="upload-button" type="button" onClick={() => fileInputRef.current?.click()}><Upload size={15} /> Add image</button>
                <span className="control-divider" />
                <label className="select-control"><span>Model</span><select value={model} onChange={(event) => setModel(event.target.value)}>{models.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.description}</option>)}</select><ChevronDown size={14} /></label>
                <label className="select-control size-select"><span>Ratio</span><select value={size} onChange={(event) => setSize(event.target.value)} disabled={Boolean(sourcePreview)}><option value="square">Square</option><option value="landscape">Landscape</option><option value="portrait">Portrait</option></select><ChevronDown size={14} /></label>
                <button className="primary-button generate-button" type="submit" disabled={generating || prompt.trim().length < 3}>
                  {generating ? <><span className="spinner" /> Creating…</> : <><Sparkles size={16} /> Generate image</>}
                </button>
              </div>
            </form>

            {generationError && <div className="error-banner" role="alert"><AlertCircle size={17} />{generationError}</div>}

            {activeResult && activeImageUrl ? (
              <section className="result-section">
                <div className="section-title"><div><span className="eyebrow">FRESH FROM THE STUDIO</span><h2>Your creation</h2></div><span className="result-model">{activeResult.model === models[0].id ? "Kandinsky 2.2 · Local" : activeResult.model}</span></div>
                <div className="result-card">
                  <img src={activeImageUrl} alt={activeResult.prompt} />
                  <div className="result-info"><p>{activeResult.prompt}</p><div className="result-actions">
                    <a className="secondary-button" href={activeImageUrl} download="image-studio.png"><ArrowDownToLine size={15} /> Download</a>
                    <button className="secondary-button" onClick={() => toggleShare(activeResult)}>{activeResult.is_public ? <Globe2 size={15} /> : <Share2 size={15} />}{activeResult.is_public ? "Unshare" : "Share"}</button>
                    {activeResult.is_public && <button className="text-button" onClick={() => copyShareLink(activeResult)}>{copiedId === activeResult.id ? <Check size={14} /> : <Copy size={14} />}{copiedId === activeResult.id ? "Copied" : "Copy link"}</button>}
                  </div></div>
                </div>
              </section>
            ) : !generating ? (
              <section className="inspiration">
                <div className="inspiration-copy"><span className="eyebrow">A LITTLE INSPIRATION</span><h2>Small idea.<br /><em>Big world.</em></h2><p>Try a mood, a place, a tiny detail.<br />There are no wrong first drafts.</p></div>
                <div className="inspiration-art" aria-hidden="true"><div className="art-sun" /><div className="art-moon" /><div className="art-hill art-hill-back" /><div className="art-hill art-hill-front" /><div className="art-window"><span /></div><div className="art-stars">✦　·　✧<br />　·　✦</div></div>
                <div className="inspiration-index"><span>01</span><i /><span>03</span></div>
              </section>
            ) : (
              <section className="generating-state"><div className="generating-art"><Sparkles size={26} /></div><h2>Dreaming up your image…</h2><p>Good things take a little imagination.</p></section>
            )}

            <div className="recent-header"><div><span className="eyebrow">KEEP THE MOMENTUM</span><h2>Recent creations</h2></div><button className="text-button" onClick={() => setPage("library")}>View all <ArrowRight size={14} /></button></div>
            <div className="recent-grid">
              {gallery.filter((item) => item.imageUrl).slice(0, 4).map((item) => (
                <button className="recent-card" key={item.id} onClick={() => { setActiveResult(item); setActiveImageUrl(item.imageUrl); }}>
                  <img src={item.imageUrl ?? ""} alt={item.prompt} /><span>{item.prompt}</span>
                </button>
              ))}
              {gallery.filter((item) => item.imageUrl).length === 0 && <p className="empty-recent">Your first creation will find a home here.</p>}
            </div>
          </div>
        ) : (
          <div className="library-page">
            <div className="create-heading"><div><span className="eyebrow">YOUR COLLECTION</span><h1>A world of your own.</h1><p>Every idea you’ve brought to life, gathered here.</p></div><div className="model-pill"><Sparkles size={14} /> {gallery.filter((item) => item.imageUrl).length} images</div></div>
            {generationError && <div className="error-banner" role="alert"><AlertCircle size={17} />{generationError}</div>}
            {gallery.length ? <div className="library-grid">{gallery.map((item) => (
              <article className="library-card" key={item.id}>
                {item.imageUrl ? <button className="library-image" onClick={() => { setActiveResult(item); setActiveImageUrl(item.imageUrl); setPage("create"); }}><img src={item.imageUrl} alt={item.prompt} /></button> : <div className="library-image missing-image"><AlertCircle size={22} /><span>{item.error_message || "Image unavailable"}</span></div>}
                <div className="library-card-info"><p>{item.prompt}</p><div className="library-card-meta"><span>{new Date(item.created_at).toLocaleDateString()}</span><span className={item.is_public ? "visibility public" : "visibility"}>{item.is_public ? <Globe2 size={12} /> : <LockKeyhole size={12} />}{item.is_public ? "Shared" : "Private"}</span></div>
                  <div className="library-actions">
                    <button className="secondary-button compact" onClick={() => editGalleryImage(item)} disabled={!item.imageUrl}><WandSparkles size={14} /> Edit</button>
                    <button className="secondary-button compact" onClick={() => toggleShare(item)} disabled={!item.imageUrl}>{item.is_public ? <><Globe2 size={14} /> Unshare</> : <><Share2 size={14} /> Share</>}</button>
                    {item.is_public && <button className="icon-button" onClick={() => copyShareLink(item)} aria-label="Copy share link">{copiedId === item.id ? <Check size={15} /> : <Copy size={15} />}</button>}
                  </div>
                </div>
              </article>
            ))}</div> : <div className="empty-library"><div className="empty-icon"><ImagePlus size={22} /></div><h2>A blank canvas.</h2><p>Your creations will appear here when you make them.</p><button className="primary-button" onClick={() => setPage("create")}><Plus size={15} /> Create an image</button></div>}
          </div>
        )}

        <footer className="studio-footer"><span>Made of curiosity <span className="footer-spark">✦</span></span><span>Images are private unless you share them</span></footer>
      </section>
    </main>
  );
}
