import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { getCharacter } from "@/lib/characters";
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
      language?: "BN" | "EN";
      emotion?: string;
    };

    const rawCharId = String(body.characterId ?? "maya");
    if (!["lily", "emma", "jan", "maya"].includes(rawCharId)) {
      return NextResponse.json({ error: "Invalid character ID." }, { status: 400 });
    }
    const char = getCharacter(rawCharId as CharacterId);
    const userMessage = String(body.message ?? "").trim().slice(0, 4000);
    if (!userMessage) {
      return NextResponse.json({ error: "Message is required." }, { status: 400 });
    }

    const provider: AIProviderId = body.provider || "gemini";
    const history: IncomingMessage[] = Array.isArray(body.history)
      ? body.history
          .slice(-12)
          .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
          .map((m) => ({ role: m.role, content: m.content.slice(0, 1500) }))
      : [];
    const memories: string[] = Array.isArray(body.memories)
      ? body.memories.slice(-16).filter((x) => typeof x === "string").map((x) => x.slice(0, 240))
      : [];

    const langLine =
      body.language === "BN"
        ? "Preferred language: Natural Bengali (বাংলা), unless the user writes purely in English."
        : "Preferred language: Natural English, unless the user writes in Bengali.";
    const emotionLine = body.emotion ? `Current mood/emotion expression: ${body.emotion}.` : "";
    const memoryBlock =
      memories.length > 0
        ? `\nIsolated memory belonging ONLY to ${char.name}:\n${memories.map((m) => `- ${m}`).join("\n")}`
        : "";

    const systemInstruction = `${char.systemPrompt}\n${langLine}\n${emotionLine}${memoryBlock}`;

    // Route 1: Google Gemini via @google/genai Interactions API
    if (provider === "gemini") {
      const apiKey = process.env.GEMINI_API_KEY?.trim();
      if (!apiKey) {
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

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { "User-Agent": "aistudio-build" } },
      });

      const conversationPrompt = [
        ...history.map((m) => `${m.role === "user" ? "User" : char.name}: ${m.content}`),
        `User: ${userMessage}`,
      ].join("\n");

      const interaction = await ai.interactions.create({
        model: chosenModel,
        input: conversationPrompt,
        system_instruction: systemInstruction,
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
          max_tokens: 700,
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

    // Route 3: OpenAI-compatible providers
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
        max_tokens: 700,
      }),
    });
    const data = await upstream.json();
    if (!upstream.ok) {
      return NextResponse.json(
        { error: data?.error?.message || `Upstream HTTP ${upstream.status}` },
        { status: upstream.status }
      );
    }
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
