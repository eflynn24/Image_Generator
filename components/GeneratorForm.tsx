"use client";

import {
  ChevronDown,
  ImagePlus,
  Sparkles,
  Upload,
  WandSparkles,
  X,
} from "lucide-react";
import type { FormEvent, PointerEvent, RefObject } from "react";

const models = [
  { id: "kandinsky-community/kandinsky-2-2-decoder", name: "Kandinsky 2.2", description: "Local · Apache 2.0" },
];
const examples = [
  "A tiny greenhouse on the moon, cinematic and dreamlike",
  "A sunlit still life of peaches and wildflowers",
  "A friendly robot exploring an overgrown library",
];

type Props = {
  prompt: string;
  negativePrompt: string;
  model: string;
  size: string;
  sourcePreview: string | null;
  generating: boolean;
  steps: number;
  guidance: number;
  strength: number;
  seed: string;
  variantCount: number;
  maskMode: boolean;
  brushSize: number;
  fileInputRef: RefObject<HTMLInputElement | null>;
  maskCanvasRef: RefObject<HTMLCanvasElement | null>;
  onPromptChange: (value: string) => void;
  onNegativePromptChange: (value: string) => void;
  onModelChange: (value: string) => void;
  onSizeChange: (value: string) => void;
  onStepsChange: (value: number) => void;
  onGuidanceChange: (value: number) => void;
  onStrengthChange: (value: number) => void;
  onSeedChange: (value: string) => void;
  onVariantCountChange: (value: number) => void;
  onMaskModeChange: (value: boolean) => void;
  onBrushSizeChange: (value: number) => void;
  onEnhancePrompt: () => void;
  onExampleChoose: (value: string) => void;
  onClearSource: () => void;
  onClearMask: () => void;
  onFileChoose: (file: File | undefined) => void;
  onPaintMask: (event: PointerEvent<HTMLCanvasElement>) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
};

export function GeneratorForm(props: Props) {
  const sourceEnabled = Boolean(props.sourcePreview);
  return (
    <form className="generator-card" onSubmit={props.onSubmit}>
      <div className="prompt-heading">
        <label htmlFor="prompt">Describe your image</label>
        <span>{props.prompt.length}/4,000</span>
      </div>
      <textarea
        id="prompt"
        value={props.prompt}
        onChange={(event) => props.onPromptChange(event.target.value.slice(0, 4000))}
        placeholder={sourceEnabled ? "Describe how you want to transform this image…" : "A quiet cabin beside a misty lake at dawn, soft film grain, a warm light glowing through the window…"}
        minLength={3}
        maxLength={4000}
        required
      />
      <div className="prompt-tools">
        <button type="button" className="text-button" onClick={props.onEnhancePrompt}><WandSparkles size={14} /> Enhance prompt</button>
      </div>
      {props.prompt.trim().length < 3 && <p className="prompt-hint">Enter at least 3 characters to enable image generation.</p>}
      <div className="suggestions">
        <span>TRY</span>{examples.map((example) => <button key={example} type="button" onClick={() => props.onExampleChoose(example)}>{example}</button>)}
      </div>

      {props.sourcePreview && (
        <div className="edit-source">
          <div className="edit-source-heading">
            <div><ImagePlus size={15} /><b>Editing a source image</b><span>Brush an area to edit it, or make a whole-image edit</span></div>
            <button type="button" className="icon-button" aria-label="Remove source image" onClick={props.onClearSource}><X size={16} /></button>
          </div>
          <div className="mask-editor">
            <img className="edit-preview" src={props.sourcePreview} alt="Image being edited" />
            {props.maskMode && (
              <canvas
                ref={props.maskCanvasRef}
                className="mask-canvas"
                width={768}
                height={768}
                onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); props.onPaintMask(event); }}
                onPointerMove={(event) => { if (event.buttons === 1) props.onPaintMask(event); }}
              />
            )}
          </div>
          <div className="mask-tools">
            <button type="button" className={props.maskMode ? "secondary-button compact active" : "secondary-button compact"} onClick={() => props.onMaskModeChange(!props.maskMode)}>Brush mask</button>
            {props.maskMode && (
              <>
                <label>Brush <input type="range" min={12} max={90} value={props.brushSize} onChange={(event) => props.onBrushSizeChange(Number(event.target.value))} /></label>
                <button type="button" className="text-button" onClick={props.onClearMask}>Clear mask</button>
              </>
            )}
          </div>
        </div>
      )}

      <input ref={props.fileInputRef} className="visually-hidden" type="file" accept="image/*" onChange={(event) => props.onFileChoose(event.target.files?.[0])} />
      <div className="generator-controls">
        <button className="upload-button" type="button" onClick={() => props.fileInputRef.current?.click()}><Upload size={15} /> Add image</button>
        <span className="control-divider" />
        <label className="select-control">
          <span>Model</span>
          <select value={props.model} onChange={(event) => props.onModelChange(event.target.value)}>
            {models.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.description}</option>)}
          </select>
          <ChevronDown size={14} />
        </label>
        <label className="select-control size-select">
          <span>Ratio</span>
          <select value={props.size} onChange={(event) => props.onSizeChange(event.target.value)} disabled={sourceEnabled}>
            <option value="square">Square</option>
            <option value="landscape">Landscape</option>
            <option value="portrait">Portrait</option>
          </select>
          <ChevronDown size={14} />
        </label>
        <button className="primary-button generate-button" type="submit" disabled={props.generating || props.prompt.trim().length < 3}>
          {props.generating ? <><span className="spinner" /> Creating…</> : <><Sparkles size={16} /> Generate image</>}
        </button>
      </div>

      <details className="advanced-controls">
        <summary>Generation settings</summary>
        <div className="advanced-grid">
          <label><span>Negative prompt</span><input value={props.negativePrompt} onChange={(event) => props.onNegativePromptChange(event.target.value.slice(0, 1000))} /></label>
          <label><span>Seed</span><input type="number" min="0" max="4294967295" value={props.seed} onChange={(event) => props.onSeedChange(event.target.value)} placeholder="Random" /></label>
          <label><span>Steps: {props.steps}</span><input type="range" min="20" max="50" value={props.steps} onChange={(event) => props.onStepsChange(Number(event.target.value))} /></label>
          <label><span>Guidance: {props.guidance}</span><input type="range" min="1" max="10" step="0.1" value={props.guidance} onChange={(event) => props.onGuidanceChange(Number(event.target.value))} /></label>
          <label><span>Edit strength: {props.strength}</span><input type="range" min="0.1" max="1" step="0.05" value={props.strength} onChange={(event) => props.onStrengthChange(Number(event.target.value))} disabled={!sourceEnabled} /></label>
          <label><span>Variants</span><select value={props.variantCount} onChange={(event) => props.onVariantCountChange(Number(event.target.value))}><option value="1">1 image</option><option value="2">2 images</option><option value="4">4 images</option></select></label>
        </div>
      </details>
    </form>
  );
}
