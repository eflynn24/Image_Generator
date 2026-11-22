export type GenerationSettings = {
  negativePrompt?: string;
  steps?: number;
  guidance?: number;
  strength?: number;
  seed?: number | null;
  variantCount?: number;
  size?: string;
  mode?: string;
};

export type Generation = {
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
  generation_settings?: GenerationSettings | null;
  created_at: string;
};

export type StudioPage = "create" | "library";
