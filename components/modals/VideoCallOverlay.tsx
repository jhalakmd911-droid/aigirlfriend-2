"use client";

import { useEffect, useRef, useState } from "react";
import {
  Globe,
  Mic,
  MicOff,
  PhoneOff,
  Square,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { generateOfflineReply } from "@/lib/characters";
import type {
  CharacterConfig,
  CharacterRuntimeSettings,
  ChatMessage,
  MemoryItem,
} from "@/lib/types";
import type { SpeakOptions } from "@/hooks/useVoiceEngine";

interface VideoCallOverlayProps {
  character: CharacterConfig;
  settings: CharacterRuntimeSettings;
  messages: ChatMessage[];
  memories: MemoryItem[];
  isSpeaking: boolean;
  isListening: boolean;
  transcript: string;
  micLevel: number;
  muted: boolean;
  voiceError: string | null;
  audioLevelRef?: { current: number };
  onToggleMute: () => void;
  onToggleLang: () => void;
  onStartListen: (onFinal: (text: string) => void, continuous: boolean) => void;
  onStopListen: () => void;
  onSpeak: (text: string, opts?: Partial<SpeakOptions>) => void;
  onStopSpeak: () => void;
  onMessagesChange: (next: ChatMessage[]) => void;
  onLatestReply: (text: string) => void;
  onClose: () => void;
}

const VIZ_BARS = [0.35, 0.62, 0.9, 0.55, 1.0, 0.72, 0.45, 0.86, 0.64, 0.95, 0.52, 0.38];

function formatTimer(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export default function VideoCallOverlay({
  character,
  settings,
  messages,
  memories,
  isSpeaking,
  isListening,
  transcript,
  micLevel,
  muted,
  voiceError,
  audioLevelRef,
  onToggleMute,
  onToggleLang,
  onStartListen,
  onStopListen,
  onSpeak,
  onStopSpeak,
  onMessagesChange,
  onLatestReply,
  onClose,
}: VideoCallOverlayProps) {
  const [elapsedSec, setElapsedSec] = useState(0);
  const [thinking, setThinking] = useState(false);
  const [lastUserLine, setLastUserLine] = useState("");
  const [lastAiLine, setLastAiLine] = useState(
    settings.language === "BN" ? character.bnGreeting : character.enGreeting
  );
  const [liveLevel, setLiveLevel] = useState(0);
  const busyRef = useRef(false);
  const messagesRef = useRef(messages);
  messagesRef.current = messages;

  // Call duration timer
  useEffect(() => {
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Real-time audio visualizer level driven by active voice output OR live mic input
  useEffect(() => {
    let raf = 0;
    const sync = () => {
      const outLvl = isSpeaking ? audioLevelRef?.current ?? 0.3 : 0;
      const inLvl = isListening ? Math.min(1, micLevel / 100) : 0;
      setLiveLevel(Math.max(outLvl, inLvl));
      raf = requestAnimationFrame(sync);
    };
    raf = requestAnimationFrame(sync);
    return () => cancelAnimationFrame(raf);
  }, [audioLevelRef, isListening, isSpeaking, micLevel]);

  // Greet once when call connects and keep clean cleanup on unmount
  useEffect(() => {
    const greet = settings.language === "BN" ? character.bnGreeting : character.enGreeting;
    onSpeak(greet);
    return () => {
      onStopListen();
      onStopSpeak();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [character.id]);

  const handleUserSpeech = async (spoken: string) => {
    const clean = spoken.trim();
    if (!clean || busyRef.current) return;
    busyRef.current = true;
    setLastUserLine(clean);
    setThinking(true);

    const prevTimestamp =
      messagesRef.current.length > 0
        ? messagesRef.current[messagesRef.current.length - 1].timestamp
        : 0;
    const lastGapMinutes =
      prevTimestamp > 0 ? Math.max(0, Math.round((Date.now() - prevTimestamp) / 60000)) : 0;

    const userMsg: ChatMessage = {
      id: `vc_u_${Date.now()}`,
      role: "user",
      content: clean,
      timestamp: Date.now(),
      mode: settings.mode,
    };
    const nextHistory = [...messagesRef.current, userMsg];
    onMessagesChange(nextHistory);

    let replyText = "";
    let usedMode: "online" | "offline" = "offline";
    const isOnlineNet = typeof navigator === "undefined" || navigator.onLine;

    if (settings.mode === "online" && isOnlineNet) {
      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            characterId: character.id,
            provider: settings.provider,
            model: settings.model,
            message: clean,
            history: nextHistory.slice(-10).map((m) => ({ role: m.role, content: m.content })),
            memories: settings.memoryOn ? memories.slice(0, 12).map((m) => m.text) : [],
            language: settings.language,
            emotion: settings.emotionId,
            voiceMode: true,
            lastGapMinutes,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as { reply?: string; text?: string };
          const text = (data.reply || data.text || "").trim();
          if (text) {
            replyText = text;
            usedMode = "online";
          }
        }
      } catch {
        // graceful offline fallback
      }
    }

    if (!replyText) {
      replyText = generateOfflineReply(
        character.id,
        clean,
        settings.language,
        settings.memoryOn ? memories : [],
        lastGapMinutes
      );
    }

    const aiMsg: ChatMessage = {
      id: `vc_a_${Date.now()}`,
      role: "assistant",
      content: replyText,
      timestamp: Date.now(),
      mode: usedMode,
    };
    onMessagesChange([...nextHistory, aiMsg]);
    setLastAiLine(replyText);
    onLatestReply(replyText);
    setThinking(false);
    busyRef.current = false;
    onSpeak(replyText);
  };

  const toggleMic = () => {
    if (isListening) {
      onStopListen();
    } else {
      onStartListen((text) => void handleUserSpeech(text), true);
    }
  };

  const callStatus = thinking
    ? "Thinking..."
    : isSpeaking
    ? "Speaking"
    : isListening
    ? "Listening"
    : "Connected";

  return (
    <div className="vc-overlay" role="dialog" aria-modal="true" aria-label={`Video call with ${character.name}`}>
      {/* Full-bleed live portrait background filling 100% height & width */}
      <img
        src={character.photo}
        alt={`${character.name} live call view`}
        className={`vc-bg-img ${isSpeaking ? "is-talking" : ""}`}
        style={{ transform: `scale(${(1 + liveLevel * 0.035).toFixed(3)})` }}
        referrerPolicy="no-referrer"
      />
      <div className="vc-bg-scrim" />

      {/* Top Call Header */}
      <header className="vc-header">
        <div>
          <h2 className="vc-name">{character.name}</h2>
          <p className="vc-meta">
            <span>{callStatus}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{formatTimer(elapsedSec)}</span>
            <span aria-hidden="true">·</span>
            <span>{settings.language}</span>
          </p>
        </div>
        <button type="button" className="vc-close-btn" onClick={onClose} aria-label="Minimize call">
          <X size={18} />
        </button>
      </header>

      {/* Center Live Audio Visualizer */}
      <div className="vc-viz-wrap" aria-hidden="true">
        {VIZ_BARS.map((weight, i) => {
          const activeH = Math.max(
            12,
            Math.round(14 + liveLevel * 76 * weight + (isSpeaking ? Math.sin(i * 1.4) * 10 : 0))
          );
          return (
            <span
              key={i}
              className="vc-viz-bar"
              style={{
                height: `${activeH}px`,
                background:
                  isSpeaking
                    ? "linear-gradient(180deg, #4ade80, #22c55e)"
                    : isListening
                    ? "linear-gradient(180deg, #60a5fa, #a855f7)"
                    : "rgba(255,255,255,0.35)",
              }}
            />
          );
        })}
      </div>

      {/* Bottom Transcript & Call Controls */}
      <footer className="vc-footer">
        <div className="vc-transcript-box">
          {lastUserLine || transcript ? (
            <p className="vc-line-user">
              <strong>You:</strong> {transcript || lastUserLine}
            </p>
          ) : null}
          <p className="vc-line-ai">
            <strong>{character.name}:</strong> {lastAiLine}
          </p>
          {voiceError && <p className="vc-error">{voiceError}</p>}
        </div>

        <div className="vc-controls">
          <button
            type="button"
            className="vc-ctrl-btn"
            onClick={onToggleLang}
            aria-label="Toggle Bengali or English"
            title="Switch Language (BN / EN)"
          >
            <Globe size={18} />
            <span>{settings.language}</span>
          </button>

          <button
            type="button"
            className={`vc-ctrl-btn ${muted ? "is-warn" : ""}`}
            onClick={onToggleMute}
            aria-label={muted ? "Unmute speaker" : "Mute speaker"}
          >
            {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
            <span>{muted ? "Muted" : "Audio"}</span>
          </button>

          <button
            type="button"
            className={`vc-ctrl-btn is-mic ${isListening ? "is-active" : ""}`}
            onClick={toggleMic}
            aria-label={isListening ? "Stop listening" : "Start speaking"}
          >
            {isListening ? <Mic size={20} /> : <MicOff size={20} />}
            <span>{isListening ? "Live" : "Talk"}</span>
          </button>

          {isSpeaking && (
            <button
              type="button"
              className="vc-ctrl-btn"
              onClick={onStopSpeak}
              aria-label="Interrupt AI speech"
            >
              <Square size={16} />
              <span>Stop</span>
            </button>
          )}

          <button
            type="button"
            className="vc-ctrl-btn is-end"
            onClick={onClose}
            aria-label="End call"
          >
            <PhoneOff size={20} />
            <span>End</span>
          </button>
        </div>
      </footer>
    </div>
  );
}
