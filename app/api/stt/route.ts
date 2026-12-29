import { NextResponse } from "next/server";
import type { AppLanguage } from "@/lib/types";

export const dynamic = "force-dynamic";

const MAX_AUDIO_BYTES = 10 * 1024 * 1024; // 10 MB limit
const ALLOWED_MIME_TYPES = new Set([
  "audio/webm",
  "audio/mp4",
  "audio/mpeg",
  "audio/mp3",
  "audio/ogg",
  "audio/wav",
  "audio/x-wav",
  "audio/x-m4a",
  "audio/m4a",
  "audio/aac",
  "video/webm",
]);

function normalizeMime(raw: string): string {
  return (raw || "").split(";")[0].trim().toLowerCase();
}

function mapAppLangToWhisper(lang: string | null): string | undefined {
  if (!lang) return undefined;
  const upper = lang.trim().toUpperCase();
  if (upper === "BN") return "bn";
  if (upper === "EN") return "en";
  if (upper === "AR") return "ar";
  return undefined;
}

function extensionForMime(mime: string): string {
  if (mime.includes("mp4") || mime.includes("m4a")) return "m4a";
  if (mime.includes("ogg")) return "ogg";
  if (mime.includes("wav")) return "wav";
  if (mime.includes("mpeg") || mime.includes("mp3")) return "mp3";
  return "webm";
}

export async function GET() {
  const configured = Boolean(process.env.OPENAI_API_KEY?.trim());
  return NextResponse.json({
    configured,
    provider: "openai-whisper",
    model: "whisper-1",
    languages: ["BN", "EN", "AR"],
  });
}

export async function POST(req: Request) {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "OPENAI_API_KEY is not configured on the server. Add it in server Secrets to enable OpenAI Whisper STT.",
        code: "MISSING_OPENAI_KEY",
      },
      { status: 503 }
    );
  }

  try {
    const form = await req.formData();
    const audioField = form.get("audio");
    const langField = form.get("language");

    if (!(audioField instanceof Blob)) {
      return NextResponse.json(
        { error: "Audio file is required.", code: "INVALID_AUDIO" },
        { status: 400 }
      );
    }

    if (audioField.size === 0) {
      return NextResponse.json(
        { error: "Recorded audio is empty.", code: "EMPTY_AUDIO" },
        { status: 400 }
      );
    }

    if (audioField.size > MAX_AUDIO_BYTES) {
      return NextResponse.json(
        { error: "Audio clip exceeds 10 MB limit.", code: "AUDIO_TOO_LARGE" },
        { status: 413 }
      );
    }

    const baseMime = normalizeMime(audioField.type || "audio/webm");
    if (baseMime && !ALLOWED_MIME_TYPES.has(baseMime)) {
      return NextResponse.json(
        { error: `Unsupported audio format: ${baseMime}`, code: "UNSUPPORTED_FORMAT" },
        { status: 415 }
      );
    }

    const ext = extensionForMime(baseMime);
    const filename = `speech.${ext}`;
    const whisperLang = mapAppLangToWhisper(
      typeof langField === "string" ? (langField as AppLanguage) : null
    );

    const upstreamForm = new FormData();
    const buffer = await audioField.arrayBuffer();
    const blob = new Blob([buffer], { type: baseMime || "audio/webm" });
    upstreamForm.append("file", blob, filename);
    upstreamForm.append("model", "whisper-1");
    upstreamForm.append("response_format", "json");
    if (whisperLang) {
      upstreamForm.append("language", whisperLang);
    }

    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 22000);
    let upstreamRes: Response;
    try {
      upstreamRes = await fetch("https://api.openai.com/v1/audio/transcriptions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
        },
        body: upstreamForm,
        signal: ac.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    if (!upstreamRes.ok) {
      const errJson = (await upstreamRes.json().catch(() => ({}))) as {
        error?: { message?: string };
      };
      const status = upstreamRes.status === 401 ? 502 : upstreamRes.status;
      return NextResponse.json(
        {
          error:
            errJson?.error?.message ||
            `OpenAI Whisper API error (HTTP ${upstreamRes.status}).`,
          code: "WHISPER_ERROR",
        },
        { status }
      );
    }

    const data = (await upstreamRes.json()) as { text?: string };
    const text = (data.text || "").trim();

    return NextResponse.json({
      text,
      language: whisperLang || "auto",
      provider: "openai-whisper",
      model: "whisper-1",
    });
  } catch (err) {
    const isAbort = err instanceof DOMException && err.name === "AbortError";
    return NextResponse.json(
      {
        error: isAbort
          ? "Whisper transcription timed out."
          : err instanceof Error
          ? err.message
          : "Whisper transcription failed.",
        code: isAbort ? "WHISPER_TIMEOUT" : "WHISPER_FAILED",
      },
      { status: isAbort ? 504 : 500 }
    );
  }
}
