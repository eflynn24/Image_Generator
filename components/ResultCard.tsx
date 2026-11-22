"use client";

import { ArrowDownToLine, Check, Copy, Globe2, Share2, Sparkles, WandSparkles } from "lucide-react";
import type { Generation } from "@/types/generation";

type Props = {
  generation: Generation;
  imageUrl: string;
  sourcePreview: string | null;
  copiedId: string | null;
  onRecreate: (item: Generation) => void;
  onShare: (item: Generation) => void;
  onCopyLink: (item: Generation) => void;
};

export function ResultCard(props: Props) {
  const { generation, imageUrl } = props;
  return (
    <section className="result-section">
      <div className="section-title">
        <div><span className="eyebrow">FRESH FROM THE STUDIO</span><h2>Your creation</h2></div>
        <span className="result-model">Kandinsky 2.2 · Local</span>
      </div>
      <div className="result-card">
        {props.sourcePreview
          ? <div className="compare-grid">
              <div><span>Before</span><img src={props.sourcePreview} alt="Source image" /></div>
              <div><span>After</span><img src={imageUrl} alt={generation.prompt} /></div>
            </div>
          : <img src={imageUrl} alt={generation.prompt} />}
        <div className="result-info">
          <p>{generation.prompt}</p>
          <div className="result-actions">
            <a className="secondary-button" href={imageUrl} download="image-studio.png"><ArrowDownToLine size={15} /> Download</a>
            <button className="secondary-button" onClick={() => props.onRecreate(generation)}><WandSparkles size={15} /> Recreate</button>
            <button className="secondary-button" onClick={() => props.onShare(generation)}>
              {generation.is_public ? <Globe2 size={15} /> : <Share2 size={15} />}{generation.is_public ? "Unshare" : "Share"}
            </button>
            {generation.is_public && <button className="text-button" onClick={() => props.onCopyLink(generation)}>
              {props.copiedId === generation.id ? <Check size={14} /> : <Copy size={14} />}{props.copiedId === generation.id ? "Copied" : "Copy link"}
            </button>}
          </div>
        </div>
      </div>
    </section>
  );
}
