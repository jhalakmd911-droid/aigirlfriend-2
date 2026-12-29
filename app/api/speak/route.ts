import { NextResponse } from "next/server";
import { synthesizeEdgeTts } from "@/lib/edgeTts";
import { getVoiceProfile, sanitizeTextForSpeech } from "@/lib/voices";
import type { AppLanguage, CharacterId } from "@/lib/types";

export const dynamic = "force-dynamic";

function computeEdgePitch(basePitch: string, userPitch?: number): string {
  const baseMatch = basePitch.match(/^([+-]?\d{1,2})%$/);
  const basePct = baseMatch ? Number(baseMatch[1]) : 2;
  if (typeof userPitch !== "number" || !Number.isFinite(userPitch)) {
    return `${Math.max(0, Math.min(14, basePct)) >= 0 ? "+" : ""}${Math.max(0, Math.min(14, basePct))}%`;
  }
  // Map user slider (0.85..1.30 around 1.05 neutral) into a gentle feminine Edge prosody delta
  const offset = Math.round((userPitch - 1.05) * 30);
  const finalPct = Math.max(0, Math.min(14, basePct + offset));
  return `+${finalPct}%`;
}

function computeEdgeRate(baseRate: string, userRate?: number): string {
  const baseMatch = baseRate.match(/^([+-]?\d{1,2})%$/);
  const basePct = baseMatch ? Number(baseMatch[1]) : -4;
  if (typeof userRate !== "number" || !Number.isFinite(userRate)) {
    return `${basePct >= 0 ? "+" : ""}${basePct}%`;
  }
  const finalPct = Math.max(-14, Math.min(10, Math.round((userRate - 1.0) * 100)));
  return `${finalPct >= 0 ? "+" : ""}${finalPct}%`;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      text?: string;
      characterId?: string;
      lang?: AppLanguage;
      emotion?: string;
      pitch?: number;
      rate?: number;
    };

    const rawText = String(body.text ?? "").trim().slice(0, 1200);
    const text = sanitizeTextForSpeech(rawText);
    if (!text) {
      return NextResponse.json({ error: "Text is required." }, { status: 400 });
    }

    const rawCharId = String(body.characterId ?? "maya");
    const charId: CharacterId = ["lily", "emma", "jan", "jin", "maya"].includes(rawCharId)
      ? (rawCharId as CharacterId)
      : "maya";

    const profile = getVoiceProfile(charId);
    const isBengali = body.lang === "BN" || /[\u0980-\u09FF]/.test(text);
    const isArabic = !isBengali && (body.lang === "AR" || /[\u0600-\u06FF]/.test(text));
    const resolvedLang: AppLanguage = isBengali ? "BN" : isArabic ? "AR" : "EN";

    // Strict female voices: Bangla ALWAYS uses bn-BD-NabanitaNeural per user spec
    const voiceName =
      resolvedLang === "BN"
        ? "bn-BD-NabanitaNeural"
        : resolvedLang === "AR"
        ? profile.azureArVoice
        : profile.azureEnVoice;

    const emotionPitchBoost =
      body.emotion === "kiss" || body.emotion === "love"
        ? 1.08
        : body.emotion === "smile"
        ? 1.1
        : body.pitch;

    const pitch = computeEdgePitch(profile.azurePitch, emotionPitchBoost);
    const rate = computeEdgeRate(profile.azureRate, body.rate);

    try {
      const result = await synthesizeEdgeTts({
        text,
        voice: voiceName,
        lang: resolvedLang,
        pitch,
        rate,
      });

      return new NextResponse(new Uint8Array(result.audio), {
        status: 200,
        headers: {
          "Content-Type": "audio/mpeg",
          "Cache-Control": "no-store",
          "X-Voice-Engine": "edge-tts",
          "X-Voice-Name": result.voice,
          "X-Voice-Gender": "female",
        },
      });
    } catch (edgeErr) {
      const message =
        edgeErr instanceof Error ? edgeErr.message : "Microsoft Edge TTS unavailable.";
      return NextResponse.json({
        useBrowserTTS: true,
        engine: "browser-offline",
        edgeError: true,
        fallbackReason: message,
      });
    }
  } catch {
    return NextResponse.json({
      useBrowserTTS: true,
      engine: "browser-offline",
      edgeError: true,
      fallbackReason: "Invalid TTS request.",
    });
  }
}
