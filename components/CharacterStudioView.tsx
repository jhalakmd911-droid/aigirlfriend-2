"use client";

import { useState } from "react";
import {
  AudioWaveform,
  BookOpen,
  Brain,
  ChevronDown,
  Crown,
  Database,
  Gamepad2,
  Globe,
  GraduationCap,
  Hand,
  Home,
  Maximize2,
  MessageSquareText,
  Mic,
  Minimize2,
  Music,
  Music2,
  Phone,
  RotateCcw,
  RotateCw,
  Search,
  Settings,
  Smile,
  UserRound,
  Volume2,
  VolumeX,
  WifiOff,
} from "lucide-react";
import { CHARACTERS, getCharacterFaceStyle } from "@/lib/characters";
import type {
  ActiveModal,
  CharacterConfig,
  CharacterId,
  CharacterRuntimeSettings,
} from "@/lib/types";

interface CharacterStudioViewProps {
  character: CharacterConfig;
  settings: CharacterRuntimeSettings;
  isSpeaking: boolean;
  volume: number;
  latestReply: string | null;
  studioZoom: number;
  studioRotate: boolean;
  onSelectCharacter: (id: CharacterId) => void;
  onVolumeChange: (val: number) => void;
  onUpdateSettings: (patch: Partial<CharacterRuntimeSettings>) => void;
  onToggleRotate: () => void;
  onToggleZoom: () => void;
  onResetStage: () => void;
  onSpeakText: (text: string) => void;
  onStopSpeak: () => void;
  onOpenModal: (modal: ActiveModal) => void;
  onOpenVideoCall: () => void;
  onOpenSettings: () => void;
  onOpenProfile: () => void;
  onGoHome: () => void;
}

const VOICE_PRESETS = [
  { id: "soft", label: "Soft Voice", pitch: 1.05, rate: 0.94 },
  { id: "sweet", label: "Sweet Voice", pitch: 1.15, rate: 0.98 },
  { id: "cheerful", label: "Cheerful", pitch: 1.12, rate: 1.05 },
  { id: "calm", label: "Calm & Warm", pitch: 0.96, rate: 0.9 },
  { id: "bright", label: "Energetic", pitch: 1.08, rate: 1.08 },
];

const MOOD_OPTIONS = [
  { id: "smile", label: "Happy", emoji: "😀" },
  { id: "love", label: "Love", emoji: "😍" },
  { id: "kiss", label: "Kiss", emoji: "😘" },
  { id: "cry", label: "Sad", emoji: "😭" },
  { id: "grumpy", label: "Grumpy", emoji: "😠" },
  { id: "angry", label: "Angry", emoji: "😡" },
];

const ACTION_TILES = [
  { id: "wave", label: "Wave", icon: Hand },
  { id: "dance", label: "Dance", icon: Music2 },
  { id: "sit", label: "Sit", icon: UserRound },
  { id: "smile", label: "Smile", icon: Smile },
];

const STUDIO_APPS = [
  { id: "chat" as const, label: "Chat", icon: MessageSquareText },
  { id: "game" as const, label: "Game", icon: Gamepad2 },
  { id: "learn" as const, label: "Learn", icon: GraduationCap },
  { id: "songs" as const, label: "Songs", icon: Music },
  { id: "story" as const, label: "Story", icon: BookOpen },
];

const WAVE_HEIGHTS = [26, 48, 36, 82, 54, 100, 62, 86, 46, 68, 34];

function inferVoicePreset(pitch: number, rate: number): string {
  let best = VOICE_PRESETS[0];
  let bestDist = Infinity;
  for (const p of VOICE_PRESETS) {
    const d = Math.abs(p.pitch - pitch) + Math.abs(p.rate - rate);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best.id;
}

export default function CharacterStudioView({
  character,
  settings,
  isSpeaking,
  volume,
  latestReply,
  studioZoom,
  studioRotate,
  onSelectCharacter,
  onVolumeChange,
  onUpdateSettings,
  onToggleRotate,
  onToggleZoom,
  onResetStage,
  onSpeakText,
  onStopSpeak,
  onOpenModal,
  onOpenVideoCall,
  onOpenSettings,
  onOpenProfile,
  onGoHome,
}: CharacterStudioViewProps) {
  const [isFullscreen, setIsFullscreen] = useState(false);

  const isOnline = settings.mode === "online";
  const currentVoicePreset = inferVoicePreset(settings.voicePitch, settings.voiceRate);
  const currentMood = MOOD_OPTIONS.find((m) => m.id === settings.emotionId) ?? MOOD_OPTIONS[0];
  const greetingText =
    latestReply ||
    (settings.language === "BN"
      ? `হাই! আমি ${character.bnName} ❤️\nআজ কেমন আছো?`
      : `Hi! I'm ${character.name} ❤️\nHow are you feeling today?`);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // fullscreen blocked in iframe
    }
  };

  return (
    <div className="st-shell" role="region" aria-label={`${character.name} Character Studio`}>
      {/* TOP BAR */}
      <header className="st-topbar">
        <div className="st-brand">
          <button
            type="button"
            className="st-home-chip"
            onClick={onGoHome}
            aria-label="Back to Explore grid"
          >
            <Home size={15} />
          </button>
          <div>
            <div className="st-brand-row">
              <h1 className="st-brand-title">{character.name}</h1>
              <Crown size={15} className="st-crown" fill="#facc15" />
            </div>
            <p className="st-brand-sub">
              {settings.language === "BN" ? character.bnRole : character.role}
            </p>
          </div>
        </div>

        <div className="st-top-actions">
          <button
            type="button"
            className={`st-online-pill ${isOnline ? "is-on" : "is-off"}`}
            onClick={() => onUpdateSettings({ mode: isOnline ? "offline" : "online" })}
            title="Toggle Online / Offline"
          >
            <span>{isOnline ? "Online" : "Offline"}</span>
          </button>

          <button
            type="button"
            className="st-top-gear"
            aria-label="Open Character Profile & 3D Model"
            onClick={onOpenProfile}
          >
            <UserRound size={16} />
          </button>

          <button
            type="button"
            className="st-top-gear"
            aria-label="Open API & App Settings"
            onClick={onOpenSettings}
          >
            <Settings size={16} />
          </button>
        </div>
      </header>

      {/* MIDDLE STUDIO LAYER */}
      <div className="st-middle">
        {/* Top Floating Speech Bubble showing greeting or latest AI reply */}
        <button
          type="button"
          className="st-speech-bubble"
          onClick={() => (isSpeaking ? onStopSpeak() : onSpeakText(greetingText))}
          title={isSpeaking ? "Tap to stop voice" : "Tap to hear voice"}
        >
          <p className="st-speech-text">{greetingText}</p>
          <div className="st-speech-wave" aria-hidden="true">
            {WAVE_HEIGHTS.map((h, idx) => (
              <span
                key={idx}
                className={`st-wave-bar ${isSpeaking ? "is-live" : ""}`}
                style={{ height: `${h}%`, animationDelay: `${idx * 0.08}s` }}
              />
            ))}
          </div>
        </button>

        {/* LEFT SIDEBAR: Scrollable Avatar Rail for quick character switching */}
        <aside className="st-avatar-rail" aria-label="Switch AI character">
          {CHARACTERS.map((c) => {
            const active = c.id === character.id;
            return (
              <button
                key={c.id}
                type="button"
                className={`st-rail-avatar-btn ${active ? "active" : ""}`}
                style={{ "--st-accent": c.accent } as React.CSSProperties}
                onClick={() => onSelectCharacter(c.id)}
                title={`Switch to ${c.name}`}
              >
                <div
                  role="img"
                  aria-label={c.name}
                  className="st-rail-avatar-img"
                  style={getCharacterFaceStyle(c.id)}
                />
                <span className="st-rail-name">{c.name}</span>
              </button>
            );
          })}
        </aside>

        {/* RIGHT FLOATING PANEL: Emotion, Mode, Memory, Action, Voice & Camera */}
        <aside className="st-right-col">
          {/* Emotion Row */}
          <section className="st-card">
            <h2 className="st-card-title">Emotion</h2>
            <div className="st-mood-grid">
              {MOOD_OPTIONS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  aria-label={m.label}
                  className={`st-mood-btn ${settings.emotionId === m.id ? "is-active" : ""}`}
                  onClick={() => onUpdateSettings({ emotionId: m.id })}
                >
                  {m.emoji}
                </button>
              ))}
            </div>
          </section>

          {/* Mode & Memory Toggles */}
          <section className="st-card">
            <div className="st-toggle-pair">
              <button
                type="button"
                className={`st-tile-sm ${isOnline ? "is-on" : ""}`}
                onClick={() => onUpdateSettings({ mode: "online" })}
              >
                <Globe size={12} />
                <span>Online</span>
              </button>
              <button
                type="button"
                className={`st-tile-sm ${!isOnline ? "is-off" : ""}`}
                onClick={() => onUpdateSettings({ mode: "offline" })}
              >
                <WifiOff size={12} />
                <span>Offline</span>
              </button>
            </div>
            <div className="st-toggle-pair" style={{ marginTop: 5 }}>
              <button
                type="button"
                className={`st-tile-sm ${settings.memoryOn ? "is-on" : ""}`}
                onClick={() => onUpdateSettings({ memoryOn: true })}
              >
                <Brain size={12} />
                <span>Mem On</span>
              </button>
              <button
                type="button"
                className={`st-tile-sm ${!settings.memoryOn ? "is-off" : ""}`}
                onClick={() => onUpdateSettings({ memoryOn: false })}
              >
                <Database size={12} />
                <span>Off</span>
              </button>
            </div>
          </section>

          {/* Action Buttons (Wave, Dance, Sit, Smile) */}
          <section className="st-card">
            <h2 className="st-card-title">Action</h2>
            <div className="st-grid-2">
              {ACTION_TILES.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`st-tile ${settings.poseId === item.id ? "is-active" : ""}`}
                    onClick={() => onUpdateSettings({ poseId: item.id })}
                  >
                    <Icon size={14} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Voice & Volume */}
          <section className="st-card">
            <div className="st-select-row">
              <span className="st-row-icon st-icon-voice">
                <AudioWaveform size={12} />
              </span>
              <select
                aria-label="Voice Style"
                className="st-select"
                value={currentVoicePreset}
                onChange={(e) => {
                  const hit = VOICE_PRESETS.find((v) => v.id === e.target.value);
                  if (hit) {
                    onUpdateSettings({ voicePitch: hit.pitch, voiceRate: hit.rate });
                  }
                }}
              >
                {VOICE_PRESETS.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
              <ChevronDown size={12} className="st-select-arrow" />
            </div>

            <div className="st-volume-row">
              <button
                type="button"
                className="st-vol-btn"
                aria-label={volume > 0 ? "Mute Volume" : "Unmute Volume"}
                onClick={() => onVolumeChange(volume > 0 ? 0 : 1)}
              >
                {volume > 0 ? <Volume2 size={13} /> : <VolumeX size={13} />}
              </button>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                aria-label="Voice Volume"
                className="st-volume-slider"
                value={volume}
                onChange={(e) => onVolumeChange(Number(e.target.value))}
              />
            </div>

            <div className="st-cam-row">
              <button
                type="button"
                className={`st-cam-mini ${studioRotate ? "is-active" : ""}`}
                onClick={onToggleRotate}
                title="Rotate"
                aria-label="Toggle auto rotate"
              >
                <RotateCw size={12} />
              </button>
              <button
                type="button"
                className={`st-cam-mini ${studioZoom > 1.05 ? "is-active" : ""}`}
                onClick={onToggleZoom}
                title="Zoom"
                aria-label="Toggle zoom"
              >
                <Search size={12} />
              </button>
              <button
                type="button"
                className="st-cam-mini"
                onClick={onResetStage}
                title="Reset"
                aria-label="Reset camera"
              >
                <RotateCcw size={12} />
              </button>
              <button
                type="button"
                className={`st-cam-mini ${isFullscreen ? "is-active" : ""}`}
                onClick={() => void toggleFullscreen()}
                title="Fullscreen"
                aria-label="Toggle fullscreen"
              >
                {isFullscreen ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
              </button>
            </div>
          </section>

          {/* Compact Talk Mode trigger */}
          <button
            type="button"
            className="st-btn-glass st-voice-btn"
            onClick={() => onOpenModal("voice")}
          >
            <Mic size={14} />
            <span>Talk · {currentMood.label}</span>
          </button>
        </aside>
      </div>

      {/* BOTTOM BAR: Quick Actions (Chat, Game, Learn, Songs, Story) + Prominent Green Call Button */}
      <footer className="st-bottombar">
        <div className="st-bottom-dock">
          {STUDIO_APPS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className="st-dock-btn"
                onClick={() => onOpenModal(item.id)}
              >
                <Icon size={16} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          className="st-call-btn"
          aria-label={`Start live video call with ${character.name}`}
          onClick={onOpenVideoCall}
        >
          <Phone size={20} />
          <span>Call</span>
        </button>
      </footer>
    </div>
  );
}
