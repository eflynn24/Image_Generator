"use client";

import { AlertCircle, Check, Copy, Globe2, ImagePlus, LockKeyhole, Plus, Share2, WandSparkles } from "lucide-react";
import type { Generation } from "@/types/generation";

type Props = {
  gallery: Generation[];
  copiedId: string | null;
  onCreate: () => void;
  onOpen: (item: Generation) => void;
  onEdit: (item: Generation) => void;
  onRecreate: (item: Generation) => void;
  onShare: (item: Generation) => void;
  onCopyLink: (item: Generation) => void;
};

export function LibraryGrid(props: Props) {
  if (props.gallery.length === 0) {
    return (
      <div className="empty-library">
        <div className="empty-icon"><ImagePlus size={22} /></div>
        <h2>A blank canvas.</h2>
        <p>Your creations will appear here when you make them.</p>
        <button className="primary-button" onClick={props.onCreate}><Plus size={15} /> Create an image</button>
      </div>
    );
  }
  return (
    <div className="library-grid">
      {props.gallery.map((item) => (
        <article className="library-card" key={item.id}>
          {item.imageUrl
            ? <button className="library-image" onClick={() => props.onOpen(item)}><img src={item.imageUrl} alt={item.prompt} /></button>
            : <div className="library-image missing-image"><AlertCircle size={22} /><span>{item.error_message || "Image unavailable"}</span></div>}
          <div className="library-card-info">
            <p>{item.prompt}</p>
            <div className="library-card-meta">
              <span>{new Date(item.created_at).toLocaleDateString()}</span>
              <span className={item.is_public ? "visibility public" : "visibility"}>
                {item.is_public ? <Globe2 size={12} /> : <LockKeyhole size={12} />}{item.is_public ? "Shared" : "Private"}
              </span>
            </div>
            <div className="library-actions">
              <button className="secondary-button compact" onClick={() => props.onEdit(item)} disabled={!item.imageUrl}><WandSparkles size={14} /> Edit</button>
              <button className="secondary-button compact" onClick={() => props.onRecreate(item)} disabled={!item.imageUrl}>Recreate</button>
              <button className="secondary-button compact" onClick={() => props.onShare(item)} disabled={!item.imageUrl}>
                {item.is_public ? <><Globe2 size={14} /> Unshare</> : <><Share2 size={14} /> Share</>}
              </button>
              {item.is_public && <button className="icon-button" onClick={() => props.onCopyLink(item)} aria-label="Copy share link">{props.copiedId === item.id ? <Check size={15} /> : <Copy size={15} />}</button>}
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}
