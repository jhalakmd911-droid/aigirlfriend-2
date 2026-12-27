import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { getProviderMeta } from "@/lib/providers";

function isSafeExternalUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" && u.protocol !== "http:") return false;
    const h = u.hostname.toLowerCase();
    if (
      h === "localhost" ||
      h === "127.0.0.1" ||
      h === "::1" ||
      h === "0.0.0.0" ||
      h.startsWith("10.") ||
      h.startsWith("192.168.") ||
      h.startsWith("169.254.") ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(h)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function POST(req: Request) {
  const start = Date.now();
  try {
    const body = (await req.json()) as { providerId?: string };
    const providerId = String(body.providerId ?? "").trim();
    const meta = getProviderMeta(providerId);

    if (meta.id !== providerId) {
      return NextResponse.json({ ok: false, message: "Unknown provider ID." }, { status: 400 });
    }

    if (providerId === "gemini") {
      const key = process.env.GEMINI_API_KEY?.trim();
      if (!key) {
        return NextResponse.json(
          { ok: false, message: "GEMINI_API_KEY is not configured in Settings -> Secrets." },
          { status: 400 }
        );
      }
      const ai = new GoogleGenAI({
        apiKey: key,
        httpOptions: { headers: { "User-Agent": "aistudio-build" } },
      });
      const res = await ai.interactions.create({
        model: "gemini-helium",
        input: "Reply with OK only.",
        store: false,
      });
      return NextResponse.json({
        ok: Boolean(res.output_text),
        message: "Google Gemini connection verified.",
        latencyMs: Date.now() - start,
      });
    }

    if (providerId === "azure") {
      const key = process.env.AZURE_SPEECH_KEY?.trim();
      const region = (process.env.AZURE_SPEECH_REGION?.trim() || "").toLowerCase();
      if (!key || !region || !/^[a-z0-9-]{2,32}$/.test(region)) {
        return NextResponse.json(
          {
            ok: false,
            message: "Set valid AZURE_SPEECH_KEY and AZURE_SPEECH_REGION in Settings -> Secrets.",
          },
          { status: 400 }
        );
      }
      const r = await fetch(`https://${region}.api.cognitive.microsoft.com/sts/v1.0/issueToken`, {
        method: "POST",
        headers: { "Ocp-Apim-Subscription-Key": key },
      });
      return NextResponse.json({
        ok: r.ok,
        message: r.ok
          ? `Azure Neural TTS (${region}) connected.`
          : `Azure returned HTTP ${r.status}.`,
        latencyMs: Date.now() - start,
      });
    }

    if (providerId === "elevenlabs") {
      const key = process.env.ELEVENLABS_API_KEY?.trim();
      if (!key) {
        return NextResponse.json(
          { ok: false, message: "ELEVENLABS_API_KEY is not set in Settings -> Secrets." },
          { status: 400 }
        );
      }
      const r = await fetch("https://api.elevenlabs.io/v1/user", {
        headers: { "xi-api-key": key },
      });
      return NextResponse.json({
        ok: r.ok,
        message: r.ok ? "ElevenLabs connected." : `ElevenLabs returned HTTP ${r.status}.`,
        latencyMs: Date.now() - start,
      });
    }

    if (providerId === "assemblyai") {
      const key = process.env.ASSEMBLYAI_API_KEY?.trim();
      if (!key) {
        return NextResponse.json(
          { ok: false, message: "ASSEMBLYAI_API_KEY is not set in Settings -> Secrets." },
          { status: 400 }
        );
      }
      const r = await fetch("https://api.assemblyai.com/v2/transcript?limit=1", {
        headers: { authorization: key },
      });
      return NextResponse.json({
        ok: r.ok,
        message: r.ok ? "AssemblyAI connected." : `AssemblyAI returned HTTP ${r.status}.`,
        latencyMs: Date.now() - start,
      });
    }

    if (providerId === "anthropic") {
      const key = process.env.ANTHROPIC_API_KEY?.trim();
      if (!key) {
        return NextResponse.json(
          { ok: false, message: "ANTHROPIC_API_KEY is not set in Settings -> Secrets." },
          { status: 400 }
        );
      }
      const r = await fetch("https://api.anthropic.com/v1/models", {
        headers: { "x-api-key": key, "anthropic-version": "2023-06-01" },
      });
      return NextResponse.json({
        ok: r.ok,
        message: r.ok ? "Anthropic Claude connected." : `Anthropic returned HTTP ${r.status}.`,
        latencyMs: Date.now() - start,
      });
    }

    const baseMap: Record<string, string> = {
      openai: "https://api.openai.com/v1/models",
      groq: "https://api.groq.com/openai/v1/models",
      deepseek: "https://api.deepseek.com/v1/models",
      openrouter: "https://openrouter.ai/api/v1/models",
      mistral: "https://api.mistral.ai/v1/models",
    };

    if (providerId === "custom") {
      const rawBase = process.env.CUSTOM_AI_BASE_URL?.trim();
      const key = process.env.CUSTOM_AI_API_KEY?.trim();
      if (!rawBase || !isSafeExternalUrl(rawBase)) {
        return NextResponse.json(
          { ok: false, message: "Valid public CUSTOM_AI_BASE_URL is not configured." },
          { status: 400 }
        );
      }
      const url = `${rawBase.replace(/\/+$/, "")}/models`;
      const headers: Record<string, string> = {};
      if (key) headers.Authorization = `Bearer ${key}`;
      const r = await fetch(url, { headers });
      return NextResponse.json({
        ok: r.ok,
        message: r.ok ? "Custom endpoint connected." : `Custom endpoint returned HTTP ${r.status}.`,
        latencyMs: Date.now() - start,
      });
    }

    const endpoint = baseMap[providerId];
    const key = process.env[meta.envVar]?.trim();
    if (!endpoint || !key) {
      return NextResponse.json(
        { ok: false, message: `${meta.envVar} is not set in Settings -> Secrets.` },
        { status: 400 }
      );
    }
    const r = await fetch(endpoint, { headers: { Authorization: `Bearer ${key}` } });
    return NextResponse.json({
      ok: r.ok,
      message: r.ok ? `${meta.name} connected.` : `${meta.name} returned HTTP ${r.status}.`,
      latencyMs: Date.now() - start,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Connection test failed.";
    return NextResponse.json({ ok: false, message, latencyMs: Date.now() - start }, { status: 500 });
  }
}
