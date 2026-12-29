import { NextResponse } from "next/server";
import { getCharacter } from "@/lib/characters";
import { getGeminiClient } from "@/lib/geminiServer";
import type { AIProviderId, CharacterId } from "@/lib/types";

const ALLOWED_GEMINI_MODELS = new Set(["gemini-helium", "gemini-3.5-flash-lite", "gemini-4-neon"]);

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

interface IncomingMessage {
  role: "user" | "assistant";
  content: string;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      characterId?: string;
      provider?: AIProviderId;
      model?: string;
      message?: string;
      history?: IncomingMessage[];
      memories?: string[];
      language?: "BN" | "EN" | "AR";
      emotion?: string;
      stream?: boolean;
      voiceMode?: boolean;
      lastGapMinutes?: number;
    };

    const rawCharId = String(body.characterId ?? "maya");
    if (!["lily", "emma", "jan", "jin", "maya"].includes(rawCharId)) {
      return NextResponse.json({ error: "Invalid character ID." }, { status: 400 });
    }
    const char = getCharacter(rawCharId as CharacterId);
    const userMessage = String(body.message ?? "").trim().slice(0, 4000);
    if (!userMessage) {
      return NextResponse.json({ error: "Message is required." }, { status: 400 });
    }

    const provider: AIProviderId = body.provider || "gemini";
    const wantStream = Boolean(body.stream);
    const voiceHint = body.voiceMode
      ? "VOICE & HEADPHONE MODE: Reply in 1-3 short, intimate, natural spoken sentences with gentle pauses ('...') and warm pacing (0.9x-1.0x), NO markdown bullets, NO asterisks, NO robotic filler—so it sounds softly magnetic and completely human in a natural female voice."
      : "STYLE & VARIETY: Keep replies short, lively, emotionally nuanced, and heartfelt. NEVER repeat your previous opening phrase or sentence structure. Pick up on mood, humor, sarcasm, and subtle hints, ask intriguing or caring questions naturally, and avoid robotic lists unless the user asks for step-by-step help or accounting details.";

    const history: IncomingMessage[] = Array.isArray(body.history)
      ? body.history
          .slice(-12)
          .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
          .map((m) => ({ role: m.role, content: m.content.slice(0, 1500) }))
      : [];
    const memories: string[] = Array.isArray(body.memories)
      ? body.memories.slice(-16).filter((x) => typeof x === "string").map((x) => x.slice(0, 240))
      : [];

    const gapMins = typeof body.lastGapMinutes === "number" && Number.isFinite(body.lastGapMinutes)
      ? Math.max(0, Math.round(body.lastGapMinutes))
      : 0;
    const delayedReplyHint =
      gapMins >= 25
        ? `Delayed reply context: The user came back after about ${gapMins >= 60 ? `${Math.round(gapMins / 60)} hour(s)` : `${gapMins} minutes`}. Start with a brief, cute, teasing romantic pout (হালকা অভিমান) in your own personality, then warmly forgive and draw them close.`
        : "";

    const langLine =
      body.language === "BN"
        ? "Preferred language: Warm, natural, charming everyday Bengali (বাংলা), unless the user writes purely in English or Arabic."
        : body.language === "AR"
        ? "Preferred language: Warm, natural, charming everyday Arabic (العربية), unless the user writes purely in English or Bengali."
        : "Preferred language: Warm, natural, charming everyday English, unless the user writes in Bengali or Arabic.";
    const emotionLine = body.emotion ? `Current mood/emotion expression: ${body.emotion}.` : "";
    const intelligenceLine =
      "ADULT ROMANTIC INTELLIGENCE: Read between the lines, mirror the user's energy respectfully, introduce fresh angles or playful teasing naturally, keep flirting tasteful and consensual (never sexually explicit), and always honor pauses and boundaries.";
    const memoryBlock =
      memories.length > 0
        ? `\nPersonal memories ONLY for ${char.name} (name, routine, likes/dislikes, past stories — weave naturally when relevant, never recite like a database):\n${memories.map((m) => `- ${m}`).join("\n")}`
        : "";

    const systemInstruction = [
      char.systemPrompt,
      langLine,
      emotionLine,
      voiceHint,
      intelligenceLine,
      delayedReplyHint,
      memoryBlock,
    ]
      .filter(Boolean)
      .join("\n");

    // Route 1: Google Gemini via @google/genai Interactions API
    if (provider === "gemini") {
      const ai = getGeminiClient();
      if (!ai) {
        return NextResponse.json(
          {
            error: "GEMINI_API_KEY is not configured in Settings -> Secrets. You can switch to Offline Mode or add the server secret.",
            code: "MISSING_KEY",
          },
          { status: 503 }
        );
      }
      const chosenModel =
        body.model && ALLOWED_GEMINI_MODELS.has(body.model) ? body.model : "gemini-helium";

      const conversationPrompt = [
        ...history.map((m) => `${m.role === "user" ? "User" : char.name}: ${m.content}`),
        `User: ${userMessage}`,
      ].join("\n");

      const genConfig =
        body.voiceMode && (chosenModel === "gemini-helium" || chosenModel === "gemini-3.5-flash-lite")
          ? { thinking_level: "minimal" as const }
          : undefined;

      if (wantStream) {
        const encoder = new TextEncoder();
        const stream = new ReadableStream({
          async start(controller) {
            try {
              const eventStream = await ai.interactions.create({
                model: chosenModel,
                input: conversationPrompt,
                system_instruction: systemInstruction,
                generation_config: genConfig,
                stream: true,
                store: false,
              });
              for await (const event of eventStream) {
                if (event.event_type === "step.delta" && event.delta.type === "text" && event.delta.text) {
                  controller.enqueue(
                    encoder.encode(`data: ${JSON.stringify({ type: "delta", text: event.delta.text })}\n\n`)
                  );
                }
              }
              controller.enqueue(
                encoder.encode(`data: ${JSON.stringify({ type: "done", provider: "gemini", model: chosenModel })}\n\n`)
              );
            } catch (err) {
              const message = err instanceof Error ? err.message : "Gemini streaming failed.";
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "error", error: message })}\n\n`));
            } finally {
              controller.close();
            }
          },
        });
        return new NextResponse(stream, {
          status: 200,
          headers: {
            "Content-Type": "text/event-stream; charset=utf-8",
            "Cache-Control": "no-store, no-transform",
            Connection: "keep-alive",
          },
        });
      }

      const interaction = await ai.interactions.create({
        model: chosenModel,
        input: conversationPrompt,
        system_instruction: systemInstruction,
        generation_config: genConfig,
        store: false,
      });

      const text = interaction.output_text?.trim();
      if (!text) {
        return NextResponse.json(
          { error: "Empty response received from Gemini." },
          { status: 502 }
        );
      }
      return NextResponse.json({ reply: text, provider: "gemini", model: chosenModel });
    }

    // Route 2: Anthropic Claude
    if (provider === "anthropic") {
      const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
      if (!apiKey) {
        return NextResponse.json(
          { error: "ANTHROPIC_API_KEY is not configured in Settings -> Secrets.", code: "MISSING_KEY" },
          { status: 503 }
        );
      }
      const r = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model: body.model || "claude-3-5-haiku-latest",
          max_tokens: body.voiceMode ? 240 : 700,
          system: systemInstruction,
          messages: [...history, { role: "user", content: userMessage }],
        }),
      });
      const data = await r.json();
      if (!r.ok) {
        return NextResponse.json(
          { error: data?.error?.message || `Anthropic error HTTP ${r.status}` },
          { status: r.status }
        );
      }
      const reply = data?.content?.[0]?.text?.trim() || "";
      return NextResponse.json({ reply, provider: "anthropic", model: body.model });
    }

    // Route 3: OpenAI-compatible providers (supports SSE streaming)
    const endpointMap: Record<string, { url: string; env: string; defaultModel: string }> = {
      openai: { url: "https://api.openai.com/v1/chat/completions", env: "OPENAI_API_KEY", defaultModel: "gpt-4o-mini" },
      groq: { url: "https://api.groq.com/openai/v1/chat/completions", env: "GROQ_API_KEY", defaultModel: "llama-3.3-70b-versatile" },
      deepseek: { url: "https://api.deepseek.com/v1/chat/completions", env: "DEEPSEEK_API_KEY", defaultModel: "deepseek-chat" },
      openrouter: { url: "https://openrouter.ai/api/v1/chat/completions", env: "OPENROUTER_API_KEY", defaultModel: "openai/gpt-4o-mini" },
      mistral: { url: "https://api.mistral.ai/v1/chat/completions", env: "MISTRAL_API_KEY", defaultModel: "mistral-small-latest" },
    };

    let targetUrl = "";
    let apiKey = "";
    let model = body.model || "";

    if (provider === "custom") {
      const base = process.env.CUSTOM_AI_BASE_URL?.trim() || "";
      if (!base || !isSafeExternalUrl(base)) {
        return NextResponse.json(
          { error: "CUSTOM_AI_BASE_URL is not configured with a valid public URL.", code: "MISSING_KEY" },
          { status: 503 }
        );
      }
      targetUrl = `${base.replace(/\/+$/, "")}/chat/completions`;
      apiKey = process.env.CUSTOM_AI_API_KEY?.trim() || "";
      model = process.env.CUSTOM_AI_MODEL?.trim() || model || "default";
    } else {
      const entry = endpointMap[provider];
      if (!entry) {
        return NextResponse.json({ error: `Unsupported chat provider: ${provider}` }, { status: 400 });
      }
      apiKey = process.env[entry.env]?.trim() || "";
      if (!apiKey) {
        return NextResponse.json(
          { error: `${entry.env} is not configured in Settings -> Secrets.`, code: "MISSING_KEY" },
          { status: 503 }
        );
      }
      targetUrl = entry.url;
      model = model || entry.defaultModel;
    }

    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

    const upstream = await fetch(targetUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: systemInstruction },
          ...history,
          { role: "user", content: userMessage },
        ],
        max_tokens: body.voiceMode ? 240 : 700,
        stream: wantStream,
      }),
    });

    if (!upstream.ok) {
      const data = await upstream.json().catch(() => ({}));
      return NextResponse.json(
        { error: data?.error?.message || `Upstream HTTP ${upstream.status}` },
        { status: upstream.status }
      );
    }

    if (wantStream && upstream.body) {
      const encoder = new TextEncoder();
      const decoder = new TextDecoder();
      const stream = new ReadableStream({
        async start(controller) {
          const reader = upstream.body!.getReader();
          let buffer = "";
          try {
            while (true) {
              const { value, done } = await reader.read();
              if (done) break;
              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split("\n");
              buffer = lines.pop() ?? "";
              for (const line of lines) {
                const trimmed = line.trim();
                if (!trimmed.startsWith("data:")) continue;
                const payload = trimmed.slice(5).trim();
                if (!payload || payload === "[DONE]") continue;
                try {
                  const parsed = JSON.parse(payload) as {
                    choices?: Array<{ delta?: { content?: string } }>;
                  };
                  const delta = parsed.choices?.[0]?.delta?.content;
                  if (delta) {
                    controller.enqueue(
                      encoder.encode(`data: ${JSON.stringify({ type: "delta", text: delta })}\n\n`)
                    );
                  }
                } catch {
                  // skip partial chunk
                }
              }
            }
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({ type: "done", provider, model })}\n\n`)
            );
          } catch (err) {
            const msg = err instanceof Error ? err.message : "Streaming error.";
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "error", error: msg })}\n\n`));
          } finally {
            controller.close();
          }
        },
      });
      return new NextResponse(stream, {
        status: 200,
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-store, no-transform",
          Connection: "keep-alive",
        },
      });
    }

    const data = await upstream.json();
    const reply = data?.choices?.[0]?.message?.content?.trim() || "";
    if (!reply) {
      return NextResponse.json({ error: "Upstream provider returned empty reply." }, { status: 502 });
    }
    return NextResponse.json({ reply, provider, model });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to reach AI provider.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
