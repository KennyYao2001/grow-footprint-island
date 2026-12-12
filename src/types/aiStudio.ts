import type { AiAssetBlueprint } from "@/lib/aiAssetArchitect";

export type AiProviderId = "auto" | "claude" | "gemini" | "openai" | "openrouter";

export interface AntigravityCoSculptDraft {
  id: string;
  version: number;
  updatedAt: number;
  prompt: string;
  title?: string;
  location?: string;
  targetYear?: string;
  photoUrl?: string;
  note?: string;
  blueprint: AiAssetBlueprint;
  history: Array<{ role: "user" | "assistant"; text: string }>;
}
