"use client";

import { Clock3, LockKeyhole, LogOut, Plus, Sparkles } from "lucide-react";
import type { User } from "@supabase/supabase-js";
import type { StudioPage } from "@/types/generation";

type Props = {
  page: StudioPage;
  galleryCount: number;
  user: User;
  onPageChange: (page: StudioPage) => void;
  onSignOut: () => void;
};

export function Sidebar({ page, galleryCount, user, onPageChange, onSignOut }: Props) {
  const isGuest = Boolean(user.is_anonymous || user.email?.startsWith("guest-"));
  return (
    <aside className="sidebar">
      <a className="brand" href="/" onClick={(event) => { event.preventDefault(); onPageChange("create"); }}>
        <span className="brand-mark"><Sparkles size={17} /></span><span>Image Studio</span>
      </a>
      <div className="workspace-label">WORKSPACE</div>
      <nav className="side-nav" aria-label="Main navigation">
        <button className={page === "create" ? "nav-item active" : "nav-item"} onClick={() => onPageChange("create")}><Plus size={17} /> Create new</button>
        <button className={page === "library" ? "nav-item active" : "nav-item"} onClick={() => onPageChange("library")}><Clock3 size={17} /> Your library <span className="nav-count">{galleryCount}</span></button>
      </nav>
      <div className="sidebar-bottom">
        <div className="privacy-chip"><LockKeyhole size={14} /><span><b>Your work is private</b><small>Share only what you choose</small></span></div>
        <div className="account-row">
          <div className="avatar">{isGuest ? "G" : (user.email?.[0] ?? "U").toUpperCase()}</div>
          <div className="account-email">{isGuest ? "Guest" : user.email}</div>
          <button className="icon-button subtle" onClick={onSignOut} aria-label="Sign out" title="Sign out"><LogOut size={16} /></button>
        </div>
      </div>
    </aside>
  );
}
