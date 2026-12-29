"use client";

import { useEffect, useRef, useState } from "react";
import {
  AudioLines,
  Globe,
  Mic,
  MicOff,
  PhoneOff,
  Radio,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { generateOfflineReply, getCharacterGreeting } from "@/lib/characters";
import { getVoiceProfile } from "@/lib/voices";
import type {
  CharacterConfig,
  CharacterRuntimeSettings,
  ChatMessage,
  MemoryItem,
  SttEngineKind,
  VoiceEngineKind,
} from "@/lib/types";
import type { SpeakOptions } from "@/hooks/useVoiceEngine";

interface VideoCallOverlayProps {
  character: CharacterConfig;
  settings: CharacterRuntimeSettings;
  messages: ChatMessage[];
  memories: MemoryItem[];
  isSpeaking: boolean;
  isListening: boolean;
  isTranscribing?: boolean;
  transcript: string;
  micLevel: number;
  vadDetected?: boolean;
  muted: boolean;
  activeEngine?: VoiceEngineKind;
  sttEngine?: SttEngineKind;
  whisperConfigured?: boolean;
  supportsMediaSession?: boolean;
  voiceError: string | null;
  audioLevelRef?: { current: number };
  onToggleMute: () => void;
  onToggleLang: () => void;
  onUpdateSettings?: (patch: Partial<CharacterRuntimeSettings>) => void;
  onStartListen: (onFinal: (text: string) => void, continuous: boolean) => void;
  onStopListen: () => void;
  onSpeak: (text: string, opts?: Partial<SpeakOptions>) => void;
  onStopSpeak: () => void;
  onMessagesChange: (next: ChatMessage[]) => void;
  onLatestReply: (text: string) => void;
  onUpdateMediaSession?: (title: string, artist: string, artwork?: string) => void;
  onClose: () => void;
}

const VOICE_STYLE_QUICK = [
  { id: "soft", label: "Soft", pitch: 1.05, rate: 0.93 },
  { id: "sweet", label: "Sweet", pitch: 1.12, rate: 0.94 },
  { id: "cheerful", label: "Cheerful", pitch: 1.1, rate: 1.0 },
  { id: "calm", label: "Calm", pitch: 1.0, rate: 0.9 },
];

const VIZ_BARS = [0.35, 0.62, 0.92, 0.54, 1.0, 0.74, 0.48, 0.88, 0.64, 0.95, 0.5, 0.36];

function formatTimer(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function getEngineBadgeLabel(engine: VoiceEngineKind | undefined, mode: "online" | "offline"): string {
  if (engine === "edge-tts") return "Edge TTS";
  if (engine === "gemini-live") return "Live Voice";
  if (engine === "browser-offline") return "Offline Female";
  return mode === "online" ? "Edge TTS" : "Offline Female";
}

export default function VideoCallOverlay({
  character,
  settings,
  messages,
  memories,
  isSpeaking,
  isListening,
  isTranscribing,
  transcript,
  micLevel,
  vadDetected,
  muted,
  activeEngine,
  sttEngine,
  whisperConfigured,
  supportsMediaSession,
  voiceError,
  audioLevelRef,
  onToggleMute,
  onToggleLang,
  onUpdateSettings,
  onStartListen,
  onStopListen,
  onSpeak,
  onStopSpeak,
  onMessagesChange,
  onLatestReply,
  onUpdateMediaSession,
  onClose,
}: VideoCallOverlayProps) {
  const [elapsedSec, setElapsedSec] = useState(0);
  const [thinking, setThinking] = useState(false);
  const [continuousMode, setContinuousMode] = useState(true);
  const [lastUserLine, setLastUserLine] = useState("");
  const [lastAiLine, setLastAiLine] = useState(getCharacterGreeting(character, settings.language));
  const [liveLevel, setLiveLevel] = useState(0);
  const [showVoiceMenu, setShowVoiceMenu] = useState(false);
  const busyRef = useRef(false);
  const messagesRef = useRef(messages);
  messagesRef.current = messages;

  const voiceProfile = getVoiceProfile(character.id);

  // Call duration timer
  useEffect(() => {
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Keep Android screen awake during an active voice call where supported
  useEffect(() => {
    let sentinel: { release?: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: "screen") => Promise<{ release?: () => Promise<void> }> };
    };
    if (nav.wakeLock?.request) {
      void nav.wakeLock
        .request("screen")
        .then((s) => {
          sentinel = s;
        })
        .catch(() => {
          // silently ignore if denied by browser policy
        });
    }
    return () => {
      void sentinel?.release?.().catch(() => {});
    };
  }, []);

  // Sync MediaSession metadata for Android background voice indicator where supported
  useEffect(() => {
    onUpdateMediaSession?.(
      `${character.name} • ${isSpeaking ? "Speaking" : isListening ? "Listening" : "Voice Call"}`,
      settings.language === "BN"
        ? character.bnRole
        : settings.language === "AR"
        ? "مكالمة صوتية مباشرة"
        : character.role,
      character.photo
    );
  }, [character.bnRole, character.name, character.photo, character.role, isListening, isSpeaking, onUpdateMediaSession, settings.language]);

  // Real-time audio visualizer & orb level driven by active voice output OR live mic input
  useEffect(() => {
    let raf = 0;
    const sync = () => {
      const outLvl = isSpeaking ? audioLevelRef?.current ?? 0.34 : 0;
      const inLvl = isListening ? Math.min(1, micLevel / 100) : 0;
      setLiveLevel(Math.max(outLvl, inLvl));
      raf = requestAnimationFrame(sync);
    };
    raf = requestAnimationFrame(sync);
    return () => cancelAnimationFrame(raf);
  }, [audioLevelRef, isListening, isSpeaking, micLevel]);

  // Greet once when call connects and cleanly release on unmount
  useEffect(() => {
    const greet = getCharacterGreeting(character, settings.language);
    setLastAiLine(greet);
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
      onStartListen((text) => void handleUserSpeech(text), continuousMode);
    }
  };

  const callStatus = thinking
    ? "Thinking..."
    : isTranscribing
    ? "Transcribing..."
    : isSpeaking
    ? "AI Speaking"
    : vadDetected
    ? "Voice Detected"
    : isListening
    ? "Listening"
    : "Connected";

  const orbStateClass =
    thinking || isTranscribing
      ? "is-thinking"
      : isSpeaking
      ? "is-speaking"
      : isListening
      ? "is-listening"
      : "";

  const engineLabel = getEngineBadgeLabel(activeEngine, settings.mode);
  const sttLabel =
    sttEngine === "whisper" || whisperConfigured ? "Whisper STT" : "Mic STT";

  return (
    <div
      className="vc-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={`Live voice call with ${character.name}`}
    >
      {/* Full-bleed live portrait background */}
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
            <span className={`vc-state-pill ${orbStateClass}`}>{callStatus}</span>
            <span className="tabular-nums">{formatTimer(elapsedSec)}</span>
            <span className="vc-badge-chip">{settings.language}</span>
            <span className="vc-badge-chip">{engineLabel}</span>
            <span className="vc-badge-chip">{sttLabel}</span>
            {supportsMediaSession && (
              <span className="vc-badge-chip" title="Background audio controls enabled">
                <Radio size={10} /> BG
              </span>
            )}
          </p>
        </div>
        <button type="button" className="vc-close-btn" onClick={onClose} aria-label="Minimize call">
          <X size={18} />
        </button>
      </header>

      {/* Center Animated Voice Orb + Live Waveform */}
      <div className="vc-orb-stage">
        <div
          className={`vc-voice-orb ${orbStateClass}`}
          style={{ "--orb-lvl": liveLevel.toFixed(3) } as React.CSSProperties}
          aria-hidden="true"
        >
          <div className="vc-orb-ring vc-orb-ring-1" />
          <div className="vc-orb-ring vc-orb-ring-2" />
          <div className="vc-orb-core">
            {thinking ? (
              <Sparkles size={26} />
            ) : isSpeaking ? (
              <AudioLines size={28} />
            ) : (
              <Mic size={26} />
            )}
          </div>
        </div>

        <div className="vc-viz-wrap" aria-hidden="true">
          {VIZ_BARS.map((weight, i) => {
            const activeH = Math.max(
              10,
              Math.round(12 + liveLevel * 44 * weight + (isSpeaking ? Math.sin(i * 1.4) * 6 : 0))
            );
            return (
              <span
                key={i}
                className="vc-viz-bar"
                style={{
                  height: `${activeH}px`,
                  background: isSpeaking
                    ? "linear-gradient(180deg, #4ade80, #22c55e)"
                    : isListening
                    ? "linear-gradient(180deg, #60a5fa, #ec4899)"
                    : "rgba(255,255,255,0.35)",
                }}
              />
            );
          })}
        </div>
      </div>

      {/* Bottom Transcript, Voice Quick Select & Call Controls */}
      <footer className="vc-footer">
        {showVoiceMenu && (
          <div className="vc-voice-drawer">
            <div className="vc-drawer-top">
              <span>{voiceProfile.bnLabel}</span>
              <button
                type="button"
                className="vc-mode-chip"
                onClick={() => setContinuousMode((c) => !c)}
              >
                {continuousMode ? "Hands-Free" : "Push-to-Talk"}
              </button>
            </div>
            <div className="vc-style-row">
              {VOICE_STYLE_QUICK.map((p) => {
                const active =
                  Math.abs(settings.voicePitch - p.pitch) < 0.025 &&
                  Math.abs(settings.voiceRate - p.rate) < 0.025;
                return (
                  <button
                    key={p.id}
                    type="button"
                    className={`vc-style-btn ${active ? "is-active" : ""}`}
                    onClick={() =>
                      onUpdateSettings?.({ voicePitch: p.pitch, voiceRate: p.rate })
                    }
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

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
            aria-label="Switch language between Bengali, English, and Arabic"
            title="Switch Language (BN / EN / AR)"
          >
            <Globe size={17} />
            <span>{settings.language}</span>
          </button>

          <button
            type="button"
            className={`vc-ctrl-btn ${showVoiceMenu ? "is-warn" : ""}`}
            onClick={() => setShowVoiceMenu((s) => !s)}
            aria-label="Voice selection"
            title="Female Voice Style"
          >
            <AudioLines size={17} />
            <span>Voice</span>
          </button>

          <button
            type="button"
            className={`vc-ctrl-btn ${muted ? "is-warn" : ""}`}
            onClick={onToggleMute}
            aria-label={muted ? "Unmute speaker" : "Mute speaker"}
          >
            {muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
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
              <Square size={15} />
              <span>Stop</span>
            </button>
          )}

          <button
            type="button"
            className="vc-ctrl-btn is-end"
            onClick={onClose}
            aria-label="End call"
          >
            <PhoneOff size={19} />
            <span>End</span>
          </button>
        </div>
      </footer>
    </div>
  );
}
