import crypto from "crypto";
import WebSocket from "ws";
import { isMaleVoiceName, sanitizeTextForSpeech } from "@/lib/voices";
import type { AppLanguage } from "@/lib/types";

const EDGE_WSS_BASE =
  "wss://api.msedgeservices.com/tts/cognitiveservices/websocket/v1";
const EDGE_VOICE_LIST_URL =
  "https://speech.platform.bing.com/consumer/speech/synthesize/readaloud/voices/list?trustedclienttoken=6A5AA1D4EAFF4E9FB37E23D68491D6F4";
const EDGE_SUBSCRIPTION_KEY = "6A5AA1D4EAFF4E9FB37E23D68491D6F4";
const CHROMIUM_FULL_VERSION = "143.0.3650.75";
const SEC_MS_GEC_VERSION = `1-${CHROMIUM_FULL_VERSION}`;
const WIN_EPOCH_SEC = 11644473600;
const EDGE_ORIGIN = "chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold";
const EDGE_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0";

/**
 * Verified female-only Microsoft Edge Neural voices.
 * Bangla strictly uses bn-BD-NabanitaNeural per user specification.
 */
export const EDGE_FEMALE_VOICE_ALLOWLIST = new Set<string>([
  "bn-BD-NabanitaNeural",
  "en-US-JennyNeural",
  "en-US-AriaNeural",
  "en-US-AmberNeural",
  "en-US-SaraNeural",
  "en-US-MichelleNeural",
  "ar-EG-SalmaNeural",
  "ar-SA-ZariyahNeural",
  "ar-LB-LaylaNeural",
  "ar-AE-FatimaNeural",
]);

const VOICE_FALLBACK_BY_LANG: Record<AppLanguage, string[]> = {
  BN: ["bn-BD-NabanitaNeural"],
  EN: ["en-US-JennyNeural", "en-US-AriaNeural"],
  AR: ["ar-SA-ZariyahNeural", "ar-EG-SalmaNeural"],
};

let clockSkewSeconds = 0;
let lastClockSyncMs = 0;

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function generateSecMsGec(): string {
  let ticks = Math.floor(Date.now() / 1000 + clockSkewSeconds) + WIN_EPOCH_SEC;
  ticks -= ticks % 300;
  ticks *= 1e7;
  return crypto
    .createHash("sha256")
    .update(`${ticks.toFixed(0)}${EDGE_SUBSCRIPTION_KEY}`, "ascii")
    .digest("hex")
    .toUpperCase();
}

function generateMuid(): string {
  return crypto.randomBytes(16).toString("hex").toUpperCase();
}

function generateConnectionId(): string {
  return crypto.randomUUID().replace(/-/g, "");
}

async function syncClockSkewIfNeeded(): Promise<void> {
  const now = Date.now();
  if (now - lastClockSyncMs < 5 * 60 * 1000) return;
  lastClockSyncMs = now;
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 3000);
  try {
    const res = await fetch(EDGE_VOICE_LIST_URL, {
      method: "HEAD",
      signal: ac.signal,
    });
    const serverDateStr = res.headers.get("date");
    if (serverDateStr) {
      const serverMs = Date.parse(serverDateStr);
      if (Number.isFinite(serverMs)) {
        clockSkewSeconds = (serverMs - Date.now()) / 1000;
      }
    }
  } catch {
    // Non-fatal: keep existing skew (0s on accurate system clocks)
  } finally {
    clearTimeout(timer);
  }
}

export class EdgeTtsError extends Error {
  readonly status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = "EdgeTtsError";
    this.status = status;
  }
}

function extractXmlLang(voiceName: string): string {
  const m = voiceName.match(/^([a-z]{2}-[A-Z]{2})-/);
  return m ? m[1] : "en-US";
}

function clampProsodyPercent(raw: string | undefined, min: number, max: number): string {
  if (!raw) return "+0%";
  const m = raw.trim().match(/^([+-]?\d{1,2})%$/);
  if (!m) return "+0%";
  const n = Math.min(max, Math.max(min, Number(m[1])));
  return `${n >= 0 ? "+" : ""}${n}%`;
}

function synthesizeOnce(params: {
  text: string;
  voice: string;
  pitch: string;
  rate: string;
  timeoutMs: number;
}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const connId = generateConnectionId();
    const muid = generateMuid();
    const gec = generateSecMsGec();
    const url = `${EDGE_WSS_BASE}?Ocp-Apim-Subscription-Key=${EDGE_SUBSCRIPTION_KEY}&ConnectionId=${connId}&Sec-MS-GEC=${gec}&Sec-MS-GEC-Version=${SEC_MS_GEC_VERSION}`;

    const ws = new WebSocket(url, {
      headers: {
        Pragma: "no-cache",
        "Cache-Control": "no-cache",
        Origin: EDGE_ORIGIN,
        "User-Agent": EDGE_UA,
        "Accept-Language": "en-US,en;q=0.9",
        Cookie: `muid=${muid};`,
      },
    });

    const audioChunks: Buffer[] = [];

    const finish = (err?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      ws.removeAllListeners();
      ws.on("error", () => {});
      try {
        if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
          ws.terminate();
        }
      } catch {
        // ignore
      }
      if (err) {
        reject(err);
      } else {
        const audio = Buffer.concat(audioChunks);
        if (audio.byteLength === 0) {
          reject(new EdgeTtsError("Edge TTS returned empty audio."));
        } else {
          resolve(audio);
        }
      }
    };

    const timer = setTimeout(() => {
      finish(new EdgeTtsError("Edge TTS timed out.", 504));
    }, params.timeoutMs);

    ws.on("unexpected-response", (_req, res) => {
      try {
        res.resume();
      } catch {
        // ignore
      }
      finish(
        new EdgeTtsError(
          `Edge TTS handshake rejected (HTTP ${res.statusCode || 502}).`,
          res.statusCode || 502
        )
      );
    });

    ws.on("error", (err) => {
      finish(new EdgeTtsError(err.message || "Edge TTS WebSocket error.", 502));
    });

    ws.on("open", () => {
      try {
        const ts = new Date().toUTCString();
        ws.send(
          `X-Timestamp:${ts}\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n{"context":{"synthesis":{"audio":{"metadataoptions":{"sentenceBoundaryEnabled":"false","wordBoundaryEnabled":"false"},"outputFormat":"audio-24khz-48kbitrate-mono-mp3"}}}}`
        );
        const reqId = generateConnectionId();
        const xmlLang = extractXmlLang(params.voice);
        const ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${xmlLang}"><voice name="${params.voice}"><prosody pitch="${params.pitch}" rate="${params.rate}" volume="+0%">${escapeXml(params.text)}</prosody></voice></speak>`;
        ws.send(
          `X-RequestId:${reqId}\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:${ts}Z\r\nPath:ssml\r\n\r\n${ssml}`
        );
      } catch (err) {
        finish(
          new EdgeTtsError(err instanceof Error ? err.message : "Failed to send SSML to Edge TTS.")
        );
      }
    });

    ws.on("message", (data, isBinary) => {
      if (isBinary) {
        const buf = Buffer.isBuffer(data) ? data : Buffer.from(data as ArrayBuffer);
        if (buf.byteLength > 2) {
          const headerLen = buf.readUInt16BE(0);
          if (2 + headerLen < buf.byteLength) {
            audioChunks.push(buf.subarray(2 + headerLen));
          }
        }
      } else {
        const msg = data.toString("utf8");
        if (msg.includes("Path:turn.end")) {
          finish();
        }
      }
    });

    ws.on("close", (code) => {
      if (!settled) {
        if (audioChunks.length > 0) {
          finish();
        } else {
          finish(new EdgeTtsError(`Edge TTS connection closed early (${code}).`, 502));
        }
      }
    });
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export interface EdgeSynthesisRequest {
  text: string;
  voice: string;
  lang: AppLanguage;
  pitch?: string;
  rate?: string;
}

export interface EdgeSynthesisResult {
  audio: Buffer;
  voice: string;
}

/**
 * Synthesizes natural female speech via Microsoft Edge TTS (Free) with
 * automatic retry on transient 429/socket errors and strict female-only allowlist.
 */
export async function synthesizeEdgeTts(
  req: EdgeSynthesisRequest
): Promise<EdgeSynthesisResult> {
  const cleanText = sanitizeTextForSpeech(req.text).slice(0, 1200);
  if (!cleanText) {
    throw new EdgeTtsError("Empty text after sanitization.", 400);
  }

  // Enforce strict female-only voice selection
  const preferredVoice =
    EDGE_FEMALE_VOICE_ALLOWLIST.has(req.voice) && !isMaleVoiceName(req.voice)
      ? req.voice
      : VOICE_FALLBACK_BY_LANG[req.lang][0];

  const candidateVoices = Array.from(
    new Set([preferredVoice, ...VOICE_FALLBACK_BY_LANG[req.lang]])
  );

  // Keep pitch non-masculine (+0% to +14%) and rate natural (-14% to +10%)
  const safePitch = clampProsodyPercent(req.pitch, 0, 14);
  const safeRate = clampProsodyPercent(req.rate, -14, 10);

  await syncClockSkewIfNeeded();

  let lastErr: Error = new EdgeTtsError("Edge TTS failed.");
  const maxAttempts = 4;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const voice = candidateVoices[Math.min(attempt, candidateVoices.length - 1)];
    try {
      const audio = await synthesizeOnce({
        text: cleanText,
        voice,
        pitch: safePitch,
        rate: safeRate,
        timeoutMs: 9000,
      });
      return { audio, voice };
    } catch (err) {
      lastErr = err instanceof Error ? err : new EdgeTtsError("Edge TTS error.");
      const isRetryable =
        err instanceof EdgeTtsError
          ? err.status === 429 || err.status === 502 || err.status === 504 || !err.status
          : true;
      if (!isRetryable || attempt === maxAttempts - 1) {
        break;
      }
      await sleep(attempt === 0 ? 300 : attempt === 1 ? 650 : 1050);
    }
  }

  throw lastErr;
}
