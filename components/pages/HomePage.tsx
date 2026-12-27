"use client";

import { useState, useEffect, useMemo } from "react";
import {
  Bell,
  BookOpen,
  ChevronDown,
  Clapperboard,
  Crown,
  Gamepad2,
  Globe,
  Headphones,
  Maximize2,
  MessageCircle,
  Mic,
  Music,
  Phone,
  RefreshCw,
  Settings,
  ShieldCheck,
  WifiOff,
  X,
  Zap,
} from "lucide-react";
import { getPhoto } from "@/lib/characterPhotos";

interface HomePageProps {
  onNavigate: (tab: string) => void;
  onOpenProfile: (characterId: string) => void;
}

interface CompanionCharacter {
  id: string;
  label: string;
  bnName: string;
  photo: string;
  role: string;
  photoKey?: string;
}

const CHARACTERS: CompanionCharacter[] = [
  { id: "zin", label: "Zin", bnName: "জিন", photo: "/images/Mira-ai-8612900.jpg", role: "Virtual Best Friend" },
  { id: "maya", label: "Maya", bnName: "মায়া", photo: "/images/Mira2-8296163.jpg", role: "Sweet Companion" },
  { id: "farzana", label: "Farzana", bnName: "ফারজানা", photo: "/images/Jan-ai-generated-8285212.jpg", role: "Smart & Caring" },
  { id: "emma", label: "Emma", bnName: "এমা", photo: "/images/Emma-stuff-ai-generated-8494624.jpg", role: "Romantic Partner", photoKey: "emma" },
  { id: "jan", label: "Jan", bnName: "জান", photo: "/images/naw_20261002_031328.jpg", role: "Girlfriend & Assistant", photoKey: "jan" },
  { id: "lily", label: "Lily", bnName: "লিলি", photo: "/images/Lile2-8059037.jpg", role: "Business Manager", photoKey: "lily" },
  { id: "mira", label: "Mira", bnName: "মিরা", photo: "/images/Jan2-8404588.png", role: "Personal Assistant", photoKey: "javed" },
  { id: "nadia", label: "Nadia", bnName: "নাদিয়া", photo: "/images/Nadia007-ai-generated-8822022.jpg", role: "Creative & Social", photoKey: "ayat" },
  { id: "nusrat", label: "Nusrat", bnName: "নুসরাত", photo: "/images/Jan-ai-generated-8285212.jpg", role: "Friendly Listener" },
  { id: "mishti", label: "মিষ্টি বউ", bnName: "মিষ্টি বউ", photo: "/images/Mira2-8296163.jpg", role: "Loving Companion" },
];

const EMOTIONS = [
  { id: "happy", emoji: "😀", label: "Happy", bnLine: "আজ আমার মন খুব ভালো! চলো গল্প করি!", enLine: "I'm feeling so happy today! Let's talk!" },
  { id: "love", emoji: "😍", label: "Love", bnLine: "তুমি পাশে থাকলে সব সুন্দর লাগে!", enLine: "Everything feels lovely when you're here!" },
  { id: "laugh", emoji: "😆", label: "Playful", bnLine: "হাহা! আজ একটু মজা করা যাক!", enLine: "Haha! Let's have some fun today!" },
  { id: "sad", emoji: "😢", label: "Caring", bnLine: "মন খারাপ? আমি সবসময় তোমার পাশে আছি।", enLine: "Feeling down? I'm always right here for you." },
  { id: "wow", emoji: "😮", label: "Excited", bnLine: "ওয়াও! দারুণ কিছু বলবে নাকি?", enLine: "Whoa! Do you have exciting news?" },
];

const WAVE_HEIGHTS = [24, 44, 30, 72, 48, 88, 60, 100, 68, 92, 54, 78, 42, 66, 36, 58, 28, 46];
const MINI_WAVE_HEIGHTS = [30, 58, 84, 48, 96, 66, 40, 76, 52, 28];

type OverlayModal = null | "game" | "learn" | "songs" | "story";

const MODAL_CONTENT: Record<Exclude<OverlayModal, null>, { title: string; subtitle: string; items: string[]; targetTab: string; targetLabel: string }> = {
  game: {
    title: "Play Game",
    subtitle: "Pick a quick activity to enjoy together",
    items: ["Word Chain Challenge", "Truth or Sweet Dare", "Quick Trivia Quiz", "Mood Guessing Game"],
    targetTab: "chat",
    targetLabel: "Play in Chat",
  },
  learn: {
    title: "Learn Together",
    subtitle: "Explore bite-sized topics with your companion",
    items: ["Daily English Practice", "Bengali Poetry & Idioms", "Focus & Productivity Tips", "Creative Writing Prompts"],
    targetTab: "chat",
    targetLabel: "Start Learning",
  },
  songs: {
    title: "Songs & Moods",
    subtitle: "Choose a vibe for your voice or chat session",
    items: ["Late Night Lo-Fi", "Soft Romantic Acoustic", "Rainy Day Melodies", "Happy Morning Hits"],
    targetTab: "voice",
    targetLabel: "Open Voice Mode",
  },
  story: {
    title: "Interactive Story",
    subtitle: "Continue a story scene with your companion",
    items: ["Moonlit Rooftop Cafe", "Rainy Train Journey", "Starry Beach Walk", "Secret Library Mystery"],
    targetTab: "chat",
    targetLabel: "Begin Story",
  },
};

export default function HomePage({ onNavigate, onOpenProfile }: HomePageProps) {
  const [selectedId, setSelectedId] = useState("zin");
  const [isListening, setIsListening] = useState(false);
  const [emotionId, setEmotionId] = useState("love");
  const [isOnline, setIsOnline] = useState(true);
  const [memoryOn, setMemoryOn] = useState(true);
  const [bgVoice, setBgVoice] = useState(true);
  const [language, setLanguage] = useState<"BN" | "EN">("BN");
  const [directCommand, setDirectCommand] = useState(false);
  const [floatOut, setFloatOut] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [showNotif, setShowNotif] = useState(false);
  const [activeModal, setActiveModal] = useState<OverlayModal>(null);
  const [customPhotos, setCustomPhotos] = useState<Record<string, string>>({});
  const [customNames, setCustomNames] = useState<Record<string, string>>({});
  const [hasInteractedEmotion, setHasInteractedEmotion] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const photosMap: Record<string, string> = {};
    CHARACTERS.forEach((char) => {
      if (char.photoKey) {
        const stored = getPhoto(char.photoKey);
        if (stored && stored.startsWith("data:")) {
          photosMap[char.id] = stored;
        }
      }
    });
    setCustomPhotos(photosMap);

    const savedNames = localStorage.getItem("customNames");
    if (savedNames) {
      try {
        setCustomNames(JSON.parse(savedNames));
      } catch {
        // ignore invalid stored JSON
      }
    }
  }, []);

  const activeChar = useMemo(
    () => CHARACTERS.find((c) => c.id === selectedId) || CHARACTERS[0],
    [selectedId]
  );

  const getCharImage = (char: CompanionCharacter): string => {
    return customPhotos[char.id] || char.photo;
  };

  const getCharLabel = (char: CompanionCharacter): string => {
    if (char.photoKey && customNames[char.photoKey]) {
      return customNames[char.photoKey];
    }
    return char.label;
  };

  const activeDisplayName = getCharLabel(activeChar);
  const activeEmotion = EMOTIONS.find((e) => e.id === emotionId) || EMOTIONS[1];

  const greetingText = useMemo(() => {
    if (isListening) {
      return language === "BN"
        ? `আমি শুনছি, বলো...`
        : `I'm listening, go ahead...`;
    }
    if (hasInteractedEmotion) {
      return language === "BN" ? activeEmotion.bnLine : activeEmotion.enLine;
    }
    if (language === "BN") {
      return `হ্যালো! আমি ${activeChar.bnName} ❤️\nতুমি কেমন আছো?`;
    }
    return `Hello! I'm ${activeDisplayName} ❤️\nHow are you today?`;
  }, [activeChar.bnName, activeDisplayName, activeEmotion, hasInteractedEmotion, isListening, language]);

  const handleReset = () => {
    setSelectedId("zin");
    setEmotionId("love");
    setHasInteractedEmotion(false);
    setIsOnline(true);
    setMemoryOn(true);
    setBgVoice(true);
    setLanguage("BN");
    setDirectCommand(false);
    setFloatOut(false);
    setIsListening(false);
    setShowDropdown(false);
    setShowNotif(false);
    setActiveModal(null);
  };

  const handleProfileClick = (char: CompanionCharacter) => {
    if (char.photoKey) {
      onOpenProfile(char.photoKey);
    } else {
      onOpenProfile("jan");
    }
  };

  return (
    <div className={`hub-root ${floatOut ? "hub-theater" : ""}`}>
      {/* Full-bleed character stage */}
      <div className="hub-bg-stage">
        <img
          src={getCharImage(activeChar)}
          alt=""
          aria-hidden="true"
          className="hub-bg-backdrop-blur"
          referrerPolicy="no-referrer"
        />
        <img
          src={getCharImage(activeChar)}
          alt={activeDisplayName}
          className="hub-bg-portrait"
          referrerPolicy="no-referrer"
        />
        <div className="hub-bg-neon-sign" aria-hidden="true">
          I ♡
          <br />
          you
        </div>
        <div className="hub-bg-scrim" />
      </div>

      {/* Main single-page layout */}
      <div className="hub-shell">
        {/* TOP BAR */}
        <header className="hub-topbar">
          <div className="hub-brand">
            <svg className="hub-brand-heart" viewBox="0 0 64 58" aria-hidden="true">
              <defs>
                <linearGradient id="hubHeartGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#ff79c6" />
                  <stop offset="55%" stopColor="#ff2d95" />
                  <stop offset="100%" stopColor="#9333ea" />
                </linearGradient>
              </defs>
              <path
                d="M32 54S6 37.8 6 19.5C6 10.5 13 4 21.5 4c5.1 0 9.6 2.5 10.5 6.2C32.9 6.5 37.4 4 42.5 4 51 4 58 10.5 58 19.5 58 37.8 32 54 32 54z"
                fill="url(#hubHeartGrad)"
                stroke="#ffb8e6"
                strokeWidth="2.5"
              />
              <path
                d="M30 48c-8-7-14-14-14-23 0-7 5-13 11-13 4 0 7 3 8 7 1 4 4 6 6 9-1 4-4 6-4 9 0 3 2 6 0 11H30z"
                fill="#140726"
                opacity="0.72"
              />
            </svg>
            <div className="hub-brand-text">
              <h1 className="hub-brand-title">AI Girlfriend</h1>
              <p className="hub-brand-sub">Your Virtual Best Friend ❤️</p>
            </div>
          </div>

          <div className="hub-active-pill-wrap">
            <div className="hub-active-pill">
              <div className="hub-crown-badge" aria-hidden="true">
                <Crown size={20} strokeWidth={2.2} />
              </div>

              <button
                type="button"
                className="hub-active-select"
                onClick={() => {
                  setShowNotif(false);
                  setShowDropdown((prev) => !prev);
                }}
              >
                <span className="hub-active-name-row">
                  <span>{activeDisplayName}</span>
                  <ChevronDown size={15} />
                </span>
                <span className={`hub-active-status ${isOnline ? "is-online" : "is-offline"}`}>
                  <span className="hub-status-dot" />
                  <span>{isOnline ? "Online" : "Offline"}</span>
                </span>
              </button>

              <button
                type="button"
                className="hub-pill-icon-btn"
                aria-label="Notifications"
                onClick={() => {
                  setShowDropdown(false);
                  setShowNotif((prev) => !prev);
                }}
              >
                <Bell size={18} />
                <span className="hub-notif-count">3</span>
              </button>

              <button
                type="button"
                className="hub-pill-icon-btn"
                aria-label="Settings"
                onClick={() => onNavigate("settings")}
              >
                <Settings size={18} />
              </button>
            </div>

            {showDropdown && (
              <div className="hub-dropdown">
                {CHARACTERS.map((char) => (
                  <button
                    key={char.id}
                    type="button"
                    className={`hub-dropdown-item ${char.id === selectedId ? "active" : ""}`}
                    onClick={() => {
                      setSelectedId(char.id);
                      setHasInteractedEmotion(false);
                      setShowDropdown(false);
                    }}
                  >
                    <img
                      src={getCharImage(char)}
                      alt={getCharLabel(char)}
                      className="hub-dropdown-avatar"
                      referrerPolicy="no-referrer"
                    />
                    <span style={{ flex: 1 }}>{getCharLabel(char)}</span>
                    <span style={{ fontSize: "10px", color: "#94a3b8" }}>{char.role}</span>
                  </button>
                ))}
                <button
                  type="button"
                  className="hub-dropdown-item"
                  style={{ marginTop: "4px", borderTop: "1px solid rgba(148,163,184,0.22)", justifyContent: "center", color: "#f472b6" }}
                  onClick={() => {
                    setShowDropdown(false);
                    handleProfileClick(activeChar);
                  }}
                >
                  Open Profile
                </button>
              </div>
            )}

            {showNotif && (
              <div className="hub-dropdown">
                <div style={{ padding: "4px 6px 8px", fontSize: "12px", fontWeight: 700, color: "#fff", borderBottom: "1px solid rgba(148,163,184,0.2)", marginBottom: "6px" }}>
                  Updates (3)
                </div>
                <button type="button" className="hub-dropdown-item" onClick={() => { setShowNotif(false); onNavigate("chat"); }}>
                  <MessageCircle size={15} color="#f472b6" />
                  <span>{activeDisplayName} is ready to chat</span>
                </button>
                <button type="button" className="hub-dropdown-item" onClick={() => { setShowNotif(false); onNavigate("memory"); }}>
                  <Zap size={15} color="#facc15" />
                  <span>Memory sync is {memoryOn ? "enabled" : "paused"}</span>
                </button>
                <button type="button" className="hub-dropdown-item" onClick={() => { setShowNotif(false); onNavigate("photos"); }}>
                  <Crown size={15} color="#38bdf8" />
                  <span>Explore photo gallery</span>
                </button>
              </div>
            )}
          </div>
        </header>

        {/* MIDDLE 3-COLUMN STAGE */}
        <div className="hub-middle">
          {/* LEFT CHARACTER RAIL */}
          <aside className="hub-left-rail" aria-label="Companions">
            {CHARACTERS.map((char) => {
              const isActive = char.id === selectedId;
              return (
                <button
                  key={char.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(char.id);
                    setHasInteractedEmotion(false);
                  }}
                  className={`hub-char-card ${isActive ? "active" : ""}`}
                >
                  <div className="hub-char-thumb-wrap">
                    <img
                      src={getCharImage(char)}
                      alt={getCharLabel(char)}
                      className="hub-char-thumb"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <span className="hub-char-label">{getCharLabel(char)}</span>
                </button>
              );
            })}
          </aside>

          {/* CENTER SPEECH BUBBLE */}
          <div className="hub-center-stage">
            <div className="hub-speech-bubble">
              <p className="hub-speech-text" style={{ whiteSpace: "pre-line" }}>
                {greetingText}
              </p>
              <div className="hub-speech-wave" aria-hidden="true">
                {MINI_WAVE_HEIGHTS.map((h, idx) => (
                  <span
                    key={idx}
                    className="hub-speech-bar"
                    style={{
                      height: `${h}%`,
                      animationDelay: `${idx * 0.08}s`,
                    }}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* RIGHT FLOATING CONTROL STACK */}
          <aside className="hub-right-rail">
            {/* Voice Control */}
            <section className="hub-panel">
              <div className="hub-voice-top">
                <button
                  type="button"
                  aria-label="Toggle Voice Control"
                  onClick={() => setIsListening((prev) => !prev)}
                  className={`hub-mic-btn ${isListening ? "listening" : ""}`}
                >
                  <Mic size={20} />
                </button>
                <span className="hub-panel-title" style={{ margin: 0 }}>
                  Voice Control
                </span>
              </div>
              <div className="hub-voice-wave" aria-hidden="true">
                {WAVE_HEIGHTS.map((h, idx) => (
                  <span
                    key={idx}
                    className={`hub-wave-bar ${isListening ? "" : "idle"}`}
                    style={{
                      height: `${h}%`,
                      animationDelay: `${idx * 0.07}s`,
                    }}
                  />
                ))}
              </div>
            </section>

            {/* Emotion */}
            <section className="hub-panel">
              <h2 className="hub-panel-title">Emotion</h2>
              <div className="hub-emotion-row">
                {EMOTIONS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-label={item.label}
                    onClick={() => {
                      setEmotionId(item.id);
                      setHasInteractedEmotion(true);
                    }}
                    className={`hub-emotion-btn ${emotionId === item.id ? "active" : ""}`}
                  >
                    {item.emoji}
                  </button>
                ))}
              </div>
            </section>

            {/* Character Mode */}
            <section className="hub-panel">
              <h2 className="hub-panel-title">Character Mode</h2>
              <div className="hub-mode-grid">
                <button
                  type="button"
                  onClick={() => setIsOnline(true)}
                  className={`hub-mode-btn ${isOnline ? "active-green" : ""}`}
                >
                  <Globe size={18} />
                  <span>Online</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsOnline(false)}
                  className={`hub-mode-btn ${!isOnline ? "active-slate" : ""}`}
                >
                  <WifiOff size={18} />
                  <span>Offline</span>
                </button>
              </div>
            </section>

            {/* Memory */}
            <section className="hub-panel">
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "6px" }}>
                <h2 className="hub-panel-title" style={{ margin: 0 }}>Memory</h2>
                <button
                  type="button"
                  onClick={() => onNavigate("memory")}
                  style={{ fontSize: "10px", fontWeight: 700, color: "#93c5fd" }}
                >
                  View
                </button>
              </div>
              <div className="hub-mode-grid">
                <button
                  type="button"
                  onClick={() => setMemoryOn(true)}
                  className={`hub-mode-btn row ${memoryOn ? "active-green" : ""}`}
                >
                  On
                </button>
                <button
                  type="button"
                  onClick={() => setMemoryOn(false)}
                  className={`hub-mode-btn row ${!memoryOn ? "active-slate" : ""}`}
                >
                  Off
                </button>
              </div>
            </section>

            {/* Colorful Quick Action Stack */}
            <div className="hub-actions-stack">
              <button type="button" onClick={() => onNavigate("chat")} className="hub-action-btn chat">
                <MessageCircle size={18} />
                <span>Chat</span>
              </button>
              <button type="button" onClick={() => setActiveModal("game")} className="hub-action-btn game">
                <Gamepad2 size={18} />
                <span>Play Game</span>
              </button>
              <button type="button" onClick={() => setActiveModal("learn")} className="hub-action-btn learn">
                <BookOpen size={18} />
                <span>Learn</span>
              </button>
              <button type="button" onClick={() => setActiveModal("songs")} className="hub-action-btn songs">
                <Music size={18} />
                <span>Songs</span>
              </button>
              <button type="button" onClick={() => setActiveModal("story")} className="hub-action-btn story">
                <Clapperboard size={18} />
                <span>Story</span>
              </button>
              <button type="button" onClick={() => onNavigate("settings")} className="hub-action-btn settings">
                <Settings size={18} />
                <span>Settings</span>
              </button>
            </div>
          </aside>
        </div>

        {/* BOTTOM DOCK */}
        <footer className="hub-bottom-dock">
          <button
            type="button"
            onClick={() => setBgVoice((prev) => !prev)}
            className={`hub-dock-btn ${bgVoice ? "toggled" : ""}`}
          >
            <Headphones size={20} color="#fbbf24" />
            <span>Background Voice</span>
          </button>

          <button
            type="button"
            onClick={() => setLanguage((prev) => (prev === "BN" ? "EN" : "BN"))}
            className="hub-dock-btn"
          >
            <Globe size={20} color="#38bdf8" />
            <span>{language} Language</span>
          </button>

          <button
            type="button"
            onClick={() => setDirectCommand((prev) => !prev)}
            className={`hub-dock-btn ${directCommand ? "toggled" : ""}`}
          >
            <Zap size={20} color="#facc15" />
            <span>Direct Command</span>
          </button>

          <button
            type="button"
            onClick={() => setFloatOut((prev) => !prev)}
            className={`hub-dock-btn ${floatOut ? "toggled" : ""}`}
          >
            <Maximize2 size={20} color="#38bdf8" />
            <span>{floatOut ? "Restore UI" : "Float Out"}</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("security")}
            className="hub-dock-btn"
          >
            <ShieldCheck size={20} color="#fbbf24" />
            <span>Permissions</span>
          </button>

          <button
            type="button"
            onClick={handleReset}
            className="hub-dock-btn"
          >
            <RefreshCw size={20} color="#38bdf8" />
            <span>Reset Position</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("voice")}
            className="hub-dock-btn call-btn"
          >
            <Phone size={21} />
            <span>Call</span>
          </button>
        </footer>
      </div>

      {/* Restore floating panels button when in Float Out mode */}
      {floatOut && (
        <button
          type="button"
          onClick={() => setFloatOut(false)}
          style={{
            position: "absolute",
            top: "14px",
            right: "14px",
            zIndex: 50,
            padding: "8px 14px",
            borderRadius: "999px",
            background: "rgba(16, 20, 62, 0.9)",
            border: "1.5px solid #38bdf8",
            color: "#fff",
            fontSize: "12px",
            fontWeight: 700,
          }}
        >
          Show Controls
        </button>
      )}

      {/* Lightweight UI Modal for Game / Learn / Songs / Story */}
      {activeModal && (
        <div className="modal-overlay" onClick={() => setActiveModal(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: "360px" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "6px" }}>
              <h3 style={{ margin: 0, fontSize: "18px", color: "#fff" }}>
                {MODAL_CONTENT[activeModal].title}
              </h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setActiveModal(null)}
                style={{ color: "#cbd5e1", padding: "4px" }}
              >
                <X size={18} />
              </button>
            </div>
            <p style={{ fontSize: "12px", marginBottom: "14px", color: "rgba(226,232,240,0.75)" }}>
              {MODAL_CONTENT[activeModal].subtitle}
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginBottom: "14px" }}>
              {MODAL_CONTENT[activeModal].items.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => {
                    const target = MODAL_CONTENT[activeModal].targetTab;
                    setActiveModal(null);
                    onNavigate(target);
                  }}
                  style={{
                    width: "100%",
                    padding: "11px 14px",
                    borderRadius: "12px",
                    textAlign: "left",
                    background: "rgba(139, 92, 246, 0.16)",
                    border: "1px solid rgba(139, 92, 246, 0.42)",
                    color: "#fff",
                    fontSize: "13px",
                    fontWeight: 600,
                  }}
                >
                  {item}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="btn btn-primary"
              style={{ width: "100%" }}
              onClick={() => {
                const target = MODAL_CONTENT[activeModal].targetTab;
                setActiveModal(null);
                onNavigate(target);
              }}
            >
              {MODAL_CONTENT[activeModal].targetLabel}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
