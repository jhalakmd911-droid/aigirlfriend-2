"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface SpeechRecognitionAlternative {
  transcript: string;
}

interface SpeechRecognitionResult {
  isFinal: boolean;
  0: SpeechRecognitionAlternative;
}

interface SpeechRecognitionEventLike {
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
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

export function useVoiceEngine() {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const refresh = () => {
      const list = window.speechSynthesis.getVoices();
      setVoices(list);
    };
    refresh();
    window.speechSynthesis.addEventListener("voiceschanged", refresh);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", refresh);
  }, []);

  const stopSpeaking = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setIsSpeaking(false);
  }, []);

  const speak = useCallback(
    async (
      text: string,
      opts: { lang: "BN" | "EN"; pitch?: number; rate?: number; voiceName?: string; tryCloudTTS?: boolean }
    ) => {
      if (muted || !text.trim() || typeof window === "undefined") return;
      stopSpeaking();
      setVoiceError(null);

      // Optional server-side ElevenLabs TTS if configured on server
      if (opts.tryCloudTTS) {
        try {
          const res = await fetch("/api/speak", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text, lang: opts.lang }),
          });
          if (res.ok && res.headers.get("content-type")?.includes("audio")) {
            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            const audio = new Audio(url);
            audioRef.current = audio;
            setIsSpeaking(true);
            audio.onended = () => {
              setIsSpeaking(false);
              URL.revokeObjectURL(url);
            };
            audio.onerror = () => {
              setIsSpeaking(false);
              URL.revokeObjectURL(url);
            };
            await audio.play();
            return;
          }
        } catch {
          // Gracefully fall back to browser TTS
        }
      }

      if (!("speechSynthesis" in window)) {
        setVoiceError("Speech synthesis is not supported in this browser.");
        return;
      }

      const utter = new SpeechSynthesisUtterance(text);
      const isBengali = opts.lang === "BN" || /[\u0980-\u09FF]/.test(text);
      utter.lang = isBengali ? "bn-BD" : "en-US";
      utter.pitch = Math.min(2, Math.max(0.5, opts.pitch ?? 1.05));
      utter.rate = Math.min(1.8, Math.max(0.6, opts.rate ?? 1.0));

      const available = window.speechSynthesis.getVoices();
      let chosen = opts.voiceName ? available.find((v) => v.name === opts.voiceName) : undefined;
      if (!chosen) {
        const langMatch = available.filter((v) =>
          isBengali ? v.lang.toLowerCase().startsWith("bn") : v.lang.toLowerCase().startsWith("en")
        );
        chosen =
          langMatch.find((v) => /female|samantha|aria|zira|google.*female|nabila|tanisha/i.test(v.name)) ??
          langMatch[0];
      }
      if (chosen) utter.voice = chosen;

      utter.onstart = () => setIsSpeaking(true);
      utter.onend = () => setIsSpeaking(false);
      utter.onerror = () => setIsSpeaking(false);
      window.speechSynthesis.speak(utter);
    },
    [muted, stopSpeaking]
  );

  const stopListening = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    setIsListening(false);
  }, []);

  const startListening = useCallback(
    (lang: "BN" | "EN", onFinal: (text: string) => void) => {
      if (typeof window === "undefined") return;
      stopSpeaking(); // Voice interruption when user starts speaking
      setVoiceError(null);
      setTranscript("");

      const w = window as unknown as {
        SpeechRecognition?: SpeechRecognitionCtor;
        webkitSpeechRecognition?: SpeechRecognitionCtor;
      };
      const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
      if (!Ctor) {
        setVoiceError("Voice recognition is not supported on this browser.");
        return;
      }

      const rec = new Ctor();
      rec.lang = lang === "BN" ? "bn-BD" : "en-US";
      rec.continuous = false;
      rec.interimResults = true;

      let latest = "";
      rec.onresult = (event) => {
        let interim = "";
        let finalText = "";
        for (let i = 0; i < event.results.length; i++) {
          const item = event.results[i];
          if (item.isFinal) finalText += item[0].transcript;
          else interim += item[0].transcript;
        }
        latest = (finalText || interim).trim();
        setTranscript(latest);
        if (finalText.trim()) {
          setIsListening(false);
          onFinal(finalText.trim());
        }
      };
      rec.onerror = (err) => {
        setIsListening(false);
        if (err.error && err.error !== "no-speech" && err.error !== "aborted") {
          setVoiceError(`Mic error: ${err.error}`);
        }
      };
      rec.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = rec;
      try {
        rec.start();
        setIsListening(true);
      } catch {
        setVoiceError("Could not start microphone.");
      }
    },
    [stopSpeaking]
  );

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
    speak,
    stopSpeaking,
    startListening,
    stopListening,
  };
}
