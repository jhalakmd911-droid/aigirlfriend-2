"use client";

import { useEffect, useRef, useState } from "react";
import {
  AudioWaveform,
  BookOpen,
  Brain,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  Crown,
  Gamepad2,
  GraduationCap,
  Hand,
  HandHeart,
  Heart,
  Home,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  MessageSquareText,
  Mic,
  Minimize2,
  Music,
  Music2,
  Phone,
  Play,
  RotateCcw,
  RotateCw,
  Search,
  Send,
  Settings,
  Smile,
  UserRound,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  CHARACTERS,
  generateOfflineReply,
  getCharacterFaceStyle,
  getCharacterGreeting,
} from "@/lib/characters";
import { cycleAppLanguage } from "@/lib/voices";
import type {
  ActiveModal,
  CharacterConfig,
  CharacterId,
  CharacterRuntimeSettings,
  ChatMessage,
  MemoryItem,
} from "@/lib/types";

interface CharacterStudioViewProps {
  character: CharacterConfig;
  settings: CharacterRuntimeSettings;
  allSettings: Record<CharacterId, CharacterRuntimeSettings>;
  messages: ChatMessage[];
  memories: MemoryItem[];
  isSpeaking: boolean;
  volume: number;
  latestReply: string | null;
  studioZoom: number;
  studioRotate: boolean;
  onSelectCharacter: (id: CharacterId) => void;
  onVolumeChange: (val: number) => void;
  onUpdateSettings: (patch: Partial<CharacterRuntimeSettings>) => void;
  onMessagesChange: (next: ChatMessage[]) => void;
  onLatestReply: (text: string) => void;
  onToggleRotate: () => void;
  onToggleZoom: () => void;
  onResetStage: () => void;
  onSpeakText: (text: string) => void;
  onStopSpeak: () => void;
  onOpenModal: (modal: ActiveModal) => void;
  onOpenVideoCall: () => void;
  onOpenSettings: () => void;
  onOpenProfile: () => void;
  onGoHome?: () => void;
}

const VOICE_PRESETS = [
  { id: "soft", label: "Soft Voice", pitch: 1.05, rate: 0.93 },
  { id: "sweet", label: "Sweet Voice", pitch: 1.12, rate: 0.94 },
  { id: "cheerful", label: "Cheerful", pitch: 1.1, rate: 1.0 },
  { id: "calm", label: "Calm & Warm", pitch: 1.0, rate: 0.9 },
  { id: "bright", label: "Energetic", pitch: 1.08, rate: 0.98 },
];

const MOOD_OPTIONS = [
  { id: "smile", label: "Happy", emoji: "😀" },
  { id: "love", label: "Love", emoji: "😍" },
  { id: "kiss", label: "Kiss", emoji: "😘" },
  { id: "cry", label: "Sad", emoji: "😭" },
  { id: "grumpy", label: "Grumpy", emoji: "😠" },
  { id: "angry", label: "Angry", emoji: "😡" },
];

const POSE_CYCLE = ["wave", "dance", "sit", "smile", "pose"] as const;

const BOTTOM_APPS = [
  { id: "game" as const, label: "Game", icon: Gamepad2 },
  { id: "learn" as const, label: "Learn", icon: GraduationCap },
  { id: "songs" as const, label: "Songs", icon: Music },
  { id: "story" as const, label: "Story", icon: BookOpen },
  { id: "photo" as const, label: "Photo", icon: ImageIcon },
  { id: "video" as const, label: "Video", icon: Clapperboard },
];

const WAVE_HEIGHTS = [32, 60, 42, 96, 62, 100, 74, 88, 50, 72];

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
  allSettings,
  messages,
  memories,
  isSpeaking,
  volume,
  latestReply,
  studioZoom,
  studioRotate,
  onSelectCharacter,
  onVolumeChange,
  onUpdateSettings,
  onMessagesChange,
  onLatestReply,
  onToggleRotate,
  onToggleZoom,
  onResetStage,
  onSpeakText,
  onStopSpeak,
  onOpenModal,
  onOpenVideoCall,
  onOpenSettings,
  onOpenProfile,
}: CharacterStudioViewProps) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showPicker, setShowPicker] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [chatBusy, setChatBusy] = useState(false);
  const [chatExpanded, setChatExpanded] = useState(false);
  const [chatMinimized, setChatMinimized] = useState(false);
  const [chatErr, setChatErr] = useState<string | null>(null);

  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const chatInputRef = useRef<HTMLInputElement | null>(null);

  const isOnline = settings.mode === "online";
  const currentVoicePreset = inferVoicePreset(settings.voicePitch, settings.voiceRate);
  const currentMood = MOOD_OPTIONS.find((m) => m.id === settings.emotionId) ?? MOOD_OPTIONS[0];
  const greetingText = latestReply || getCharacterGreeting(character, settings.language);

  // Auto-scroll tiny chat list to newest message
  useEffect(() => {
    const el = chatScrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length, chatExpanded, character.id, chatBusy]);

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
      // fullscreen unavailable inside sandbox iframe
    }
  };

  const handlePlayAnimation = () => {
    const idx = POSE_CYCLE.indexOf(settings.poseId as (typeof POSE_CYCLE)[number]);
    const nextPose = POSE_CYCLE[(idx + 1) % POSE_CYCLE.length];
    onUpdateSettings({ poseId: nextPose });
  };

  const handleCycleExpression = () => {
    const idx = MOOD_OPTIONS.findIndex((m) => m.id === settings.emotionId);
    const nextMood = MOOD_OPTIONS[(idx + 1) % MOOD_OPTIONS.length];
    onUpdateSettings({ emotionId: nextMood.id });
  };

  const handleQuickKiss = () => {
    onUpdateSettings({ emotionId: "kiss", poseId: "smile" });
    onSpeakText(
      settings.language === "BN"
        ? "উম্মাহ... আমার দিকে এভাবে তাকিয়ে থেকো না তো!"
        : settings.language === "AR"
        ? "موااه... لا تنظر إليّ هكذا وإلا سأخجل!"
        : "Mwah... don't look at me like that or I'll blush!"
    );
  };

  const handleQuickHug = () => {
    onUpdateSettings({ emotionId: "love", poseId: "pose" });
    onSpeakText(
      settings.language === "BN"
        ? "এসো... একটু কাছে এসো, মনটা হালকা লাগবে।"
        : settings.language === "AR"
        ? "تعال إلى جانبي... عناق دافئ يجعل كل شيء أجمل."
        : "Come here... a warm hug makes everything softer."
    );
  };

  const handleFocusInlineChat = () => {
    setChatMinimized(false);
    setTimeout(() => chatInputRef.current?.focus(), 40);
  };

  const handleSendMiniChat = async () => {
    const text = chatInput.trim();
    if (!text || chatBusy) return;

    setChatInput("");
    setChatErr(null);

    const lastPrev = messages[messages.length - 1];
    const lastGapMinutes = lastPrev
      ? Math.max(0, Math.round((Date.now() - lastPrev.timestamp) / 60000))
      : undefined;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: "user",
      content: text,
      timestamp: Date.now(),
      mode: isOnline ? "online" : "offline",
    };
    const withUser = [...messages, userMsg];
    onMessagesChange(withUser);
    setChatBusy(true);

    try {
      const effectiveOnline =
        isOnline && (typeof navigator === "undefined" || navigator.onLine);

      if (effectiveOnline) {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            characterId: character.id,
            provider: settings.provider,
            model: settings.model,
            message: text,
            history: messages.slice(-10).map((m) => ({ role: m.role, content: m.content })),
            memories: settings.memoryOn ? memories.slice(-12).map((m) => m.text) : [],
            language: settings.language,
            emotion: settings.emotionId,
            stream: false,
            lastGapMinutes,
          }),
        });

        if (res.ok) {
          const data = (await res.json().catch(() => ({}))) as {
            reply?: string;
            provider?: string;
          };
          const reply = (data.reply || "").trim();
          if (reply) {
            const aiMsg: ChatMessage = {
              id: `a_${Date.now()}`,
              role: "assistant",
              content: reply,
              timestamp: Date.now(),
              mode: "online",
              provider: data.provider || settings.provider,
            };
            onMessagesChange([...withUser, aiMsg]);
            onLatestReply(reply);
            onSpeakText(reply);
            return;
          }
        }
      }

      // Graceful offline/local fallback so chat works smoothly in one page
      const offlineReply = generateOfflineReply(
        character.id,
        text,
        settings.language,
        settings.memoryOn ? memories : [],
        lastGapMinutes
      );
      const aiMsg: ChatMessage = {
        id: `a_${Date.now()}`,
        role: "assistant",
        content: offlineReply,
        timestamp: Date.now(),
        mode: "offline",
        provider: "local",
      };
      onMessagesChange([...withUser, aiMsg]);
      onLatestReply(offlineReply);
      onSpeakText(offlineReply);
    } catch {
      const offlineReply = generateOfflineReply(
        character.id,
        text,
        settings.language,
        settings.memoryOn ? memories : [],
        lastGapMinutes
      );
      const aiMsg: ChatMessage = {
        id: `a_${Date.now()}`,
        role: "assistant",
        content: offlineReply,
        timestamp: Date.now(),
        mode: "offline",
        provider: "local",
      };
      onMessagesChange([...withUser, aiMsg]);
      onLatestReply(offlineReply);
      setChatErr(
        settings.language === "BN"
          ? "অফলাইন মোডে উত্তর দেওয়া হয়েছে"
          : settings.language === "AR"
          ? "تم الرد في الوضع دون إنترنت"
          : "Replied offline"
      );
    } finally {
      setChatBusy(false);
    }
  };

  const visibleMessages = chatExpanded ? messages.slice(-12) : messages.slice(-2);

  return (
    <div
      className="neo-shell"
      role="region"
      aria-label={`${character.name} AI Companion Studio`}
      style={{ "--neo-accent": character.accent } as React.CSSProperties}
    >
      {/* TOP BAR */}
      <header className="neo-topbar">
        <div className="neo-brand">
          <svg className="neo-heart-logo" viewBox="0 0 64 58" aria-hidden="true">
            <defs>
              <linearGradient id="neoHeartGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#ff9ce0" />
                <stop offset="55%" stopColor="#ec4899" />
                <stop offset="100%" stopColor="#a855f7" />
              </linearGradient>
            </defs>
            <path
              d="M32 54S6 37.8 6 19.5C6 10.5 13 4 21.5 4c5.1 0 9.6 2.5 10.5 6.2C32.9 6.5 37.4 4 42.5 4 51 4 58 10.5 58 19.5 58 37.8 32 54 32 54z"
              fill="rgba(34, 8, 62, 0.52)"
              stroke="url(#neoHeartGrad)"
              strokeWidth="4.4"
            />
            <path
              d="M32 45S14 33.8 14 21.2C14 15.2 18.8 11 24.4 11c3.4 0 6.4 1.7 7.6 4.4 1.2-2.7 4.2-4.4 7.6-4.4C45.2 11 50 15.2 50 21.2 50 33.8 32 45 32 45z"
              fill="none"
              stroke="#ff6bd6"
              strokeWidth="3.2"
            />
          </svg>
          <div className="neo-brand-text">
            <div className="neo-brand-title-row">
              <h1 className="neo-brand-title">AI Girlfriend</h1>
              <Crown size={15} className="neo-crown" fill="#facc15" />
            </div>
            <p className="neo-brand-sub">Super AI Companion ❤️</p>
          </div>
        </div>

        <div className="neo-top-right">
          <div className="neo-status-island">
            <button
              type="button"
              className={`neo-status-btn ${isOnline ? "is-online" : "is-offline"}`}
              onClick={() => onUpdateSettings({ mode: isOnline ? "offline" : "online" })}
              title="Toggle Online / Offline mode"
            >
              <span className="neo-status-dot" aria-hidden="true" />
              <span>{isOnline ? "Online" : "Offline"}</span>
            </button>

            <span className="neo-island-sep" aria-hidden="true" />

            <button
              type="button"
              className="neo-lang-btn"
              onClick={() =>
                onUpdateSettings({ language: cycleAppLanguage(settings.language) })
              }
              title="Switch Bengali / English / Arabic"
            >
              {settings.language}
            </button>

            <span className="neo-island-sep" aria-hidden="true" />

            <button
              type="button"
              className="neo-island-icon"
              onClick={onOpenVideoCall}
              aria-label={`Call ${character.name}`}
              title={`Call ${character.name}`}
            >
              <Phone size={12} />
            </button>
          </div>

          <button
            type="button"
            className="neo-top-gear"
            onClick={onOpenProfile}
            aria-label={`Open ${character.name} profile and 3D model`}
            title="Profile & 3D Model"
          >
            <UserRound size={14} />
          </button>

          <button
            type="button"
            className="neo-top-gear"
            onClick={onOpenSettings}
            aria-label="Open Settings"
            title="Settings"
          >
            <Settings size={14} />
          </button>
        </div>
      </header>

      {/* MIDDLE STAGE: ALL controls neatly on LEFT | RIGHT side clean & open with compact inline chat at bottom-right */}
      <div className="neo-middle">
        {/* CONSOLIDATED LEFT RAIL */}
        <aside className="neo-left-col" aria-label="All companion controls">
          <button
            type="button"
            className="neo-active-card"
            onClick={() => setShowPicker(true)}
            title="Tap to switch companion"
          >
            <div className="neo-active-photo-wrap">
              <div
                role="img"
                aria-label={character.name}
                className="neo-active-photo"
                style={getCharacterFaceStyle(character.id)}
              />
            </div>
            <span className="neo-active-name">{character.name}</span>
            <span className="neo-active-role">
              {settings.language === "BN" ? character.bnRole : character.role}
            </span>
          </button>

          {/* Compact 1-tap switcher for all 5 companions */}
          <div className="neo-mini-row" aria-label="Quick switch character">
            {CHARACTERS.map((c) => {
              const active = c.id === character.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  className={`neo-mini-dot ${active ? "is-active" : ""}`}
                  style={{ "--dot-accent": c.accent } as React.CSSProperties}
                  onClick={() => onSelectCharacter(c.id)}
                  title={c.name}
                  aria-label={`Switch to ${c.name}`}
                >
                  <div
                    role="img"
                    aria-hidden="true"
                    className="neo-mini-dot-img"
                    style={getCharacterFaceStyle(c.id)}
                  />
                </button>
              );
            })}
          </div>

          {/* Primary Action Pills */}
          <div className="neo-left-pills">
            <button
              type="button"
              className="neo-pill-btn is-primary"
              onClick={handlePlayAnimation}
              title="Play Animation"
            >
              <Play size={11} fill="currentColor" className="neo-pill-ico" />
              <span className="neo-lbl-full">Play Animation</span>
              <span className="neo-lbl-short">Play</span>
            </button>

            <button
              type="button"
              className="neo-pill-btn"
              onClick={onOpenVideoCall}
              title="Talk Mode"
            >
              <Mic size={11} className="neo-pill-ico" />
              <span className="neo-lbl-full">Talk Mode</span>
              <span className="neo-lbl-short">Talk</span>
            </button>

            <button
              type="button"
              className={`neo-pill-btn ${settings.poseId === "dance" ? "is-active" : ""}`}
              onClick={() => onUpdateSettings({ poseId: "dance" })}
              title="Dance"
            >
              <Music2 size={11} className="neo-pill-ico" />
              <span>Dance</span>
            </button>

            <button
              type="button"
              className="neo-pill-btn"
              onClick={handleCycleExpression}
              title="Expression"
            >
              <Smile size={11} className="neo-pill-ico" />
              <span className="neo-lbl-full">Expression</span>
              <span className="neo-lbl-short">Mood</span>
            </button>

            <button
              type="button"
              className={`neo-pill-btn ${!chatMinimized ? "is-active" : ""}`}
              onClick={handleFocusInlineChat}
              title="Chat on this page"
            >
              <MessageSquareText size={11} className="neo-pill-ico" />
              <span>Chat</span>
            </button>

            <button
              type="button"
              className="neo-pill-btn"
              onClick={() => onOpenModal("memory")}
              title="Memory"
            >
              <Brain size={11} className="neo-pill-ico" />
              <span className="neo-lbl-full">Memory</span>
              <span className="neo-lbl-short">Mem</span>
            </button>
          </div>

          <div className="neo-left-divider" aria-hidden="true" />

          {/* Moved from Right: Quick Actions in matching compact left-pill style */}
          <div className="neo-left-grid-2" aria-label="Quick actions">
            <button
              type="button"
              className={`neo-mini-pill ${settings.emotionId === "kiss" ? "is-active" : ""}`}
              onClick={handleQuickKiss}
              title="Kiss"
            >
              <Heart size={10} />
              <span>Kiss</span>
            </button>
            <button
              type="button"
              className={`neo-mini-pill ${settings.emotionId === "love" ? "is-active" : ""}`}
              onClick={handleQuickHug}
              title="Hug"
            >
              <HandHeart size={10} />
              <span>Hug</span>
            </button>
            <button
              type="button"
              className={`neo-mini-pill ${settings.poseId === "wave" ? "is-active" : ""}`}
              onClick={() => onUpdateSettings({ poseId: "wave" })}
              title="Wave"
            >
              <Hand size={10} />
              <span>Wave</span>
            </button>
            <button
              type="button"
              className={`neo-mini-pill ${settings.poseId === "dance" ? "is-active" : ""}`}
              onClick={() => onUpdateSettings({ poseId: "dance" })}
              title="Dance"
            >
              <Music2 size={10} />
              <span>Dance</span>
            </button>
          </div>

          {/* Moved from Right: Character Control in matching compact left-pill style */}
          <div className="neo-left-grid-2" aria-label="Character controls">
            <button
              type="button"
              className={`neo-mini-pill ${studioRotate ? "is-active" : ""}`}
              onClick={onToggleRotate}
              title="Rotate"
            >
              <RotateCw size={10} />
              <span>Rotate</span>
            </button>
            <button
              type="button"
              className={`neo-mini-pill ${studioZoom > 1.05 ? "is-active" : ""}`}
              onClick={onToggleZoom}
              title="Zoom"
            >
              <Search size={10} />
              <span>Zoom</span>
            </button>
            <button
              type="button"
              className="neo-mini-pill"
              onClick={onResetStage}
              title="Reset"
            >
              <RotateCcw size={10} />
              <span>Reset</span>
            </button>
            <button
              type="button"
              className={`neo-mini-pill ${isFullscreen ? "is-active" : ""}`}
              onClick={() => void toggleFullscreen()}
              title="Fullscreen"
            >
              {isFullscreen ? <Minimize2 size={10} /> : <Maximize2 size={10} />}
              <span>Full</span>
            </button>
          </div>

          {/* Moved from Right: Compact Voice & Mood Capsule matching left rail */}
          <div className="neo-left-voice" aria-label="Voice and mood controls">
            <div className="neo-select-wrap">
              <span className="neo-select-icon is-voice" aria-hidden="true">
                <AudioWaveform size={10} />
              </span>
              <select
                aria-label="Voice Style"
                className="neo-select"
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
              <ChevronDown size={10} className="neo-select-caret" aria-hidden="true" />
            </div>

            <div className="neo-select-wrap">
              <span className="neo-select-icon" aria-hidden="true">
                {currentMood.emoji}
              </span>
              <select
                aria-label="Character Mood"
                className="neo-select"
                value={settings.emotionId}
                onChange={(e) => onUpdateSettings({ emotionId: e.target.value })}
              >
                {MOOD_OPTIONS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
              <ChevronDown size={10} className="neo-select-caret" aria-hidden="true" />
            </div>

            <div className="neo-volume-row">
              <button
                type="button"
                className="neo-vol-btn"
                aria-label={volume > 0 ? "Mute Voice" : "Unmute Voice"}
                onClick={() => onVolumeChange(volume > 0 ? 0 : 1)}
              >
                {volume > 0 ? <Volume2 size={11} /> : <VolumeX size={11} />}
              </button>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                aria-label="Voice Volume"
                className="neo-volume-slider"
                value={volume}
                onChange={(e) => onVolumeChange(Number(e.target.value))}
              />
            </div>
          </div>
        </aside>

        {/* RIGHT SIDE: Completely clean & open at top/middle; compact single-page live chat at bottom-right */}
        <div className="neo-right-empty">
          {chatMinimized ? (
            <button
              type="button"
              className="neo-chat-launcher"
              onClick={() => setChatMinimized(false)}
              title="Open mini chat"
            >
              <MessageSquareText size={13} />
              <span>
                {settings.language === "BN"
                  ? "চ্যাট"
                  : settings.language === "AR"
                  ? "دردشة"
                  : "Chat"}
              </span>
            </button>
          ) : (
            <section
              className={`neo-mini-chat ${chatExpanded ? "is-expanded" : ""}`}
              aria-label={`Live chat with ${character.name}`}
            >
              {/* Tiny Header */}
              <div className="neo-mc-head">
                <button
                  type="button"
                  className="neo-mc-voice"
                  onClick={() => (isSpeaking ? onStopSpeak() : onSpeakText(greetingText))}
                  title={isSpeaking ? "Stop voice" : "Play last reply"}
                >
                  <span className={`neo-mc-dot ${isOnline ? "is-on" : ""}`} />
                  <span className="neo-mc-name">{character.name}</span>
                  <div className="neo-mc-wave" aria-hidden="true">
                    {WAVE_HEIGHTS.slice(0, 6).map((h, i) => (
                      <span
                        key={i}
                        className={`neo-wave-bar ${isSpeaking ? "is-live" : ""}`}
                        style={{ height: `${h}%`, animationDelay: `${i * 0.08}s` }}
                      />
                    ))}
                  </div>
                </button>

                <div className="neo-mc-actions">
                  <button
                    type="button"
                    className="neo-mc-ico"
                    onClick={() => setChatExpanded((v) => !v)}
                    aria-label={chatExpanded ? "Shrink chat" : "Expand chat"}
                    title={chatExpanded ? "Shrink chat" : "Expand chat"}
                  >
                    {chatExpanded ? <ChevronDown size={11} /> : <ChevronUp size={11} />}
                  </button>
                  <button
                    type="button"
                    className="neo-mc-ico"
                    onClick={() => onOpenModal("chat")}
                    aria-label="Open full chat"
                    title="Full chat & voice"
                  >
                    <Maximize2 size={10} />
                  </button>
                  <button
                    type="button"
                    className="neo-mc-ico"
                    onClick={() => setChatMinimized(true)}
                    aria-label="Hide mini chat"
                    title="Hide mini chat"
                  >
                    <X size={11} />
                  </button>
                </div>
              </div>

              {/* Messages */}
              <div ref={chatScrollRef} className="neo-mc-list">
                {visibleMessages.length === 0 ? (
                  <div className="neo-mc-msg is-ai">{greetingText}</div>
                ) : (
                  visibleMessages.map((m) => (
                    <div
                      key={m.id}
                      className={`neo-mc-msg ${m.role === "user" ? "is-me" : "is-ai"}`}
                    >
                      {m.content}
                    </div>
                  ))
                )}
                {chatBusy && (
                  <div className="neo-mc-msg is-ai neo-mc-typing">
                    <Loader2 size={10} className="neo-spin" />
                    <span>
                      {settings.language === "BN"
                        ? "লিখছি..."
                        : settings.language === "AR"
                        ? "أكتب..."
                        : "Typing..."}
                    </span>
                  </div>
                )}
                {chatErr && <div className="neo-mc-err">{chatErr}</div>}
              </div>

              {/* Compact Input Bar */}
              <form
                className="neo-mc-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSendMiniChat();
                }}
              >
                <input
                  ref={chatInputRef}
                  type="text"
                  className="neo-mc-input"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder={
                    settings.language === "BN"
                      ? "মেসেজ লিখো..."
                      : settings.language === "AR"
                      ? "اكتب رسالة..."
                      : "Message..."
                  }
                  aria-label="Type message"
                  disabled={chatBusy}
                />
                <button
                  type="submit"
                  className="neo-mc-send"
                  aria-label="Send message"
                  disabled={chatBusy || !chatInput.trim()}
                >
                  <Send size={11} />
                </button>
              </form>
            </section>
          )}
        </div>
      </div>

      {/* BOTTOM BAR: 6 Purple Neon App Tiles + Large Glowing Circular Home Button */}
      <footer className="neo-bottombar">
        <div className="neo-bottom-dock">
          {BOTTOM_APPS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className="neo-dock-btn"
                onClick={() => onOpenModal(item.id)}
              >
                <Icon size={17} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          className="neo-home-fab"
          aria-label="Choose AI Companion"
          onClick={() => setShowPicker(true)}
        >
          <Home size={20} />
          <span>Home</span>
        </button>
      </footer>

      {/* NEON PURPLE 5-CHARACTER SWITCHER OVERLAY (Opened by tapping Home or Active Portrait Card) */}
      {showPicker && (
        <div
          className="neo-picker-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Select your companion"
          onClick={() => setShowPicker(false)}
        >
          <div className="neo-picker-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="neo-picker-head">
              <div>
                <h2 className="neo-picker-title">Choose Companion</h2>
                <p className="neo-picker-sub">Tap any portrait to enter her full-screen studio</p>
              </div>
              <button
                type="button"
                className="neo-picker-close"
                aria-label="Close selector"
                onClick={() => setShowPicker(false)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="neo-picker-grid">
              {CHARACTERS.map((c) => {
                const isActive = c.id === character.id;
                const s = allSettings[c.id];
                return (
                  <button
                    key={c.id}
                    type="button"
                    className={`neo-picker-card ${isActive ? "is-active" : ""}`}
                    style={{ "--pick-accent": c.accent } as React.CSSProperties}
                    onClick={() => {
                      onSelectCharacter(c.id);
                      setShowPicker(false);
                    }}
                  >
                    <img
                      src={c.photo}
                      alt={c.name}
                      className="neo-picker-img"
                      referrerPolicy="no-referrer"
                    />
                    <div className="neo-picker-scrim" />
                    <div className="neo-picker-meta">
                      <span className="neo-picker-name">{c.name}</span>
                      <span className="neo-picker-role">
                        {s?.language === "BN" ? c.bnRole : c.role}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
