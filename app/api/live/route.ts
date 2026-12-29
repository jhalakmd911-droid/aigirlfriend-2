import { NextResponse } from "next/server";
import { LiveServerMessage, Modality } from "@google/genai";
import { getCharacter } from "@/lib/characters";
import { getGeminiBetaClient } from "@/lib/geminiServer";
import { getVoiceProfile } from "@/lib/voices";
import type { CharacterId } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const liveAi = getGeminiBetaClient();
  if (!liveAi) {
    return NextResponse.json(
      {
        error: "GEMINI_API_KEY is not configured in Settings -> Secrets.",
        code: "MISSING_KEY",
      },
      { status: 503 }
    );
  }

  let body: {
    characterId?: string;
    message?: string;
    language?: "BN" | "EN" | "AR";
    emotion?: string;
    memories?: string[];
  };

  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const rawCharId = String(body.characterId ?? "maya");
  if (!["lily", "emma", "jan", "jin", "maya"].includes(rawCharId)) {
    return NextResponse.json({ error: "Invalid character ID." }, { status: 400 });
  }
  const charId = rawCharId as CharacterId;
  const char = getCharacter(charId);
  const profile = getVoiceProfile(charId);
  const message = String(body.message ?? "").trim().slice(0, 2000);

  if (!message) {
    return NextResponse.json({ error: "Message is required for Gemini Live turn." }, { status: 400 });
  }

  const memories = Array.isArray(body.memories)
    ? body.memories.slice(-10).filter((x) => typeof x === "string").map((x) => x.slice(0, 200))
    : [];
  const langLine =
    body.language === "BN"
      ? "Speak naturally in warm, charming, intimate everyday Bengali (বাংলা) unless the user speaks English or Arabic. Keep replies concise (1-3 short spoken sentences with natural pauses), never repetitive."
      : body.language === "AR"
      ? "Speak naturally in warm, charming, intimate everyday Arabic (العربية) unless the user speaks English or Bengali. Keep replies concise (1-3 short spoken sentences with natural pauses), never repetitive."
      : "Speak naturally in warm, charming, intimate everyday English unless the user speaks Bengali or Arabic. Keep replies concise (1-3 short spoken sentences with natural pauses), never repetitive.";
  const voiceLockLine = `CRITICAL VOICE & HEADPHONE RULE: You are a real adult woman speaking close in headphones. ALWAYS speak strictly in a soft, velvety, warm, expressive natural FEMALE voice with gentle pauses, shy or teasing smiles, and calm pacing (0.9x-1.0x), matching this style: ${profile.geminiStyle}. Never use a male voice or robotic tone.`;
  const emotionLine = body.emotion ? `Current emotion: ${body.emotion}.` : "";
  const memoryLine =
    memories.length > 0
      ? `\nPersonal memories ONLY for ${char.name} (weave naturally when relevant):\n${memories.map((m) => `- ${m}`).join("\n")}`
      : "";

  const systemInstruction = `${char.systemPrompt}\n${langLine}\n${voiceLockLine}\n${emotionLine}${memoryLine}`;

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
      const send = (payload: Record<string, unknown>) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
        } catch {
          closed = true;
        }
      };

      const finish = () => {
        if (closed) return;
        closed = true;
        try {
          session?.close();
        } catch {
          // ignore
        }
        try {
          controller.close();
        } catch {
          // ignore
        }
      };

      const abortTimer = setTimeout(() => {
        send({ type: "error", error: "Gemini Live session timed out." });
        finish();
      }, 25000);

      req.signal.addEventListener("abort", () => {
        clearTimeout(abortTimer);
        finish();
      });

      try {
        session = await liveAi.live.connect({
          model: "gemini-4-live",
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: profile.geminiVoice },
              },
            },
            outputAudioTranscription: {},
            systemInstruction,
          },
          callbacks: {
            onmessage: (msg: LiveServerMessage) => {
              const content = msg.serverContent;
              if (content?.outputTranscription?.text) {
                send({ type: "transcript", text: content.outputTranscription.text });
              }
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  send({ type: "audio", data: part.inlineData.data, sampleRate: 24000 });
                }
                if (part.text) {
                  send({ type: "text", text: part.text });
                }
              }
              if (content?.interrupted) {
                send({ type: "interrupted" });
              }
              if (content?.turnComplete) {
                clearTimeout(abortTimer);
                send({ type: "done" });
                finish();
              }
            },
            onerror: (err) => {
              clearTimeout(abortTimer);
              send({
                type: "error",
                error: err instanceof Error ? err.message : "Gemini Live connection failed.",
              });
              finish();
            },
            onclose: () => {
              clearTimeout(abortTimer);
              finish();
            },
          },
        });

        send({ type: "connected", engine: "gemini-live", voice: profile.geminiVoice });

        session.sendRealtimeInput({ text: message });
      } catch (err) {
        clearTimeout(abortTimer);
        send({
          type: "error",
          error: err instanceof Error ? err.message : "Could not open Gemini Live session.",
        });
        finish();
      }
    },
  });

  return new NextResponse(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      Connection: "keep-alive",
      "X-Voice-Engine": "gemini-live",
      "X-Voice-Gender": "female",
    },
  });
}
