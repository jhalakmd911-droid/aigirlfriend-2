export type CharacterId = "lily" | "emma" | "jan" | "jin" | "maya";

export type AIProviderId =
  | "gemini"
  | "openai"
  | "anthropic"
  | "groq"
  | "deepseek"
  | "openrouter"
  | "mistral"
  | "azure"
  | "elevenlabs"
  | "assemblyai"
  | "custom";

export type VoiceEngineKind =
  | "edge-tts"
  | "azure-neural"
  | "gemini-live"
  | "gemini-tts"
  | "elevenlabs"
  | "browser-offline"
  | "idle";

export type SttEngineKind = "whisper" | "browser-fallback" | "idle";

export type VoiceInteractionMode = "hands-free" | "push-to-talk";

export type AppLanguage = "BN" | "EN" | "AR";

export type ActiveModal =
  | null
  | "chat"
  | "voice"
  | "call"
  | "memory"
  | "profile"
  | "ledger"
  | "settings"
  | "game"
  | "learn"
  | "songs"
  | "story"
  | "photo"
  | "video";

export type SettingsTab =
  | "providers"
  | "voice"
  | "characters"
  | "memory"
  | "install"
  | "permissions";

export interface CharacterConfig {
  id: CharacterId;
  name: string;
  bnName: string;
  role: string;
  bnRole: string;
  photo: string;
  accent: string;
  barBg: string;
  bnGreeting: string;
  enGreeting: string;
  personality: string;
  bnPersonality: string;
  systemPrompt: string;
  defaultProvider: AIProviderId;
  defaultModel: string;
  quickPrompts: { bn: string; en: string }[];
}

export interface CharacterRuntimeSettings {
  provider: AIProviderId;
  model: string;
  mode: "online" | "offline";
  memoryOn: boolean;
  voicePitch: number;
  voiceRate: number;
  voiceName: string;
  language: AppLanguage;
  emotionId: string;
  poseId: string;
  customNote: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: number;
  mode: "online" | "offline";
  provider?: string;
}

export interface MemoryItem {
  id: string;
  text: string;
  tag: "preference" | "fact" | "business" | "wellness" | "music" | "note";
  createdAt: number;
}

export interface LedgerEntry {
  id: string;
  date: string;
  type: "income" | "expense" | "due";
  category: string;
  description: string;
  amount: number;
  paid: boolean;
}

export interface ProviderMeta {
  id: AIProviderId;
  name: string;
  category: "ai" | "voice";
  envVar: string;
  description: string;
  models: string[];
  defaultModel: string;
  chatSupported: boolean;
}

export interface ProviderStatusInfo {
  id: AIProviderId;
  configured: boolean;
  envVar: string;
}
