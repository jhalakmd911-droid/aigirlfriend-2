import { NextResponse } from "next/server";
import { getCharacter } from "@/lib/characters";
import { getGeminiBetaClient } from "@/lib/geminiServer";
import {
  getAzureEmotionStyle,
  getVoiceProfile,
  isMaleVoiceName,
  sanitizeTextForSpeech,
} from "@/lib/voices";
import type { CharacterId } from "@/lib/types";

export const dynamic = "force-dynamic";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function isSafeAzureRegion(region: string): boolean {
  return /^[a-z0-9-]{2,32}$/.test(region);
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      text?: string;
      characterId?: string;
      lang?: "BN" | "EN";
      emotion?: string;
      preferredEngine?: "auto" | "azure" | "gemini" | "elevenlabs";
      voiceId?: string;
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
    const char = getCharacter(charId);
    const profile = getVoiceProfile(charId);
    const isBengali = body.lang === "BN" || /[\u0980-\u09FF]/.test(text);
    const emotionStyle = getAzureEmotionStyle(body.emotion || "chat");
    const preferred = body.preferredEngine || "auto";

    // 1. Primary Engine: Microsoft Azure Neural TTS (Natural Bengali & English Female Voices)
    if (preferred === "auto" || preferred === "azure") {
      const azureKey = process.env.AZURE_SPEECH_KEY?.trim();
      const azureRegion = (process.env.AZURE_SPEECH_REGION?.trim() || "").toLowerCase();
      if (azureKey && azureRegion && isSafeAzureRegion(azureRegion)) {
        try {
          const voiceName = isBengali ? profile.azureBnVoice : profile.azureEnVoice;
          if (isMaleVoiceName(voiceName)) {
            throw new Error("Blocked non-female Azure voice");
          }
          const xmlLang = isBengali ? "bn-BD" : "en-US";
          const safeText = escapeXml(text);
          const safeStyle = escapeXml(emotionStyle);

          const ssml = isBengali
            ? `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${xmlLang}"><voice name="${voiceName}"><prosody pitch="${profile.azurePitch}" rate="${profile.azureRate}">${safeText}</prosody></voice></speak>`
            : `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xmlns:mstts="https://www.w3.org/2001/mstts" xml:lang="${xmlLang}"><voice name="${voiceName}"><mstts:express-as style="${safeStyle}"><prosody pitch="${profile.azurePitch}" rate="${profile.azureRate}">${safeText}</prosody></mstts:express-as></voice></speak>`;

          const endpoint = `https://${azureRegion}.tts.speech.microsoft.com/cognitiveservices/v1`;
          const azureRes = await fetch(endpoint, {
            method: "POST",
            headers: {
              "Ocp-Apim-Subscription-Key": azureKey,
              "Content-Type": "application/ssml+xml",
              "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
              "User-Agent": "ai-girlfriend-voice",
            },
            body: ssml,
          });

          if (azureRes.ok) {
            const buffer = await azureRes.arrayBuffer();
            if (buffer.byteLength > 0) {
              return new NextResponse(buffer, {
                status: 200,
                headers: {
                  "Content-Type": "audio/mpeg",
                  "Cache-Control": "no-store",
                  "X-Voice-Engine": "azure-neural",
                  "X-Voice-Name": voiceName,
                  "X-Voice-Gender": "female",
                },
              });
            }
          }
        } catch {
          // Fall through cleanly to next server TTS engine
        }
      }
    }

    // 2. Secondary Engine: Gemini 3.8 Flash Lite TTS (v1beta, distinct female voices per character)
    if (preferred === "auto" || preferred === "gemini") {
      const audioAi = getGeminiBetaClient();
      if (audioAi) {
        try {
          const interaction = await audioAi.interactions.create({
            model: "gemini-3.8-flash-lite-tts",
            input: [
              {
                type: "text",
                text,
                annotations: [
                  {
                    type: "speech_metadata",
                    style: `${profile.geminiStyle} CRITICAL: NATURAL FEMALE VOICE ONLY. Never produce a male or deep masculine voice. Emotion: ${emotionStyle}. Warm close-mic headphone clarity with soft pauses, gentle breathy smile, and natural human phrasing for ${char.name}.`,
                  },
                ],
              },
            ],
            response_format: { type: "audio" },
            generation_config: {
              speech_config: [
                {
                  language: isBengali ? "bn-BD" : "en-US",
                  voice: profile.geminiVoice,
                },
              ],
            },
            store: false,
          });

          const audioData = interaction.output_audio?.data;
          if (audioData) {
            const wavBuffer = Buffer.from(audioData, "base64");
            return new NextResponse(wavBuffer, {
              status: 200,
              headers: {
                "Content-Type": "audio/wav",
                "Cache-Control": "no-store",
                "X-Voice-Engine": "gemini-tts",
                "X-Voice-Name": profile.geminiVoice,
                "X-Voice-Gender": "female",
              },
            });
          }
        } catch {
          // Fall through cleanly to ElevenLabs / browser TTS
        }
      }
    }

    // 3. Optional Engine: ElevenLabs Multilingual v2 (Female voices only)
    if (preferred === "auto" || preferred === "elevenlabs") {
      const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
      if (apiKey) {
        try {
          // Default to verified female ElevenLabs voice ("Sarah" / EXAVITQu4vr4xnSDxMaL)
          // Ignore arbitrary client voiceId overrides to prevent accidental male voices
          const envFemaleVoice = process.env.ELEVENLABS_VOICE_ID?.trim();
          const voiceId = envFemaleVoice || "EXAVITQu4vr4xnSDxMaL";
          const upstream = await fetch(
            `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`,
            {
              method: "POST",
              headers: {
                "xi-api-key": apiKey,
                "Content-Type": "application/json",
                Accept: "audio/mpeg",
              },
              body: JSON.stringify({
                text,
                model_id: "eleven_multilingual_v2",
                voice_settings: {
                  stability: profile.elevenLabsStability,
                  similarity_boost: profile.elevenLabsSimilarity,
                  style: profile.elevenLabsStyle,
                  use_speaker_boost: true,
                },
              }),
            }
          );

          if (upstream.ok) {
            const buffer = await upstream.arrayBuffer();
            return new NextResponse(buffer, {
              status: 200,
              headers: {
                "Content-Type": "audio/mpeg",
                "Cache-Control": "no-store",
                "X-Voice-Engine": "elevenlabs",
                "X-Voice-Gender": "female",
              },
            });
          }
        } catch {
          // Fall through cleanly to browser TTS
        }
      }
    }

    // Graceful signal for client to use offline/browser female SpeechSynthesis
    return NextResponse.json({
      useBrowserTTS: true,
      engine: "browser-offline",
    });
  } catch {
    return NextResponse.json({
      useBrowserTTS: true,
      engine: "browser-offline",
    });
  }
}
