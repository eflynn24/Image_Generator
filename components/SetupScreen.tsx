import { LockKeyhole, Sparkles, WandSparkles } from "lucide-react";

export function SetupScreen() {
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
          <span><b>04</b> Run <code>docker compose up --build</code></span>
        </div>
        <div className="setup-note"><LockKeyhole size={15} /> No model API key or per-image charge.</div>
      </div>
    </main>
  );
}
