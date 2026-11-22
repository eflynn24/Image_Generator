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
import type { Generation, StudioPage } from "@/types/generation";
import { AuthScreen } from "@/components/AuthScreen";
import { SetupScreen } from "@/components/SetupScreen";
import { Sidebar } from "@/components/Sidebar";
import { LibraryGrid } from "@/components/LibraryGrid";
import { ResultCard } from "@/components/ResultCard";
import { GeneratorForm } from "@/components/GeneratorForm";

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
  const [model, setModel] = useState("kandinsky-community/kandinsky-2-2-decoder");
  const [size, setSize] = useState("square");
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourceGenerationId, setSourceGenerationId] = useState<string | null>(null);
  const [sourcePreview, setSourcePreview] = useState<string | null>(null);
  const [negativePrompt, setNegativePrompt] = useState("low quality, blurry, distorted, deformed");
  const [steps, setSteps] = useState(30);
  const [guidance, setGuidance] = useState(1);
  const [strength, setStrength] = useState(0.8);
  const [seed, setSeed] = useState("");
  const [variantCount, setVariantCount] = useState(1);
  const [maskFile, setMaskFile] = useState<File | null>(null);
  const [maskMode, setMaskMode] = useState(false);
  const [brushSize, setBrushSize] = useState(36);
  const maskCanvasRef = useRef<HTMLCanvasElement>(null);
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
    setMaskFile(null);
    setMaskMode(false);
    setGenerationError("");
  }

  function clearSource() {
    if (sourcePreview?.startsWith("blob:")) URL.revokeObjectURL(sourcePreview);
    setSourceFile(null);
    setSourceGenerationId(null);
    setSourcePreview(null);
    setMaskFile(null);
    setMaskMode(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function editGalleryImage(item: Generation) {
    if (!item.imageUrl) return;
    const settings = item.generation_settings;
    if (settings) {
      if (typeof settings.negativePrompt === "string") setNegativePrompt(settings.negativePrompt);
      if (typeof settings.steps === "number") setSteps(settings.steps);
      if (typeof settings.guidance === "number") setGuidance(settings.guidance);
      if (typeof settings.strength === "number") setStrength(settings.strength);
      if (typeof settings.seed === "number") setSeed(String(settings.seed));
      if (typeof settings.variantCount === "number") setVariantCount(settings.variantCount);
      if (typeof settings.size === "string") setSize(settings.size);
    }
    setSourceFile(null);
    setSourceGenerationId(item.id);
    setSourcePreview(item.imageUrl);
    setMaskFile(null);
    setMaskMode(false);
    setPrompt("");
    setPage("create");
    setGenerationError("");
    setActiveResult(null);
  }

  function recreateGeneration(item: Generation) {
    const settings = item.generation_settings;
    setPrompt(item.prompt);
    if (settings) {
      if (typeof settings.negativePrompt === "string") setNegativePrompt(settings.negativePrompt);
      if (typeof settings.steps === "number") setSteps(settings.steps);
      if (typeof settings.guidance === "number") setGuidance(settings.guidance);
      if (typeof settings.strength === "number") setStrength(settings.strength);
      if (typeof settings.seed === "number") setSeed(String(settings.seed));
      if (typeof settings.variantCount === "number") setVariantCount(settings.variantCount);
      if (typeof settings.size === "string") setSize(settings.size);
    }
    setPage("create");
    setGenerationError("");
  }

  function enhancePrompt() {
    const base = prompt.trim();
    if (!base) return;
    setPrompt(`${base}, high detail, intentional composition, cinematic lighting, natural colors`);
  }

  function clearMask() {
    const canvas = maskCanvasRef.current;
    canvas?.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
    setMaskFile(null);
  }

  function paintMask(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!maskMode) return;
    const canvas = maskCanvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) * (canvas.width / rect.width);
    const y = (event.clientY - rect.top) * (canvas.height / rect.height);
    context.fillStyle = "#ffffff";
    context.beginPath();
    context.arc(x, y, brushSize, 0, Math.PI * 2);
    context.fill();
  }

  function exportMask(): Promise<File | null> {
    const canvas = maskCanvasRef.current;
    if (!canvas) return Promise.resolve(null);
    const output = document.createElement("canvas");
    output.width = canvas.width;
    output.height = canvas.height;
    const context = output.getContext("2d");
    if (!context) return Promise.resolve(null);
    context.fillStyle = "#000000";
    context.fillRect(0, 0, output.width, output.height);
    context.drawImage(canvas, 0, 0);
    return new Promise((resolve) => {
      output.toBlob((blob) => {
        resolve(blob ? new File([blob], "edit-mask.png", { type: "image/png" }) : null);
      }, "image/png");
    });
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
    form.set("negativePrompt", negativePrompt);
    form.set("steps", String(steps));
    form.set("guidance", String(guidance));
    form.set("strength", String(strength));
    if (seed) form.set("seed", seed);
    form.set("variantCount", String(variantCount));
    if (sourceFile) form.set("image", sourceFile);
    if (sourceGenerationId) form.set("sourceGenerationId", sourceGenerationId);
    if (maskMode) {
      const generatedMask = await exportMask();
      if (!generatedMask) {
        setGenerating(false);
        setGenerationError("Could not create the edit mask.");
        return;
      }
      form.set("mask", generatedMask);
      setMaskFile(generatedMask);
    }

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

  if (!isConfigured) {
    return <SetupScreen />;
  }

  if (!user) {
    return (
      <AuthScreen
        supabase={supabase}
        authMode={authMode}
        authEmail={authEmail}
        authPassword={authPassword}
        authMessage={authMessage}
        authBusy={authBusy}
        guestBusy={guestBusy}
        onEmailChange={setAuthEmail}
        onPasswordChange={setAuthPassword}
        onModeChange={(mode) => { setAuthMode(mode); setAuthMessage(""); }}
        onSubmit={submitAuth}
        onGuest={continueAsGuest}
      />
    );
  }

  return (
    <main className="studio-shell">
      <Sidebar page={page} galleryCount={gallery.length} user={user} onPageChange={setPage} onSignOut={signOut} />

      <section className="studio-main">
        <header className="topbar">
          <div className="breadcrumb"><span>Studio</span><span className="crumb-slash">/</span><b>{page === "create" ? "Create" : "Your library"}</b></div>
          <div className="topbar-right"><span>Kandinsky 2.2 · local GPU</span><span className="topbar-separator" /><span className="avatar small">{user.is_anonymous || user.email?.startsWith("guest-") ? "G" : (user.email?.[0] ?? "U").toUpperCase()}</span></div>
        </header>

        {page === "create" ? (
          <div className="create-page">
            <div className="create-heading">
              <div><span className="eyebrow">YOUR CREATIVE CANVAS</span><h1>What will you imagine?</h1><p>Start with a thought. We’ll help you bring it to life.</p></div>
              <div className="model-pill"><Sparkles size={14} /> Kandinsky 2.2 · local</div>
            </div>

            <GeneratorForm
              prompt={prompt}
              negativePrompt={negativePrompt}
              model={model}
              size={size}
              sourcePreview={sourcePreview}
              generating={generating}
              steps={steps}
              guidance={guidance}
              strength={strength}
              seed={seed}
              variantCount={variantCount}
              maskMode={maskMode}
              brushSize={brushSize}
              fileInputRef={fileInputRef}
              maskCanvasRef={maskCanvasRef}
              onPromptChange={setPrompt}
              onNegativePromptChange={setNegativePrompt}
              onModelChange={setModel}
              onSizeChange={setSize}
              onStepsChange={setSteps}
              onGuidanceChange={setGuidance}
              onStrengthChange={setStrength}
              onSeedChange={setSeed}
              onVariantCountChange={setVariantCount}
              onMaskModeChange={setMaskMode}
              onBrushSizeChange={setBrushSize}
              onEnhancePrompt={enhancePrompt}
              onExampleChoose={setPrompt}
              onClearSource={clearSource}
              onClearMask={clearMask}
              onFileChoose={chooseFile}
              onPaintMask={paintMask}
              onSubmit={generateImage}
            />

            {generationError && <div className="error-banner" role="alert"><AlertCircle size={17} />{generationError}</div>}

            {activeResult && activeImageUrl ? (
              <ResultCard
                generation={activeResult}
                imageUrl={activeImageUrl}
                sourcePreview={sourcePreview}
                copiedId={copiedId}
                onRecreate={recreateGeneration}
                onShare={toggleShare}
                onCopyLink={copyShareLink}
              />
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
            <LibraryGrid
              gallery={gallery}
              copiedId={copiedId}
              onCreate={() => setPage("create")}
              onOpen={(item) => { setActiveResult(item); setActiveImageUrl(item.imageUrl); setPage("create"); }}
              onEdit={editGalleryImage}
              onRecreate={recreateGeneration}
              onShare={toggleShare}
              onCopyLink={copyShareLink}
            />
          </div>
        )}

        <footer className="studio-footer"><span>Made of curiosity <span className="footer-spark">✦</span></span><span>Images are private unless you share them</span></footer>
      </section>
    </main>
  );
}
