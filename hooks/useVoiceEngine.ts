"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  clampFemininePitch,
  clampNaturalSpeechRate,
  getLanguageLocale,
  getVoiceProfile,
  isKnownFemaleVoiceName,
  isMaleVoiceName,
  isNeutralBanglaVoiceName,
  sanitizeTextForSpeech,
} from "@/lib/voices";
import type {
  AppLanguage,
  CharacterId,
  SttEngineKind,
  VoiceEngineKind,
  VoiceInteractionMode,
} from "@/lib/types";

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
  lang: AppLanguage;
  emotion?: string;
  pitch?: number;
  rate?: number;
  voiceName?: string;
  tryCloudTTS?: boolean;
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
  targetLang: AppLanguage,
  charId: CharacterId,
  preferredName?: string
): VoicePickResult {
  const isBengali = targetLang === "BN";
  const isArabic = targetLang === "AR";
  const safeAll = available.filter(
    (v) => !isMaleVoiceName(v.name) && !isMaleVoiceName(v.voiceURI || "")
  );

  // Strictly reject any saved/selected male voice name
  if (preferredName && !isMaleVoiceName(preferredName)) {
    const exact = safeAll.find((v) => v.name === preferredName);
    const langPrefix = isBengali ? "bn" : isArabic ? "ar" : "en";
    if (
      exact &&
      (exact.lang.toLowerCase().startsWith(langPrefix) ||
        (!isBengali && !isArabic && isKnownFemaleVoiceName(exact.name)))
    ) {
      return { voice: exact, blockedMaleOnly: false };
    }
  }

  const profile = getVoiceProfile(charId);
  const langPrefix = isBengali ? "bn" : isArabic ? "ar" : "en";
  const langMatchAll = available.filter((v) =>
    v.lang.toLowerCase().startsWith(langPrefix)
  );
  const langSafe = langMatchAll.filter(
    (v) => !isMaleVoiceName(v.name) && !isMaleVoiceName(v.voiceURI || "")
  );

  if (langMatchAll.length > 0 && langSafe.length === 0) {
    return { voice: undefined, blockedMaleOnly: true };
  }

  const langChosen =
    langSafe.find(
      (v) => isKnownFemaleVoiceName(v.name) && profile.browserVoiceHints.test(v.name)
    ) ??
    langSafe.find((v) => isKnownFemaleVoiceName(v.name)) ??
    langSafe.find((v) => isKnownFemaleVoiceName(v.voiceURI || "")) ??
    langSafe.find((v) => profile.browserVoiceHints.test(v.name)) ??
    langSafe.find((v) => /google|natural|neural/i.test(v.name)) ??
    langSafe[0];

  if (langChosen) return { voice: langChosen, blockedMaleOnly: false };

  const anyFemale =
    safeAll.find(
      (v) =>
        isKnownFemaleVoiceName(v.name) &&
        (isBengali
          ? /bn|hi|in/i.test(v.lang)
          : isArabic
          ? /ar/i.test(v.lang)
          : /en/i.test(v.lang))
    ) ?? safeAll.find((v) => isKnownFemaleVoiceName(v.name));

  if (anyFemale) return { voice: anyFemale, blockedMaleOnly: false };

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

function pickRecorderMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  for (const c of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(c)) return c;
    } catch {
      // ignore
    }
  }
  return "";
}

export function useVoiceEngine() {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [activeEngine, setActiveEngine] = useState<VoiceEngineKind>("idle");
  const [sttEngine, setSttEngine] = useState<SttEngineKind>("idle");
  const [whisperConfigured, setWhisperConfigured] = useState<boolean>(false);
  const [interactionMode, setInteractionMode] =
    useState<VoiceInteractionMode>("hands-free");
  const [handsFreeActive, setHandsFreeActive] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [vadDetected, setVadDetected] = useState(false);
  const [volume, setVolumeState] = useState(1);
  const volumeRef = useRef(1);

  const setVolume = useCallback((next: number) => {
    const clamped = Math.min(1, Math.max(0, next));
    volumeRef.current = clamped;
    setVolumeState(clamped);
    if (audioElRef.current) audioElRef.current.volume = clamped;
    if (liveGainRef.current) liveGainRef.current.gain.value = clamped;
  }, []);

  // Live amplitude ref read directly by Character3DStage & Voice Orb at 60fps
  const audioLevelRef = useRef(0);

  // Single-speaker playback generation guard (NO overlapping voices)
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

  // Mic / VAD / Whisper MediaRecorder / Browser STT fallback refs
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordingStartedAtRef = useRef(0);
  const speechStartedRef = useRef(false);
  const lastVoiceAtRef = useRef(0);
  const whisperBusyRef = useRef(false);
  const whisperModeRef = useRef(false);
  const listenLangRef = useRef<AppLanguage>("BN");
  const onFinalRef = useRef<((text: string) => void) | null>(null);
  const discardChunkRef = useRef(false);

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

  // Check server Whisper API availability (no secrets exposed — boolean only)
  useEffect(() => {
    let active = true;
    fetch("/api/stt")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { configured?: boolean } | null) => {
        if (active && data && typeof data.configured === "boolean") {
          setWhisperConfigured(data.configured);
        }
      })
      .catch(() => {
        if (active) setWhisperConfigured(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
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

  const ensureLiveCtx = useCallback((): {
    ctx: AudioContext;
    analyser: AnalyserNode;
  } | null => {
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
        const isArabic =
          !isBengali && (opts.lang === "AR" || /[\u0600-\u06FF]/.test(cleanText));
        const detectedLang: AppLanguage = isBengali ? "BN" : isArabic ? "AR" : "EN";

        const pick = pickFemaleVoice(
          available,
          detectedLang,
          opts.characterId,
          opts.voiceName
        );
        if (pick.blockedMaleOnly) {
          setVoiceError(
            isBengali
              ? "এই ডিভাইসে শুধু পুরুষ কণ্ঠ পাওয়া গেছে, তাই নারী কণ্ঠের নিরাপত্তায় ভয়েস বন্ধ রাখা হয়েছে। Online Mode (Edge TTS) চালু করুন।"
              : isArabic
              ? "تم العثور على صوت رجالي فقط على هذا الجهاز، لذا تم إيقاف الصوت للحفاظ على صوت نسائي فقط."
              : "Only a male system voice was found, so playback was blocked to keep female-only voices."
          );
          resolve();
          return;
        }

        if (pick.voice) {
          utter.voice = pick.voice;
          utter.lang = pick.voice.lang || getLanguageLocale(detectedLang);
        } else {
          utter.lang = getLanguageLocale(detectedLang);
        }

        let targetPitch = clampFemininePitch(opts.pitch, profile.browserPitch);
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
            const wave = Math.max(
              0.08,
              Math.sin(t * 14) * 0.4 + Math.sin(t * 23) * 0.3 + 0.35
            );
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

  // Primary TTS: Microsoft Edge TTS (Free) via /api/speak with strict female-only voices
  // (bn-BD-NabanitaNeural for Bangla, distinct female neural voices for EN & AR)
  const playSingleUtterance = useCallback(
    async (text: string, opts: SpeakOptions, gen: number): Promise<void> => {
      if (muted || !text.trim() || typeof window === "undefined") return;
      if (playbackGenRef.current !== gen) return;

      const isOnlineNet = typeof navigator === "undefined" || navigator.onLine;
      const shouldTryEdge = Boolean(opts.tryCloudTTS !== false && isOnlineNet);

      if (shouldTryEdge) {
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
              pitch: opts.pitch,
              rate: opts.rate,
            }),
            signal: ac.signal,
          });
          if (playbackGenRef.current !== gen) return;

          if (res.ok && res.headers.get("content-type")?.includes("audio")) {
            const genderHeader = (res.headers.get("x-voice-gender") || "").toLowerCase();
            if (genderHeader && genderHeader !== "female") {
              await speakBrowserTTS(text, opts, gen);
              return;
            }
            const engineHeader =
              (res.headers.get("x-voice-engine") as VoiceEngineKind | null) || "edge-tts";
            const blob = await res.blob();
            if (playbackGenRef.current !== gen) return;
            const url = URL.createObjectURL(blob);
            const audio = new Audio(url);
            audio.crossOrigin = "anonymous";
            audio.volume = volumeRef.current;
            audioElRef.current = audio;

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
                setActiveEngine(engineHeader);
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

          // Edge TTS returned graceful JSON fallback — keep error handling transparent
          const json = (await res.json().catch(() => null)) as {
            edgeError?: boolean;
            fallbackReason?: string;
          } | null;
          if (json?.edgeError) {
            setVoiceError(
              opts.lang === "BN"
                ? "Edge TTS সাময়িকভাবে ব্যস্ত, অফলাইন নারী কণ্ঠ ব্যবহার করা হচ্ছে।"
                : opts.lang === "AR"
                ? "خدمة Edge TTS غير متاحة مؤقتاً، يتم استخدام صوت نسائي محلي."
                : "Edge TTS temporarily unavailable — using offline female voice fallback."
            );
          }
        } catch (err) {
          if (err instanceof DOMException && err.name === "AbortError") return;
          setVoiceError(
            opts.lang === "BN"
              ? "Edge TTS সংযোগ ব্যর্থ হয়েছে, অফলাইন নারী কণ্ঠে বাজানো হচ্ছে।"
              : opts.lang === "AR"
              ? "تعذر الاتصال بـ Edge TTS، يتم استخدام الصوت المحلي."
              : "Edge TTS connection failed — falling back to offline female voice."
          );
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
      if (reset) stopSpeaking();
      const gen = playbackGenRef.current;
      queueRef.current.push({ text: text.trim(), opts });
      void pumpQueue(gen);
    },
    [muted, pumpQueue, stopSpeaking]
  );

  // Kept for backward compatibility with existing ChatVoiceModal prop contract
  const speakWithGeminiLive = useCallback(
    async (params: {
      characterId: CharacterId;
      message: string;
      lang: AppLanguage;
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
              return { ok: false, text: fullText, error: event.error || "Live error." };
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
          error: err instanceof Error ? err.message : "Live connection error.",
        };
      } finally {
        if (abortControllerRef.current === ac) abortControllerRef.current = null;
      }
    },
    [ensureLiveCtx, muted, startAnalyserMeter, stopSpeaking]
  );

  // Stop & release active MediaRecorder cleanly
  const stopRecorder = useCallback((discard = false) => {
    discardChunkRef.current = discard;
    const rec = recorderRef.current;
    recorderRef.current = null;
    if (rec && rec.state !== "inactive") {
      try {
        rec.stop();
      } catch {
        // ignore
      }
    }
    speechStartedRef.current = false;
  }, []);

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
    speechStartedRef.current = false;
    setMicLevel(0);
    setVadDetected(false);
  }, []);

  // Upload recorded audio segment to OpenAI Whisper API (/api/stt)
  const transcribeWithWhisper = useCallback(
    async (blob: Blob, lang: AppLanguage): Promise<{ text: string; missingKey?: boolean }> => {
      if (blob.size < 600) return { text: "" };
      whisperBusyRef.current = true;
      setIsTranscribing(true);
      setTranscript(
        lang === "BN"
          ? "Whisper কথা লিখছে..."
          : lang === "AR"
          ? "جارٍ تحويل الصوت إلى نص..."
          : "Transcribing with Whisper..."
      );
      try {
        const fd = new FormData();
        fd.append("audio", blob, "speech.webm");
        fd.append("language", lang);
        const res = await fetch("/api/stt", {
          method: "POST",
          body: fd,
        });
        const data = (await res.json().catch(() => ({}))) as {
          text?: string;
          error?: string;
          code?: string;
        };
        if (!res.ok) {
          if (data.code === "MISSING_OPENAI_KEY") {
            setWhisperConfigured(false);
            setVoiceError(
              lang === "BN"
                ? "Whisper STT-এর জন্য সার্ভারে OPENAI_API_KEY সেট করা নেই। ব্রাউজার ভয়েস ফলব্যাক ব্যবহার হচ্ছে।"
                : lang === "AR"
                ? "مفتاح OPENAI_API_KEY غير مضبوط على الخادم لتشغيل Whisper."
                : "OPENAI_API_KEY is not configured on the server for Whisper STT."
            );
            return { text: "", missingKey: true };
          }
          setVoiceError(data.error || "Whisper STT error.");
          return { text: "" };
        }
        return { text: (data.text || "").trim() };
      } catch {
        setVoiceError(
          lang === "BN"
            ? "Whisper সার্ভারে সংযোগ করা যায়নি।"
            : "Could not reach Whisper STT endpoint."
        );
        return { text: "" };
      } finally {
        whisperBusyRef.current = false;
        setIsTranscribing(false);
        setTranscript("");
      }
    },
    []
  );

  // Start recording one utterance segment via MediaRecorder for OpenAI Whisper
  const startWhisperSegment = useCallback(
    (stream: MediaStream, continuous: boolean) => {
      if (recorderRef.current || typeof MediaRecorder === "undefined") return;
      const mimeType = pickRecorderMimeType();
      let rec: MediaRecorder;
      try {
        rec = mimeType
          ? new MediaRecorder(stream, { mimeType })
          : new MediaRecorder(stream);
      } catch {
        setVoiceError("Audio recording is not supported on this browser.");
        return;
      }

      recordedChunksRef.current = [];
      recordingStartedAtRef.current = performance.now();
      speechStartedRef.current = false;
      discardChunkRef.current = false;

      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      rec.onstop = () => {
        const shouldDiscard = discardChunkRef.current;
        const hadSpeech = speechStartedRef.current || !continuous;
        const chunks = recordedChunksRef.current;
        recordedChunksRef.current = [];
        recorderRef.current = null;
        speechStartedRef.current = false;

        if (!shouldDiscard && hadSpeech && chunks.length > 0) {
          const blob = new Blob(chunks, { type: mimeType || "audio/webm" });
          void transcribeWithWhisper(blob, listenLangRef.current).then((res) => {
            if (res.text && onFinalRef.current) {
              onFinalRef.current(res.text);
            }
          });
        }

        // Seamlessly start next segment in Continuous Hands-Free Mode
        if (continuous && handsFreeRef.current && micStreamRef.current && whisperModeRef.current) {
          window.setTimeout(() => {
            if (handsFreeRef.current && micStreamRef.current && whisperModeRef.current) {
              startWhisperSegment(micStreamRef.current, true);
            }
          }, 180);
        } else if (!continuous) {
          setIsListening(false);
        }
      };

      recorderRef.current = rec;
      try {
        rec.start(250);
        setIsListening(true);
        setSttEngine("whisper");
      } catch {
        recorderRef.current = null;
        setIsListening(false);
      }
    },
    [transcribeWithWhisper]
  );

  // Real-time Microphone Capture + Echo Cancellation + Noise Suppression + VAD Barge-In + Whisper Segmentation
  const startMicMonitor = useCallback(
    async (useWhisperSegments: boolean, continuous: boolean) => {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        setVoiceError("Microphone access is not available on this device/browser.");
        return null;
      }
      let stream = micStreamRef.current;
      if (!stream) {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
              channelCount: 1,
            },
          });
          micStreamRef.current = stream;
        } catch {
          setVoiceError(
            listenLangRef.current === "BN"
              ? "মাইক্রোফোনের অনুমতি দেওয়া হয়নি। ব্রাউজার সেটিংস থেকে মাইক চালু করুন।"
              : listenLangRef.current === "AR"
              ? "تم رفض إذن الميكروفون. يرجى السماح بالوصول إلى الميكروفون."
              : "Microphone permission denied or unavailable."
          );
          return null;
        }
      }

      if (!micCtxRef.current || micCtxRef.current.state === "closed") {
        try {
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
            const speakingThreshold = isSpeakingRef.current ? 0.13 : 0.055;
            const isVoice = rms > speakingThreshold;
            const now = performance.now();

            if (isVoice) {
              vadSpeechFramesRef.current += 1;
              if (vadSpeechFramesRef.current >= 4 && !whisperBusyRef.current) {
                if (!speechStartedRef.current) {
                  speechStartedRef.current = true;
                }
                lastVoiceAtRef.current = now;
              }
            } else {
              vadSpeechFramesRef.current = Math.max(0, vadSpeechFramesRef.current - 2);
            }

            // Barge-In Interruption: user speaking while AI talks stops AI immediately!
            if (
              handsFreeRef.current &&
              isSpeakingRef.current &&
              vadSpeechFramesRef.current >= 10 &&
              now - lastBargeInRef.current > 850
            ) {
              lastBargeInRef.current = now;
              vadSpeechFramesRef.current = 0;
              stopSpeaking();
            }

            // Whisper Continuous Hands-Free End-of-Utterance Detection
            if (
              whisperModeRef.current &&
              handsFreeRef.current &&
              recorderRef.current &&
              recorderRef.current.state === "recording" &&
              !whisperBusyRef.current
            ) {
              const elapsed = now - recordingStartedAtRef.current;
              const silenceMs = now - lastVoiceAtRef.current;
              if (
                (speechStartedRef.current && silenceMs > 1150) ||
                (speechStartedRef.current && elapsed > 18000)
              ) {
                const activeRec = recorderRef.current;
                if (activeRec && activeRec.state === "recording") {
                  try {
                    activeRec.stop();
                  } catch {
                    // ignore
                  }
                }
              } else if (!speechStartedRef.current && elapsed > 12000) {
                // Periodically recycle silent buffer so memory stays tiny
                discardChunkRef.current = true;
                const activeRec = recorderRef.current;
                if (activeRec && activeRec.state === "recording") {
                  try {
                    activeRec.stop();
                  } catch {
                    // ignore
                  }
                }
              }
            }

            if (now - lastUiUpdate > 70) {
              lastUiUpdate = now;
              setMicLevel(pct);
              setVadDetected(vadSpeechFramesRef.current >= 4);
            }
            vadRafRef.current = requestAnimationFrame(tick);
          };
          vadRafRef.current = requestAnimationFrame(tick);
        } catch {
          // AudioContext unavailable
        }
      }

      if (useWhisperSegments) {
        startWhisperSegment(stream, continuous);
      }
      return stream;
    },
    [startWhisperSegment, stopSpeaking]
  );

  const stopListening = useCallback(() => {
    const wasWhisperPushToTalk =
      whisperModeRef.current && !handsFreeRef.current && Boolean(recorderRef.current);

    setHandsFreeActive(false);
    handsFreeRef.current = false;

    if (wasWhisperPushToTalk) {
      // Finalize and send recorded Push-to-Talk clip to Whisper!
      speechStartedRef.current = true;
      stopRecorder(false);
    } else {
      stopRecorder(true);
    }

    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
    stopMicMonitor();
    setIsListening(false);
    setSttEngine("idle");
  }, [stopMicMonitor, stopRecorder]);

  const startListening = useCallback(
    (
      lang: AppLanguage,
      onFinal: (text: string) => void,
      options?: { continuous?: boolean; interruptNow?: boolean }
    ) => {
      if (typeof window === "undefined") return;
      if (options?.interruptNow !== false) {
        stopSpeaking();
      }
      setVoiceError(null);
      setTranscript("");
      listenLangRef.current = lang;
      onFinalRef.current = onFinal;

      const wantContinuous = Boolean(options?.continuous);
      if (wantContinuous) {
        setHandsFreeActive(true);
        handsFreeRef.current = true;
      }

      const isOnlineNet = typeof navigator === "undefined" || navigator.onLine;
      const canUseWhisper =
        whisperConfigured && isOnlineNet && typeof MediaRecorder !== "undefined";

      // Primary STT Path: Real OpenAI Whisper API (/api/stt)
      if (canUseWhisper) {
        whisperModeRef.current = true;
        void startMicMonitor(true, wantContinuous);
        return;
      }

      // Honest Fallback when OPENAI_API_KEY is not configured or offline
      whisperModeRef.current = false;
      if (!whisperConfigured && isOnlineNet) {
        setVoiceError(
          lang === "BN"
            ? "Whisper STT চালু করতে সার্ভারে OPENAI_API_KEY প্রয়োজন — আপাতত ব্রাউজার মাইক চালু আছে।"
            : lang === "AR"
            ? "يلزم ضبط OPENAI_API_KEY على الخادم لتشغيل Whisper — يتم استخدام ميكروفون المتصفح مؤقتاً."
            : "OPENAI_API_KEY not set on server for Whisper — using browser mic fallback."
        );
      }

      const w = window as unknown as {
        SpeechRecognition?: SpeechRecognitionCtor;
        webkitSpeechRecognition?: SpeechRecognitionCtor;
      };
      const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
      if (!Ctor) {
        setVoiceError(
          "Voice recognition requires OPENAI_API_KEY (Whisper) or Chrome/Android WebView."
        );
        return;
      }

      void startMicMonitor(false, wantContinuous);
      setSttEngine("browser-fallback");

      const launchRecognition = () => {
        if (wantContinuous && !handsFreeRef.current) return;
        try {
          recognitionRef.current?.stop();
        } catch {
          // ignore
        }
        const rec = new Ctor();
        rec.lang = getLanguageLocale(lang);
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
              setSttEngine("idle");
            }
          }
        };

        rec.onend = () => {
          if (wantContinuous && handsFreeRef.current) {
            window.setTimeout(() => {
              if (handsFreeRef.current) launchRecognition();
            }, 260);
          } else {
            setIsListening(false);
            setSttEngine("idle");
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
    [startMicMonitor, stopMicMonitor, stopSpeaking, whisperConfigured]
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

  // Background Voice / Lock-Screen MediaSession controls where Android permits
  const updateMediaSession = useCallback(
    (title: string, artist: string, artwork?: string) => {
      if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title,
          artist,
          album: "AI Girlfriend Voice",
          artwork: artwork
            ? [{ src: artwork, sizes: "512x512", type: "image/png" }]
            : undefined,
        });
        navigator.mediaSession.playbackState = isSpeaking ? "playing" : "paused";
        navigator.mediaSession.setActionHandler("pause", () => stopSpeaking());
        navigator.mediaSession.setActionHandler("stop", () => stopSpeaking());
      } catch {
        // unsupported on some browsers
      }
    },
    [isSpeaking, stopSpeaking]
  );

  const supportsMediaSession =
    typeof navigator !== "undefined" && "mediaSession" in navigator;

  const supportsSTT =
    whisperConfigured ||
    (typeof window !== "undefined" &&
      ("SpeechRecognition" in window || "webkitSpeechRecognition" in window));

  return {
    voices,
    isSpeaking,
    isListening,
    isTranscribing,
    transcript,
    voiceError,
    muted,
    setMuted,
    supportsSTT,
    supportsMediaSession,
    updateMediaSession,
    activeEngine,
    sttEngine,
    whisperConfigured,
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
