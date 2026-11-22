"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Download, Sparkles } from "lucide-react";

type SharedImage = {
  prompt: string;
  model: string;
  createdAt: string;
  imageUrl: string;
};

export default function SharedImagePage() {
  const params = useParams<{ token: string }>();
  const [image, setImage] = useState<SharedImage | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch(`/api/shared/${params.token}`)
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "This image is unavailable.");
        return body as SharedImage;
      })
      .then((body) => {
        if (active) setImage(body);
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "This image is unavailable.");
      });
    return () => {
      active = false;
    };
  }, [params.token]);

  if (error) {
    return <main className="share-state"><Sparkles size={24} /><h1>Image unavailable</h1><p>{error}</p></main>;
  }
  if (!image) return <main className="share-state"><Sparkles size={24} /><p>Loading shared image…</p></main>;

  return (
    <main className="share-page">
      <header className="share-header"><a className="brand" href="/"><span className="brand-mark"><Sparkles size={17} /></span> Image Studio</a><span>Shared creation</span></header>
      <section className="share-content">
        <img src={image.imageUrl} alt={image.prompt} />
        <div className="share-caption"><div><span className="eyebrow">CREATED WITH AI</span><p>{image.prompt}</p></div><a className="icon-button" href={image.imageUrl} download aria-label="Download image"><Download size={18} /></a></div>
      </section>
    </main>
  );
}
