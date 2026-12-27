import { GoogleGenAI } from "@google/genai";

export function getGeminiApiKey(): string {
  return process.env.GEMINI_API_KEY?.trim() || "";
}

let cachedAi: GoogleGenAI | null = null;
let cachedAiKey = "";
let cachedBetaAi: GoogleGenAI | null = null;
let cachedBetaKey = "";

export function getGeminiClient(): GoogleGenAI | null {
  const apiKey = getGeminiApiKey();
  if (!apiKey) return null;
  if (!cachedAi || cachedAiKey !== apiKey) {
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
    cachedAiKey = apiKey;
  }
  return cachedAi;
}

// Dedicated v1beta client for Live API (gemini-4-live) and Audio/TTS (gemini-3.8-flash-lite-tts)
export function getGeminiBetaClient(): GoogleGenAI | null {
  const apiKey = getGeminiApiKey();
  if (!apiKey) return null;
  if (!cachedBetaAi || cachedBetaKey !== apiKey) {
    cachedBetaAi = new GoogleGenAI({
      apiKey,
      apiVersion: "v1beta",
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
    cachedBetaKey = apiKey;
  }
  return cachedBetaAi;
}
