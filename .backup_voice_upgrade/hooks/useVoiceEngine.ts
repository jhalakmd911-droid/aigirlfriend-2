"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  clampFemininePitch,
  clampNaturalSpeechRate,
  getVoiceProfile,
  isKnownFemaleVoiceName,
  isMaleVoiceName,
  isNeutralBanglaVoiceName,
  sanitizeTextForSpeech,
} from "@/lib/voices";
import type { CharacterId, VoiceEngineKind, VoiceInteractionMode } from "@/lib/types";

interface SpeechRecognitionAlternative {
  transcript: string;
}

interface SpeechRecognitionResult {
  isFinal: boolean;
  0: SpeechRecognitionAlternative;
}

interface SpeechRecognitionEventLike {
  resultIndex?: number;
  results: ArrayLike<SpeechRecognitionResult>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

export interface SpeakOptions {
  characterId: CharacterId;
  lang: "BN" | "EN";
  emotion?: string;
  pitch?: number;
  rate?: number;
  voiceName?: string;
  tryCloudTTS?: boolean;
  preferredEngine?: "auto" | "azure" | "gemini" | "elevenlabs";
  onDone?: () => void;
}

interface VoicePickResult {
  voice?: SpeechSynthesisVoice;
  blockedMaleOnly: boolean;
}

function waitForVoices(maxWaitMs = 450): Promise<SpeechSynthesisVoice[]> {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return Promise.resolve([]);
  }
  const existing = window.speechSynthesis.getVoices();
  if (existing.length > 0) return Promise.resolve(existing);

  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      window.speechSynthesis.removeEventListener("voiceschanged", onChanged);
      resolve(window.speechSynthesis.getVoices());
    };
    const onChanged = () => finish();
    window.speechSynthesis.addEventListener("voiceschanged", onChanged);
    window.setTimeout(finish, maxWaitMs);
  });
}

function pickFemaleVoice(
  available: SpeechSynthesisVoice[],
  isBengali: boolean,
  charId: CharacterId,
  preferredName?: string
): VoicePickResult {
  const safeAll = available.filter((v) => !isMaleVoiceName(v.name) && !isMaleVoiceName(v.voiceURI || ""));

  // Strictly reject any saved/selected male voice name
  if (preferredName && !isMaleVoiceName(preferredName)) {
    const exact = safeAll.find((v) => v.name === preferredName);
    if (exact && (!isBengali || exact.lang.toLowerCase().startsWith("bn") || isKnownFemaleVoiceName(exact.name))) {
      return { voice: exact, blockedMaleOnly: false };
    }
  }

  const profile = getVoiceProfile(charId);
  const langMatchAll = available.filter((v) =>
    isBengali ? v.lang.toLowerCase().startsWith("bn") : v.lang.toLowerCase().startsWith("en")
  );
  const langSafe = langMatchAll.filter(
    (v) => !isMaleVoiceName(v.name) && !isMaleVoiceName(v.voiceURI || "")
  );

  // If the device ONLY has explicitly male voices for this language, block male playback strictly
  if (langMatchAll.length > 0 && langSafe.length === 0) {
    return { voice: undefined, blockedMaleOnly: true };
  }

  // Prefer verified female voices for the target language first
  const langChosen =
    langSafe.find((v) => isKnownFemaleVoiceName(v.name) && profile.browserVoiceHints.test(v.name)) ??
    langSafe.find((v) => isKnownFemaleVoiceName(v.name)) ??
    langSafe.find((v) => isKnownFemaleVoiceName(v.voiceURI || "")) ??
    langSafe.find((v) => profile.browserVoiceHints.test(v.name)) ??
    langSafe.find((v) => /google|natural|neural/i.test(v.name)) ??
    langSafe[0];

  if (langChosen) return { voice: langChosen, blockedMaleOnly: false };

  // If no Bengali voice exists on the device at all, prefer a known female Indic/English voice
  // rather than letting the browser fall back to an unknown OS male default voice.
  const anyFemale =
    safeAll.find(
      (v) =>
        isKnownFemaleVoiceName(v.name) &&
        (isBengali ? /bn|hi|in/i.test(v.lang) : /en/i.test(v.lang))
    ) ?? safeAll.find((v) => isKnownFemaleVoiceName(v.name));

  if (anyFemale) return { voice: anyFemale, blockedMaleOnly: false };

  // Refuse playback if every voice on the device is male-only
  if (available.length > 0 && safeAll.length === 0) {
    return { voice: undefined, blockedMaleOnly: true };
  }
  return { voice: safeAll[0], blockedMaleOnly: false };
}

function base64Pcm16ToFloat32(b64: string): Float32Array {
  const bin = atob(b64);
  const len = bin.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
  const view = new DataView(bytes.buffer);
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const out = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    out[i] = view.getInt16(i * 2, true) / 32768;
  }
  return out;
}

export function useVoiceEngine() {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [activeEngine, setActiveEngine] = useState<VoiceEngineKind>("idle");
  const [interactionMode, setInteractionMode] = useState<VoiceInteractionMode>("hands-free");
  const [handsFreeActive, setHandsFreeActive] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [vadDetected, setVadDetected] = useState(false);
  const [volume, setVolumeState] = useState(1);
  const volumeRef = useRef(1);

  const setVolume = useCallback((next: number) => {
    const clamped = Math.min(1, Math.max(0, next));
    volumeRef.current = clamped;
    setVolumeState(clamped);
    if (audioElRef.current) {
      audioElRef.current.volume = clamped;
    }
    if (liveGainRef.current) {
      liveGainRef.current.gain.value = clamped;
    }
  }, []);

  // Live amplitude ref read directly by Character3DStage at 60fps (no React re-render overhead)
  const audioLevelRef = useRef(0);

  // Single-speaker playback generation guard (guarantees NO overlapping voices)
  const playbackGenRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const liveAudioCtxRef = useRef<AudioContext | null>(null);
  const liveAnalyserRef = useRef<AnalyserNode | null>(null);
  const liveGainRef = useRef<GainNode | null>(null);
  const liveSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const liveNextTimeRef = useRef(0);
  const ttsPulseTimerRef = useRef<number | null>(null);
  const queueRef = useRef<Array<{ text: string; opts: SpeakOptions }>>([]);
  const queueRunningRef = useRef(false);

  // Mic / VAD / Continuous STT refs
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micCtxRef = useRef<AudioContext | null>(null);
  const vadRafRef = useRef<number | null>(null);
  const vadSpeechFramesRef = useRef(0);
  const handsFreeRef = useRef(false);
  const isSpeakingRef = useRef(false);
  const isListeningRef = useRef(false);
  const lastBargeInRef = useRef(0);

  useEffect(() => {
    isSpeakingRef.current = isSpeaking;
  }, [isSpeaking]);

  useEffect(() => {
    isListeningRef.current = isListening;
  }, [isListening]);

  useEffect(() => {
    handsFreeRef.current = handsFreeActive;
  }, [handsFreeActive]);

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    // Never expose male voices in dropdowns or pickers
    const refresh = () => {
      const onlySafe = window.speechSynthesis
        .getVoices()
        .filter((v) => !isMaleVoiceName(v.name) && !isMaleVoiceName(v.voiceURI || ""));
      setVoices(onlySafe);
    };
    refresh();
    window.speechSynthesis.addEventListener("voiceschanged", refresh);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", refresh);
  }, []);

  const clearTtsPulse = useCallback(() => {
    if (ttsPulseTimerRef.current !== null) {
      window.clearInterval(ttsPulseTimerRef.current);
      ttsPulseTimerRef.current = null;
    }
  }, []);

  const ensureAudioCtx = useCallback((): AudioContext | null => {
    if (typeof window === "undefined") return null;
    try {
      if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
        audioCtxRef.current = new AudioContext();
      }
      if (audioCtxRef.current.state === "suspended") {
        void audioCtxRef.current.resume().catch(() => {});
      }
      return audioCtxRef.current;
    } catch {
      return null;
    }
  }, []);

  const ensureLiveCtx = useCallback((): { ctx: AudioContext; analyser: AnalyserNode } | null => {
    if (typeof window === "undefined") return null;
    try {
      if (!liveAudioCtxRef.current || liveAudioCtxRef.current.state === "closed") {
        const ctx = new AudioContext({ sampleRate: 24000 });
        const analyser = ctx.createAnalyser();
        const gain = ctx.createGain();
        gain.gain.value = volumeRef.current;
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.65;
        analyser.connect(gain);
        gain.connect(ctx.destination);
        liveAudioCtxRef.current = ctx;
        liveAnalyserRef.current = analyser;
        liveGainRef.current = gain;
      }
      if (liveAudioCtxRef.current.state === "suspended") {
        void liveAudioCtxRef.current.resume().catch(() => {});
      }
      return liveAnalyserRef.current
        ? { ctx: liveAudioCtxRef.current, analyser: liveAnalyserRef.current }
        : null;
    } catch {
      return null;
    }
  }, []);

  // Poll RMS amplitude from an AnalyserNode into audioLevelRef for real-time 3D lip sync
  const meterStopRef = useRef<(() => void) | null>(null);
  const startAnalyserMeter = useCallback((analyser: AnalyserNode, gen: number) => {
    meterStopRef.current?.();
    const data = new Uint8Array(analyser.frequencyBinCount);
    let active = true;
    let raf = 0;

    const loop = () => {
      if (!active || playbackGenRef.current !== gen) {
        audioLevelRef.current = 0;
        return;
      }
      analyser.getByteTimeDomainData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) {
        const v = (data[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / data.length);
      audioLevelRef.current = Math.min(1, rms * 3.8);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    meterStopRef.current = () => {
      active = false;
      cancelAnimationFrame(raf);
      audioLevelRef.current = 0;
    };
  }, []);

  const stopSpeaking = useCallback(() => {
    playbackGenRef.current += 1;
    queueRef.current = [];
    queueRunningRef.current = false;

    abortControllerRef.current?.abort();
    abortControllerRef.current = null;

    meterStopRef.current?.();
    meterStopRef.current = null;
    clearTtsPulse();

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }

    if (audioElRef.current) {
      try {
        audioElRef.current.pause();
        audioElRef.current.src = "";
      } catch {
        // ignore
      }
      audioElRef.current = null;
    }

    for (const src of liveSourcesRef.current) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // ignore
      }
    }
    liveSourcesRef.current = [];
    liveNextTimeRef.current = 0;

    audioLevelRef.current = 0;
    setIsSpeaking(false);
    setActiveEngine("idle");
  }, [clearTtsPulse]);

  const speakBrowserTTS = useCallback(
    async (text: string, opts: SpeakOptions, gen: number): Promise<void> => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        setVoiceError("Speech synthesis is not supported in this browser.");
        return;
      }
      if (playbackGenRef.current !== gen) return;

      const cleanText = sanitizeTextForSpeech(text);
      if (!cleanText) return;

      const available = await waitForVoices(450);
      if (playbackGenRef.current !== gen) return;

      await new Promise<void>((resolve) => {
        const profile = getVoiceProfile(opts.characterId);
        const utter = new SpeechSynthesisUtterance(cleanText);
        const isBengali = opts.lang === "BN" || /[\u0980-\u09FF]/.test(cleanText);

        const pick = pickFemaleVoice(available, isBengali, opts.characterId, opts.voiceName);
        if (pick.blockedMaleOnly) {
          setVoiceError(
            isBengali
              ? "এই ডিভাইসে শুধু পুরুষ কণ্ঠ পাওয়া গেছে, তাই নারী কণ্ঠের নিরাপত্তায় ভয়েস বন্ধ রাখা হয়েছে। Online Mode চালু করুন।"
              : "Only a male system voice was found, so playback was blocked to keep female-only voices."
          );
          resolve();
          return;
        }

        if (pick.voice) {
          utter.voice = pick.voice;
          // Match utter.lang to the picked female voice so Android/Chrome never swaps back to a male default
          utter.lang = pick.voice.lang || (isBengali ? "bn-BD" : "en-US");
        } else {
          utter.lang = isBengali ? "bn-BD" : "en-US";
        }

        let targetPitch = clampFemininePitch(opts.pitch, profile.browserPitch);
        // Gentle feminine lift if Android only provides an unlabeled generic Bengali voice
        if (pick.voice && isNeutralBanglaVoiceName(pick.voice.name)) {
          targetPitch = Math.min(1.28, Math.max(targetPitch, 1.14));
        }
        utter.pitch = targetPitch;
        utter.rate = clampNaturalSpeechRate(opts.rate, profile.browserRate);
        utter.volume = volumeRef.current;

        let boundaryEnergy = 0.6;
        utter.onboundary = () => {
          boundaryEnergy = 0.85 + Math.random() * 0.15;
        };

        utter.onstart = () => {
          if (playbackGenRef.current !== gen) {
            window.speechSynthesis.cancel();
            resolve();
            return;
          }
          setIsSpeaking(true);
          setActiveEngine("browser-offline");
          clearTtsPulse();
          ttsPulseTimerRef.current = window.setInterval(() => {
            if (playbackGenRef.current !== gen) {
              clearTtsPulse();
              audioLevelRef.current = 0;
              return;
            }
            const t = performance.now() * 0.001;
            const wave = Math.max(0.08, Math.sin(t * 14) * 0.4 + Math.sin(t * 23) * 0.3 + 0.35);
            audioLevelRef.current = Math.min(1, wave * boundaryEnergy);
            boundaryEnergy = Math.max(0.48, boundaryEnergy * 0.93);
          }, 45);
        };

        const finish = () => {
          clearTtsPulse();
          audioLevelRef.current = 0;
          if (playbackGenRef.current === gen) {
            setIsSpeaking(false);
            setActiveEngine("idle");
          }
          resolve();
        };

        utter.onend = finish;
        utter.onerror = finish;

        try {
          if (window.speechSynthesis.paused) {
            window.speechSynthesis.resume();
          }
        } catch {
          // ignore
        }
        window.setTimeout(() => {
          if (playbackGenRef.current !== gen) {
            resolve();
            return;
          }
          try {
            window.speechSynthesis.speak(utter);
          } catch {
            finish();
          }
        }, 28);
      });
    },
    [clearTtsPulse]
  );

  const playSingleUtterance = useCallback(
    async (text: string, opts: SpeakOptions, gen: number): Promise<void> => {
      if (muted || !text.trim() || typeof window === "undefined") return;
      if (playbackGenRef.current !== gen) return;

      const isOnlineNet = typeof navigator === "undefined" || navigator.onLine;
      const shouldTryCloud = Boolean(opts.tryCloudTTS && isOnlineNet);

      if (shouldTryCloud) {
        const ac = new AbortController();
        abortControllerRef.current = ac;
        try {
          const res = await fetch("/api/speak", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              text,
              characterId: opts.characterId,
              lang: opts.lang,
              emotion: opts.emotion,
              preferredEngine: opts.preferredEngine || "auto",
            }),
            signal: ac.signal,
          });
          if (playbackGenRef.current !== gen) return;

          if (res.ok && res.headers.get("content-type")?.includes("audio")) {
            const genderHeader = (res.headers.get("x-voice-gender") || "").toLowerCase();
            if (genderHeader && genderHeader !== "female") {
              // Strict guard: never play non-female audio
              await speakBrowserTTS(text, opts, gen);
              return;
            }
            const engineHeader = res.headers.get("x-voice-engine") as VoiceEngineKind | null;
            const blob = await res.blob();
            if (playbackGenRef.current !== gen) return;
            const url = URL.createObjectURL(blob);
            const audio = new Audio(url);
            audio.crossOrigin = "anonymous";
            audio.volume = volumeRef.current;
            audioElRef.current = audio;

            // Attach RMS analyser for authentic audio-synced 3D lip sync
            const ctx = ensureAudioCtx();
            let analyser: AnalyserNode | null = null;
            if (ctx) {
              try {
                const src = ctx.createMediaElementSource(audio);
                analyser = ctx.createAnalyser();
                analyser.fftSize = 256;
                analyser.smoothingTimeConstant = 0.65;
                src.connect(analyser);
                analyser.connect(ctx.destination);
              } catch {
                analyser = null;
              }
            }

            await new Promise<void>((resolve) => {
              const cleanup = () => {
                meterStopRef.current?.();
                meterStopRef.current = null;
                audioLevelRef.current = 0;
                URL.revokeObjectURL(url);
                if (audioElRef.current === audio) audioElRef.current = null;
                if (playbackGenRef.current === gen) {
                  setIsSpeaking(false);
                  setActiveEngine("idle");
                }
                resolve();
              };

              audio.onplay = () => {
                if (playbackGenRef.current !== gen) {
                  audio.pause();
                  cleanup();
                  return;
                }
                setIsSpeaking(true);
                setActiveEngine(engineHeader || "azure-neural");
                if (analyser) {
                  startAnalyserMeter(analyser, gen);
                } else {
                  clearTtsPulse();
                  ttsPulseTimerRef.current = window.setInterval(() => {
                    const t = performance.now() * 0.001;
                    audioLevelRef.current = Math.max(
                      0.1,
                      Math.sin(t * 15) * 0.45 + Math.sin(t * 25) * 0.25 + 0.35
                    );
                  }, 45);
                }
              };
              audio.onended = cleanup;
              audio.onerror = cleanup;
              void audio.play().catch(cleanup);
            });
            return;
          }
        } catch (err) {
          if (err instanceof DOMException && err.name === "AbortError") return;
          // Graceful fallback to offline female TTS
        } finally {
          if (abortControllerRef.current === ac) abortControllerRef.current = null;
        }
      }

      if (playbackGenRef.current !== gen) return;
      await speakBrowserTTS(text, opts, gen);
    },
    [clearTtsPulse, ensureAudioCtx, muted, speakBrowserTTS, startAnalyserMeter]
  );

  const speak = useCallback(
    async (text: string, opts: SpeakOptions) => {
      if (muted || !text.trim() || typeof window === "undefined") return;
      stopSpeaking();
      setVoiceError(null);
      const gen = playbackGenRef.current;
      await playSingleUtterance(text, opts, gen);
      if (playbackGenRef.current === gen) {
        opts.onDone?.();
      }
    },
    [muted, playSingleUtterance, stopSpeaking]
  );

  // Sentence-level streaming TTS queue (starts speaking sentence 1 while sentence 2 streams!)
  const pumpQueue = useCallback(
    async (gen: number) => {
      if (queueRunningRef.current) return;
      queueRunningRef.current = true;
      let lastOpts: SpeakOptions | null = null;
      while (queueRef.current.length > 0 && playbackGenRef.current === gen) {
        const item = queueRef.current.shift()!;
        lastOpts = item.opts;
        await playSingleUtterance(item.text, item.opts, gen);
      }
      queueRunningRef.current = false;
      if (playbackGenRef.current === gen) {
        setIsSpeaking(false);
        setActiveEngine("idle");
        lastOpts?.onDone?.();
      }
    },
    [playSingleUtterance]
  );

  const enqueueSpeech = useCallback(
    (text: string, opts: SpeakOptions, reset = false) => {
      if (muted || !text.trim() || typeof window === "undefined") return;
      if (reset) {
        stopSpeaking();
      }
      const gen = playbackGenRef.current;
      queueRef.current.push({ text: text.trim(), opts });
      void pumpQueue(gen);
    },
    [muted, pumpQueue, stopSpeaking]
  );

  // Real-time Gemini Live API (gemini-4-live) 24kHz PCM streaming turn
  const speakWithGeminiLive = useCallback(
    async (params: {
      characterId: CharacterId;
      message: string;
      lang: "BN" | "EN";
      emotion: string;
      memories: string[];
      onTranscript?: (delta: string) => void;
      onDone?: () => void;
    }): Promise<{ ok: boolean; text: string; error?: string }> => {
      stopSpeaking();
      setVoiceError(null);
      const gen = playbackGenRef.current;
      const ac = new AbortController();
      abortControllerRef.current = ac;

      const liveAudio = ensureLiveCtx();
      let fullText = "";

      try {
        const res = await fetch("/api/live", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            characterId: params.characterId,
            message: params.message,
            language: params.lang,
            emotion: params.emotion,
            memories: params.memories,
          }),
          signal: ac.signal,
        });

        if (!res.ok || !res.body) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          return { ok: false, text: "", error: data.error || `Live API HTTP ${res.status}` };
        }

        if (liveAudio) {
          liveNextTimeRef.current = liveAudio.ctx.currentTime + 0.05;
          startAnalyserMeter(liveAudio.analyser, gen);
        }

        setIsSpeaking(true);
        setActiveEngine("gemini-live");

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          if (playbackGenRef.current !== gen) break;
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split("\n\n");
          buffer = frames.pop() ?? "";

          for (const frame of frames) {
            const line = frame.trim();
            if (!line.startsWith("data:")) continue;
            const jsonStr = line.slice(5).trim();
            if (!jsonStr) continue;
            let event: {
              type?: string;
              text?: string;
              data?: string;
              sampleRate?: number;
              error?: string;
            };
            try {
              event = JSON.parse(jsonStr);
            } catch {
              continue;
            }

            if (event.type === "error") {
              return { ok: false, text: fullText, error: event.error || "Gemini Live error." };
            }
            if ((event.type === "transcript" || event.type === "text") && event.text) {
              fullText += event.text;
              params.onTranscript?.(event.text);
            }
            if (event.type === "audio" && event.data && liveAudio && !muted) {
              const samples = base64Pcm16ToFloat32(event.data);
              if (samples.length > 0) {
                const audioBuffer = liveAudio.ctx.createBuffer(
                  1,
                  samples.length,
                  event.sampleRate || 24000
                );
                audioBuffer.getChannelData(0).set(samples);
                const src = liveAudio.ctx.createBufferSource();
                src.buffer = audioBuffer;
                src.connect(liveAudio.analyser);
                const startAt = Math.max(liveAudio.ctx.currentTime, liveNextTimeRef.current);
                src.start(startAt);
                liveNextTimeRef.current = startAt + audioBuffer.duration;
                liveSourcesRef.current.push(src);
              }
            }
            if (event.type === "interrupted") {
              stopSpeaking();
              return { ok: true, text: fullText };
            }
          }
        }

        // Wait cleanly until the last scheduled PCM chunk finishes playing
        if (liveAudio && playbackGenRef.current === gen) {
          const remainingMs = Math.max(
            0,
            (liveNextTimeRef.current - liveAudio.ctx.currentTime) * 1000
          );
          if (remainingMs > 0) {
            await new Promise((r) => setTimeout(r, remainingMs + 60));
          }
        }

        if (playbackGenRef.current === gen) {
          meterStopRef.current?.();
          meterStopRef.current = null;
          audioLevelRef.current = 0;
          setIsSpeaking(false);
          setActiveEngine("idle");
          params.onDone?.();
        }
        return { ok: true, text: fullText };
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return { ok: true, text: fullText };
        }
        if (playbackGenRef.current === gen) {
          meterStopRef.current?.();
          audioLevelRef.current = 0;
          setIsSpeaking(false);
          setActiveEngine("idle");
        }
        return {
          ok: false,
          text: fullText,
          error: err instanceof Error ? err.message : "Gemini Live connection error.",
        };
      } finally {
        if (abortControllerRef.current === ac) abortControllerRef.current = null;
      }
    },
    [ensureLiveCtx, muted, startAnalyserMeter, stopSpeaking]
  );

  const stopMicMonitor = useCallback(() => {
    if (vadRafRef.current !== null) {
      cancelAnimationFrame(vadRafRef.current);
      vadRafRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (micCtxRef.current && micCtxRef.current.state !== "closed") {
      void micCtxRef.current.close().catch(() => {});
      micCtxRef.current = null;
    }
    vadSpeechFramesRef.current = 0;
    setMicLevel(0);
    setVadDetected(false);
  }, []);

  // Real-time Microphone Capture + Echo Cancellation + Noise Suppression + VAD Barge-In
  const startMicMonitor = useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) return false;
    if (micStreamRef.current) return true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      micStreamRef.current = stream;
      const ctx = new AudioContext();
      micCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.55;
      source.connect(analyser);

      const data = new Uint8Array(analyser.frequencyBinCount);
      let lastUiUpdate = 0;

      const tick = () => {
        if (!micStreamRef.current) return;
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / data.length);
        const pct = Math.min(100, Math.round(rms * 320));
        const speakingThreshold = isSpeakingRef.current ? 0.14 : 0.055;
        const isVoice = rms > speakingThreshold;

        if (isVoice) {
          vadSpeechFramesRef.current += 1;
        } else {
          vadSpeechFramesRef.current = Math.max(0, vadSpeechFramesRef.current - 2);
        }

        // Barge-In Interruption: sustained speech while AI is talking interrupts AI immediately!
        const now = performance.now();
        if (
          handsFreeRef.current &&
          isSpeakingRef.current &&
          vadSpeechFramesRef.current >= 12 &&
          now - lastBargeInRef.current > 900
        ) {
          lastBargeInRef.current = now;
          vadSpeechFramesRef.current = 0;
          stopSpeaking();
        }

        if (now - lastUiUpdate > 70) {
          lastUiUpdate = now;
          setMicLevel(pct);
          setVadDetected(vadSpeechFramesRef.current >= 4);
        }
        vadRafRef.current = requestAnimationFrame(tick);
      };
      vadRafRef.current = requestAnimationFrame(tick);
      return true;
    } catch {
      setVoiceError("Microphone permission denied or unavailable.");
      return false;
    }
  }, [stopSpeaking]);

  const stopListening = useCallback(() => {
    setHandsFreeActive(false);
    handsFreeRef.current = false;
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
    stopMicMonitor();
    setIsListening(false);
  }, [stopMicMonitor]);

  const startListening = useCallback(
    (
      lang: "BN" | "EN",
      onFinal: (text: string) => void,
      options?: { continuous?: boolean; interruptNow?: boolean }
    ) => {
      if (typeof window === "undefined") return;
      if (options?.interruptNow !== false) {
        stopSpeaking();
      }
      setVoiceError(null);
      setTranscript("");

      const w = window as unknown as {
        SpeechRecognition?: SpeechRecognitionCtor;
        webkitSpeechRecognition?: SpeechRecognitionCtor;
      };
      const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
      if (!Ctor) {
        setVoiceError("Voice recognition is not supported on this browser. Use Chrome or Android WebView.");
        return;
      }

      const wantContinuous = Boolean(options?.continuous);
      if (wantContinuous) {
        setHandsFreeActive(true);
        handsFreeRef.current = true;
      }

      void startMicMonitor();

      const launchRecognition = () => {
        if (wantContinuous && !handsFreeRef.current) return;
        try {
          recognitionRef.current?.stop();
        } catch {
          // ignore
        }
        const rec = new Ctor();
        rec.lang = lang === "BN" ? "bn-BD" : "en-US";
        rec.continuous = wantContinuous;
        rec.interimResults = true;

        rec.onresult = (event) => {
          let interim = "";
          let finalText = "";
          const startIdx = event.resultIndex ?? 0;
          for (let i = startIdx; i < event.results.length; i++) {
            const item = event.results[i];
            if (item.isFinal) finalText += item[0].transcript;
            else interim += item[0].transcript;
          }
          const combined = (finalText || interim).trim();
          if (combined) {
            setTranscript(combined);
            // Instant barge-in as soon as user starts articulating words while AI is speaking
            if (isSpeakingRef.current && combined.length >= 2) {
              stopSpeaking();
            }
          }
          if (finalText.trim()) {
            setTranscript("");
            if (!wantContinuous) {
              setIsListening(false);
            }
            onFinal(finalText.trim());
          }
        };

        rec.onerror = (err) => {
          if (err.error && err.error !== "no-speech" && err.error !== "aborted") {
            setVoiceError(`Mic error: ${err.error}`);
            if (err.error === "not-allowed" || err.error === "service-not-allowed") {
              setHandsFreeActive(false);
              handsFreeRef.current = false;
              stopMicMonitor();
              setIsListening(false);
            }
          }
        };

        rec.onend = () => {
          if (wantContinuous && handsFreeRef.current) {
            // Auto-restart continuous listening seamlessly in Hands-Free Mode
            window.setTimeout(() => {
              if (handsFreeRef.current) launchRecognition();
            }, 260);
          } else {
            setIsListening(false);
          }
        };

        recognitionRef.current = rec;
        try {
          rec.start();
          setIsListening(true);
        } catch {
          setIsListening(false);
        }
      };

      launchRecognition();
    },
    [startMicMonitor, stopMicMonitor, stopSpeaking]
  );

  useEffect(() => {
    return () => {
      stopSpeaking();
      stopListening();
      if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
        void audioCtxRef.current.close().catch(() => {});
      }
      if (liveAudioCtxRef.current && liveAudioCtxRef.current.state !== "closed") {
        void liveAudioCtxRef.current.close().catch(() => {});
      }
    };
  }, [stopListening, stopSpeaking]);

  const supportsSTT =
    typeof window !== "undefined" &&
    ("SpeechRecognition" in window || "webkitSpeechRecognition" in window);

  return {
    voices,
    isSpeaking,
    isListening,
    transcript,
    voiceError,
    muted,
    setMuted,
    supportsSTT,
    activeEngine,
    interactionMode,
    setInteractionMode,
    handsFreeActive,
    micLevel,
    vadDetected,
    volume,
    setVolume,
    audioLevelRef,
    speak,
    enqueueSpeech,
    speakWithGeminiLive,
    stopSpeaking,
    startListening,
    stopListening,
    isSpeakingRef,
    isListeningRef,
  };
}
