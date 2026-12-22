export type GenerationRequest = {
  label: string;
  prompt: string;
  images: { mimeType: string; bytes: Buffer }[];
  imageSize: "2K" | "4K";
};

export type GenerationResult = {
  mimeType: string;
  bytes: Buffer;
  provider: "mock" | "gemini";
  model: string;
};

export interface ImageProvider {
  readonly name: "mock" | "gemini";
  generate(request: GenerationRequest): Promise<GenerationResult>;
}
