"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bell,
  BookOpen,
  Brain,
  ChevronDown,
  Clapperboard,
  CloudMoon,
  Crown,
  Database,
  Download,
  Gamepad2,
  Globe,
  GraduationCap,
  Hand,
  Image as ImageIcon,
  Info,
  LayoutGrid,
  MessageSquareText,
  Mic,
  MoreHorizontal,
  Music,
  Music4,
  Palette,
  PersonStanding,
  Phone,
  RefreshCw,
  Save,
  Settings,
  Share2,
  ShieldCheck,
  Smile,
  UserRound,
  WifiOff,
  X,
} from "lucide-react";
import {
  CHARACTERS,
  clearCharacterData,
  defaultCharacterSettings,
  getCharacter,
  getCharacterFaceStyle,
  loadCharSettings,
  loadLedger,
  loadMemories,
  loadMessages,
  saveCharSettings,
  saveLedger,
  saveMemories,
  saveMessages,
} from "@/lib/characters";
import type {
  ActiveModal,
  CharacterId,
  CharacterRuntimeSettings,
  ChatMessage,
  LedgerEntry,
  MemoryItem,
  SettingsTab,
} from "@/lib/types";
import { usePWAInstall } from "@/hooks/usePWAInstall";
import { useVoiceEngine } from "@/hooks/useVoiceEngine";
import Character3DStage, {
  type ModelInspectionStats,
  type ModelLoadState,
} from "@/components/Character3DStage";
import { CHARACTER_MODEL_URLS } from "@/lib/characterModels";
import CharacterStudioView from "@/components/CharacterStudioView";
import ExploreGridView from "@/components/ExploreGridView";
import VideoCallOverlay from "@/components/modals/VideoCallOverlay";
import {
  deleteCharacterModel,
  listStoredModelMeta,
  loadCharacterModel,
  saveCharacterModel,
  type StoredModelMeta,
  type StoredModelRecord,
} from "@/lib/modelStore";
import ChatVoiceModal from "@/components/modals/ChatVoiceModal";
import LedgerModal from "@/components/modals/LedgerModal";
import MemoryModal from "@/components/modals/MemoryModal";
import ProfileModal from "@/components/modals/ProfileModal";
import SettingsModal from "@/components/modals/SettingsModal";
import EntertainmentModal from "@/components/modals/EntertainmentModal";

const EMOTIONS = [
  { id: "smile", emoji: "😀", label: "Happy" },
  { id: "love", emoji: "😍", label: "Love" },
  { id: "grumpy", emoji: "😠", label: "Grumpy" },
  { id: "cry", emoji: "😭", label: "Sad" },
  { id: "kiss", emoji: "😘", label: "Kiss" },
  { id: "angry", emoji: "😡", label: "Angry" },
];

const ACTIONS = [
  { id: "dance", label: "Dance", icon: Music4 },
  { id: "sit", label: "Sit", icon: UserRound },
  { id: "wave", label: "Wave", icon: Hand },
  { id: "smile", label: "Smile", icon: Smile },
  { id: "pose", label: "Pose", icon: PersonStanding },
  { id: "sleep", label: "Sleep", icon: CloudMoon },
];

const BOTTOM_APPS = [
  { id: "game" as const, label: "Game", icon: Gamepad2, ring: "#60a5fa", iconColor: "#dbeafe" },
  { id: "learn" as const, label: "Learn", icon: GraduationCap, ring: "#38bdf8", iconColor: "#e0f2fe" },
  { id: "songs" as const, label: "Songs", icon: Music, ring: "#6366f1", iconColor: "#e0e7ff" },
  { id: "story" as const, label: "Story", icon: BookOpen, ring: "#f472b6", iconColor: "#fce7f3" },
  { id: "photo" as const, label: "Photo", icon: ImageIcon, ring: "#a855f7", iconColor: "#f3e8ff" },
  { id: "video" as const, label: "Video", icon: Clapperboard, ring: "#e879f9", iconColor: "#fae8ff" },
];

const WAVE_BARS = [34, 62, 42, 86, 56, 100, 68, 82, 48, 70, 36];

function initialSettingsMap(): Record<CharacterId, CharacterRuntimeSettings> {
  return {
    lily: defaultCharacterSettings("lily"),
    emma: defaultCharacterSettings("emma"),
    jan: defaultCharacterSettings("jan"),
    jin: defaultCharacterSettings("jin"),
    maya: defaultCharacterSettings("maya"),
  };
}

function initialMessagesMap(): Record<CharacterId, ChatMessage[]> {
  return { lily: [], emma: [], jan: [], jin: [], maya: [] };
}

function initialMemoriesMap(): Record<CharacterId, MemoryItem[]> {
  return { lily: [], emma: [], jan: [], jin: [], maya: [] };
}

export default function HomePage() {
  const [selectedId, setSelectedId] = useState<CharacterId>("maya");
  const [charSettings, setCharSettings] =
    useState<Record<CharacterId, CharacterRuntimeSettings>>(initialSettingsMap);
  const [messagesMap, setMessagesMap] =
    useState<Record<CharacterId, ChatMessage[]>>(initialMessagesMap);
  const [memoriesMap, setMemoriesMap] =
    useState<Record<CharacterId, MemoryItem[]>>(initialMemoriesMap);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);

  const [modelMetaMap, setModelMetaMap] = useState<Record<CharacterId, StoredModelMeta | null>>({
    lily: null,
    emma: null,
    jan: null,
    jin: null,
    maya: null,
  });
  const [activeModelRecord, setActiveModelRecord] = useState<StoredModelRecord | null>(null);
  const [modelStats, setModelStats] = useState<ModelInspectionStats | null>(null);
  const [modelLoadState, setModelLoadState] = useState<ModelLoadState>({
    status: "checking",
    progress: 0,
    url: CHARACTER_MODEL_URLS.maya,
    message: null,
  });
  const [forcedClip, setForcedClip] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"explore" | "studio">("explore");
  const [videoCallOpen, setVideoCallOpen] = useState(false);
  const [latestReplyMap, setLatestReplyMap] = useState<Partial<Record<CharacterId, string>>>({});
  const [studioZoom, setStudioZoom] = useState(1);
  const [studioRotate, setStudioRotate] = useState(false);
  const [studioResetKey, setStudioResetKey] = useState(0);

  const [showSettingsPopup, setShowSettingsPopup] = useState(true);
  const [showDropdown, setShowDropdown] = useState(false);
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>("providers");
  const [roseTheme, setRoseTheme] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const pwa = usePWAInstall();
  const voice = useVoiceEngine();

  const flashToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2400);
  }, []);

  const hydrateAll = useCallback(() => {
    setCharSettings({
      lily: loadCharSettings("lily"),
      emma: loadCharSettings("emma"),
      jan: loadCharSettings("jan"),
      jin: loadCharSettings("jin"),
      maya: loadCharSettings("maya"),
    });
    setMessagesMap({
      lily: loadMessages("lily"),
      emma: loadMessages("emma"),
      jan: loadMessages("jan"),
      jin: loadMessages("jin"),
      maya: loadMessages("maya"),
    });
    setMemoriesMap({
      lily: loadMemories("lily"),
      emma: loadMemories("emma"),
      jan: loadMemories("jan"),
      jin: loadMemories("jin"),
      maya: loadMemories("maya"),
    });
    setLedger(loadLedger());
  }, []);

  useEffect(() => {
    hydrateAll();
    void listStoredModelMeta().then(setModelMetaMap);
  }, [hydrateAll]);

  useEffect(() => {
    let active = true;
    setForcedClip(null);
    void loadCharacterModel(selectedId).then((rec) => {
      if (active) setActiveModelRecord(rec);
    });
    return () => {
      active = false;
    };
  }, [selectedId]);

  const handleSelectCharacter = useCallback(
    (nextId: CharacterId, openStudio = false) => {
      if (nextId !== selectedId) {
        voice.stopSpeaking();
        setForcedClip(null);
        setModelStats(null);
        setStudioZoom(1);
        setStudioRotate(false);
        setSelectedId(nextId);
      }
      if (openStudio) {
        setShowDropdown(false);
        setViewMode("studio");
      }
    },
    [selectedId, voice]
  );

  const handleUploadModel = useCallback(
    async (id: CharacterId, file: File) => {
      try {
        const buffer = await file.arrayBuffer();
        const meta = await saveCharacterModel(id, file.name, buffer);
        setModelMetaMap((prev) => ({ ...prev, [id]: meta }));
        if (id === selectedId) {
          setActiveModelRecord({ id, ...meta, buffer });
        }
        flashToast(`Loaded 3D model for ${getCharacter(id).name}`);
      } catch {
        flashToast("Failed to save 3D model locally");
      }
    },
    [selectedId, flashToast]
  );

  const handleRemoveModel = useCallback(
    async (id: CharacterId) => {
      await deleteCharacterModel(id);
      setModelMetaMap((prev) => ({ ...prev, [id]: null }));
      if (id === selectedId) {
        setActiveModelRecord(null);
        setModelStats(null);
      }
      flashToast(`Removed 3D model for ${getCharacter(id).name}`);
    },
    [selectedId, flashToast]
  );

  const activeChar = useMemo(() => getCharacter(selectedId), [selectedId]);
  const activeSettings = charSettings[selectedId];
  const activeMessages = messagesMap[selectedId];
  const activeMemories = memoriesMap[selectedId];
  const isOnline = activeSettings.mode === "online";

  const updateCharSettings = useCallback(
    (id: CharacterId, patch: Partial<CharacterRuntimeSettings>) => {
      setCharSettings((prev) => {
        const next = { ...prev[id], ...patch };
        saveCharSettings(id, next);
        return { ...prev, [id]: next };
      });
    },
    []
  );

  const updateMessages = useCallback((id: CharacterId, list: ChatMessage[]) => {
    saveMessages(id, list);
    setMessagesMap((prev) => ({ ...prev, [id]: list }));
  }, []);

  const addMemory = useCallback(
    (id: CharacterId, text: string, tag: MemoryItem["tag"] = "note") => {
      const item: MemoryItem = {
        id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        text,
        tag,
        createdAt: Date.now(),
      };
      setMemoriesMap((prev) => {
        const next = [item, ...prev[id]];
        saveMemories(id, next);
        return { ...prev, [id]: next };
      });
      flashToast(`Saved to ${getCharacter(id).name}'s private memory`);
    },
    [flashToast]
  );

  const deleteMemory = useCallback((id: CharacterId, memId: string) => {
    setMemoriesMap((prev) => {
      const next = prev[id].filter((m) => m.id !== memId);
      saveMemories(id, next);
      return { ...prev, [id]: next };
    });
  }, []);

  const clearMemories = useCallback((id: CharacterId) => {
    saveMemories(id, []);
    setMemoriesMap((prev) => ({ ...prev, [id]: [] }));
  }, []);

  const updateLedger = useCallback((next: LedgerEntry[]) => {
    saveLedger(next);
    setLedger(next);
  }, []);

  const openFullSettings = (tab: SettingsTab) => {
    setSettingsTab(tab);
    setActiveModal("settings");
  };

  const speakForChar = useCallback(
    (charId: CharacterId, text: string) => {
      const s = charSettings[charId];
      void voice.speak(text, {
        characterId: charId,
        lang: s.language,
        emotion: s.emotionId,
        pitch: s.voicePitch,
        rate: s.voiceRate,
        voiceName: s.voiceName,
        tryCloudTTS: s.mode === "online",
      });
    },
    [charSettings, voice]
  );

  const handleResetView = () => {
    updateCharSettings(selectedId, {
      emotionId: "love",
      poseId: "wave",
      mode: "online",
      memoryOn: true,
    });
    setRoseTheme(false);
    setShowDropdown(false);
    setShowSettingsPopup(true);
    flashToast("View reset");
  };

  const handleResetCharacter = (id: CharacterId) => {
    clearCharacterData(id);
    const def = defaultCharacterSettings(id);
    setCharSettings((prev) => ({ ...prev, [id]: def }));
    setMessagesMap((prev) => ({ ...prev, [id]: [] }));
    setMemoriesMap((prev) => ({ ...prev, [id]: [] }));
    flashToast(`${getCharacter(id).name} reset cleanly`);
  };

  const handleResetAll = () => {
    CHARACTERS.forEach((c) => clearCharacterData(c.id));
    saveLedger([]);
    hydrateAll();
    setActiveModal(null);
    flashToast("All character data cleared");
  };

  const handleShare = async () => {
    const shareUrl = typeof window !== "undefined" ? window.location.href : "";
    try {
      if (navigator.share) {
        await navigator.share({ title: "AI Girlfriend - Super AI Companion", url: shareUrl });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
        flashToast("App link copied");
      }
    } catch {
      // dismissed
    }
  };

  const settingTiles = [
    { id: "apps", label: "All Apps", icon: LayoutGrid, bg: "linear-gradient(145deg, #f43f97, #db2777)" },
    { id: "voice", label: "Voice", icon: Mic, bg: "linear-gradient(145deg, #22d3ee, #0284c7)" },
    { id: "lang", label: activeSettings.language === "BN" ? "BN/EN" : "EN/BN", icon: Globe, bg: "linear-gradient(145deg, #fbbf24, #d97706)" },
    { id: "theme", label: "Theme", icon: Palette, bg: "linear-gradient(145deg, #c084fc, #7e22ce)", toggled: roseTheme },
    { id: "net", label: "Internet", icon: Globe, bg: "linear-gradient(145deg, #38bdf8, #1d4ed8)", toggled: isOnline },
    { id: "download", label: "Install", icon: Download, bg: "linear-gradient(145deg, #4ade80, #15803d)" },
    { id: "perms", label: "Perms", icon: ShieldCheck, bg: "linear-gradient(145deg, #facc15, #ca8a04)" },
    { id: "about", label: "Profile", icon: Info, bg: "linear-gradient(145deg, #60a5fa, #2563eb)" },
    { id: "reset", label: "Reset", icon: RefreshCw, bg: "linear-gradient(145deg, #fde047, #eab308)" },
    { id: "backup", label: "Backup", icon: Save, bg: "linear-gradient(145deg, #38bdf8, #0369a1)" },
    { id: "share", label: "Share", icon: Share2, bg: "linear-gradient(145deg, #60a5fa, #1d4ed8)" },
    { id: "more", label: "APIs", icon: MoreHorizontal, bg: "linear-gradient(145deg, #818cf8, #4338ca)" },
  ];

  const handleSettingClick = (id: string) => {
    switch (id) {
      case "apps":
        openFullSettings("characters");
        break;
      case "voice":
        setActiveModal("voice");
        break;
      case "lang":
        updateCharSettings(selectedId, {
          language: activeSettings.language === "BN" ? "EN" : "BN",
        });
        break;
      case "theme":
        setRoseTheme((t) => !t);
        break;
      case "net":
        updateCharSettings(selectedId, { mode: isOnline ? "offline" : "online" });
        break;
      case "download":
        openFullSettings("install");
        break;
      case "perms":
        openFullSettings("permissions");
        break;
      case "about":
        setActiveModal("profile");
        break;
      case "reset":
        handleResetView();
        break;
      case "backup":
        openFullSettings("memory");
        break;
      case "share":
        void handleShare();
        break;
      case "more":
        openFullSettings("providers");
        break;
    }
  };

  const memoryCounts: Record<CharacterId, number> = {
    lily: memoriesMap.lily.length,
    emma: memoriesMap.emma.length,
    jan: memoriesMap.jan.length,
    jin: memoriesMap.jin.length,
    maya: memoriesMap.maya.length,
  };
  const messageCounts: Record<CharacterId, number> = {
    lily: messagesMap.lily.length,
    emma: messagesMap.emma.length,
    jan: messagesMap.jan.length,
    jin: messagesMap.jin.length,
    maya: messagesMap.maya.length,
  };

  const activeEmotionEmoji = EMOTIONS.find((e) => e.id === activeSettings.emotionId)?.emoji || "😍";

  return (
    <div
      className={`ui-root ${roseTheme ? "theme-rose" : ""} ${
        modelLoadState.status === "ready" ? "has-3d-model" : ""
      }`}
    >
      {/* Render 3D / Full-Bleed Portrait Stage behind Studio view */}
      {viewMode === "studio" && (
        <Character3DStage
          characterId={selectedId}
          accent={activeChar.accent}
          poseId={activeSettings.poseId}
          emotionId={activeSettings.emotionId}
          isSpeaking={voice.isSpeaking}
          audioLevelRef={voice.audioLevelRef}
          modelRecord={activeModelRecord}
          referenceFallbackPhoto={activeChar.photo}
          characterName={activeChar.name}
          forcedClip={forcedClip}
          studioZoom={studioZoom}
          studioRotate={studioRotate}
          studioResetKey={studioResetKey}
          showPedestal={true}
          onModelInspected={setModelStats}
          onLoadStateChange={setModelLoadState}
        />
      )}

      {/* VIEW 1: Home / Explore 2-Column 9:16 Portrait Grid (#0a0a0f) */}
      {viewMode === "explore" ? (
        <ExploreGridView
          selectedId={selectedId}
          allSettings={charSettings}
          onSelectCharacter={(id) => handleSelectCharacter(id, true)}
          onQuickChat={(id) => {
            handleSelectCharacter(id, true);
            setActiveModal("chat");
          }}
          onQuickCall={(id) => {
            handleSelectCharacter(id, true);
            setVideoCallOpen(true);
          }}
          onOpenSettings={() => openFullSettings("providers")}
          onOpenJoinFree={() => {
            handleSelectCharacter(selectedId, true);
            flashToast("Welcome! Free access ready.");
          }}
        />
      ) : (
        /* VIEW 2: Full-Screen Character Profile & Studio View */
        <CharacterStudioView
          character={activeChar}
          settings={activeSettings}
          isSpeaking={voice.isSpeaking}
          volume={voice.volume}
          latestReply={latestReplyMap[selectedId] ?? null}
          studioZoom={studioZoom}
          studioRotate={studioRotate}
          onSelectCharacter={(id) => handleSelectCharacter(id, true)}
          onVolumeChange={voice.setVolume}
          onUpdateSettings={(patch) => {
            if (patch.poseId) setForcedClip(null);
            updateCharSettings(selectedId, patch);
          }}
          onToggleRotate={() => setStudioRotate((r) => !r)}
          onToggleZoom={() => setStudioZoom((z) => (z > 1.08 ? 1 : 1.24))}
          onResetStage={() => {
            setStudioZoom(1);
            setStudioRotate(false);
            setStudioResetKey((k) => k + 1);
            updateCharSettings(selectedId, { poseId: "wave", emotionId: "smile" });
            flashToast("Stage reset");
          }}
          onSpeakText={(text) => speakForChar(selectedId, text)}
          onStopSpeak={voice.stopSpeaking}
          onOpenModal={(m) => setActiveModal(m)}
          onOpenVideoCall={() => setVideoCallOpen(true)}
          onOpenSettings={() => openFullSettings("providers")}
          onOpenProfile={() => setActiveModal("profile")}
          onGoHome={() => {
            voice.stopSpeaking();
            setStudioRotate(false);
            setStudioZoom(1);
            setViewMode("explore");
          }}
        />
      )}

      {/* Hidden legacy classic branch removed cleanly to keep single unified Explore <-> Studio architecture */}
      {false && (
      <div className="ui-shell">
        {/* TOP HEADER */}
        <header className="ui-topbar">
          <div className="ui-brand">
            <svg className="ui-heart-logo" viewBox="0 0 64 58" aria-hidden="true">
              <defs>
                <linearGradient id="uiHeartOuter" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#ff85d0" />
                  <stop offset="55%" stopColor="#ec4899" />
                  <stop offset="100%" stopColor="#a855f7" />
                </linearGradient>
              </defs>
              <path
                d="M32 54S6 37.8 6 19.5C6 10.5 13 4 21.5 4c5.1 0 9.6 2.5 10.5 6.2C32.9 6.5 37.4 4 42.5 4 51 4 58 10.5 58 19.5 58 37.8 32 54 32 54z"
                fill="rgba(30, 8, 56, 0.5)"
                stroke="url(#uiHeartOuter)"
                strokeWidth="4.5"
              />
              <path
                d="M32 45S14 33.8 14 21.2C14 15.2 18.8 11 24.4 11c3.4 0 6.4 1.7 7.6 4.4 1.2-2.7 4.2-4.4 7.6-4.4C45.2 11 50 15.2 50 21.2 50 33.8 32 45 32 45z"
                fill="none"
                stroke="#ff5ec4"
                strokeWidth="3.5"
              />
            </svg>
            <div className="ui-brand-meta">
              <div className="ui-brand-title-row">
                <h1 className="ui-brand-title">AI Girlfriend</h1>
                <Crown className="ui-brand-crown" size={19} fill="#facc15" />
              </div>
              <p className="ui-brand-sub">Super AI Companion ❤️</p>
            </div>
          </div>

          <div className="ui-top-right">
            {pwa.isInstallable && !pwa.isInstalled && (
              <button
                type="button"
                className="ui-install-pill"
                onClick={() => void pwa.install()}
                title="Install App"
              >
                <Download size={12} />
                <span>Install</span>
              </button>
            )}

            <button
              type="button"
              className="ui-profile-pill"
              onClick={() => setShowDropdown((prev) => !prev)}
            >
              <div
                role="img"
                aria-label={activeChar.name}
                className="ui-pill-avatar"
                style={getCharacterFaceStyle(activeChar.id)}
              />
              <div className="ui-pill-info">
                <span className="ui-pill-name">{activeChar.name}</span>
                <span className={`ui-pill-status-row ${isOnline ? "is-online" : "is-offline"}`}>
                  <span className="ui-dot" />
                  <span>{isOnline ? "Online" : "Offline"}</span>
                  <ChevronDown size={11} />
                </span>
              </div>
            </button>

            <button
              type="button"
              aria-label="Notifications"
              className="ui-top-circle-btn"
              onClick={() => openFullSettings("permissions")}
            >
              <Bell size={16} />
              <span className="ui-badge-num">3</span>
            </button>

            <button
              type="button"
              aria-label="Open Settings"
              className={`ui-top-circle-btn ${activeModal === "settings" ? "active" : ""}`}
              onClick={() => {
                setShowDropdown(false);
                openFullSettings("providers");
              }}
            >
              <Settings size={16} />
            </button>

            {showDropdown && (
              <div className="ui-dropdown">
                {CHARACTERS.map((char) => (
                  <button
                    key={char.id}
                    type="button"
                    className={`ui-dropdown-item ${char.id === selectedId ? "active" : ""}`}
                    onClick={() => {
                      handleSelectCharacter(char.id, true);
                      setShowDropdown(false);
                    }}
                  >
                    <div
                      role="img"
                      aria-label={char.name}
                      className="ui-dropdown-avatar"
                      style={getCharacterFaceStyle(char.id)}
                    />
                    <span style={{ flex: 1 }}>{char.name}</span>
                    <span style={{ fontSize: "9px", color: "#cbd5e1" }}>{char.role}</span>
                  </button>
                ))}
                <button
                  type="button"
                  className="ui-dropdown-item"
                  onClick={() => {
                    setShowDropdown(false);
                    setActiveModal("profile");
                  }}
                >
                  <Info size={14} />
                  <span style={{ flex: 1 }}>Open {activeChar.name} Profile</span>
                </button>
              </div>
            )}
          </div>
        </header>

        {/* MIDDLE STAGE */}
        <div className="ui-middle">
          {/* Static crisp speech bubble (NO bounce animation) — tap to hear voice or open chat */}
          <button
            type="button"
            className="ui-speech-bubble"
            onClick={() =>
              speakForChar(
                selectedId,
                activeSettings.language === "BN" ? activeChar.bnGreeting : activeChar.enGreeting
              )
            }
            title="Tap to speak"
          >
            <p className="ui-speech-text" style={{ whiteSpace: "pre-line" }}>
              {activeSettings.language === "BN" ? activeChar.bnGreeting : activeChar.enGreeting}{" "}
              <span aria-hidden="true">{activeEmotionEmoji}</span>
            </p>
            <div className="ui-speech-wave" aria-hidden="true">
              {WAVE_BARS.map((h, i) => (
                <span
                  key={i}
                  className={`ui-speech-bar ${voice.isSpeaking ? "is-live" : ""}`}
                  style={{ height: `${h}%`, animationDelay: `${i * 0.09}s` }}
                />
              ))}
            </div>
          </button>

          {/* LEFT COLUMN: 4 separate character cards + 4 stacked pill buttons */}
          <aside className="ui-left-col">
            <div className="ui-char-list">
              {CHARACTERS.map((char) => (
                <button
                  key={char.id}
                  type="button"
                  onClick={() => handleSelectCharacter(char.id, true)}
                  title={`Open ${char.name} Studio`}
                  className={`ui-char-card ${char.id === selectedId ? "active" : ""}`}
                  style={
                    {
                      "--card-accent": char.accent,
                      "--card-bar": char.barBg,
                    } as React.CSSProperties
                  }
                >
                  <div className="ui-char-img-wrap">
                    <div
                      role="img"
                      aria-label={char.name}
                      className="ui-char-img"
                      style={getCharacterFaceStyle(char.id)}
                    />
                    <span className="ui-char-dot" />
                  </div>
                  <div className="ui-char-footer">
                    <span className="ui-char-name">{char.name}</span>
                    <span className="ui-char-role">{char.role}</span>
                  </div>
                </button>
              ))}
            </div>

            <div className="ui-left-pills">
              <button
                type="button"
                onClick={() => setActiveModal("chat")}
                className={`ui-pill-action chat ${activeModal === "chat" ? "selected" : ""}`}
              >
                <MessageSquareText size={13} />
                <span>Chat</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveModal("voice")}
                className={`ui-pill-action voice ${activeModal === "voice" ? "selected" : ""}`}
              >
                <Mic size={13} />
                <span>Voice</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveModal("call")}
                className={`ui-pill-action call ${activeModal === "call" ? "selected" : ""}`}
              >
                <Phone size={13} />
                <span>Call</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveModal("memory")}
                className={`ui-pill-action memory ${activeModal === "memory" ? "selected" : ""}`}
              >
                <Brain size={13} />
                <span>Memory</span>
              </button>
            </div>
          </aside>

          {/* RIGHT COLUMN: Compact small icons matching left-side icon weight */}
          <aside className="ui-right-col">
            <div className="ui-right-cards">
              {/* Emotion 3x2 */}
              <section className="ui-card">
                <h2 className="ui-card-title">Emotion</h2>
                <div className="ui-emoji-grid">
                  {EMOTIONS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      aria-label={item.label}
                      onClick={() => updateCharSettings(selectedId, { emotionId: item.id })}
                      className={`ui-emoji-btn ${activeSettings.emotionId === item.id ? "active" : ""}`}
                    >
                      {item.emoji}
                    </button>
                  ))}
                </div>
              </section>

              {/* Mode */}
              <section className="ui-card">
                <h2 className="ui-card-title">Mode</h2>
                <div className="ui-toggle-grid">
                  <button
                    type="button"
                    onClick={() => updateCharSettings(selectedId, { mode: "online" })}
                    className={`ui-toggle-btn ${isOnline ? "on" : ""}`}
                  >
                    <Globe size={11} />
                    <span>Online</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => updateCharSettings(selectedId, { mode: "offline" })}
                    className={`ui-toggle-btn ${!isOnline ? "off" : ""}`}
                  >
                    <WifiOff size={11} />
                    <span>Offline</span>
                  </button>
                </div>
              </section>

              {/* Memory */}
              <section className="ui-card">
                <h2 className="ui-card-title">Memory</h2>
                <div className="ui-toggle-grid">
                  <button
                    type="button"
                    onClick={() => updateCharSettings(selectedId, { memoryOn: true })}
                    className={`ui-toggle-btn ${activeSettings.memoryOn ? "on" : ""}`}
                  >
                    <Brain size={11} />
                    <span>On</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => updateCharSettings(selectedId, { memoryOn: false })}
                    className={`ui-toggle-btn ${!activeSettings.memoryOn ? "off" : ""}`}
                  >
                    <Database size={11} />
                    <span>Off</span>
                  </button>
                </div>
              </section>

              {/* Character Action 3x2 */}
              <section className="ui-card">
                <h2 className="ui-card-title">Action</h2>
                <div className="ui-action-grid">
                  {ACTIONS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => updateCharSettings(selectedId, { poseId: item.id })}
                        className={`ui-pose-btn ${activeSettings.poseId === item.id ? "active" : ""}`}
                      >
                        <Icon size={11} />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </section>
            </div>

            {/* Compact Floating Settings 4x3 Popup Panel */}
            {showSettingsPopup && (
              <section className="ui-settings-panel" aria-label="Quick Settings">
                <div className="ui-settings-head">
                  <h2 className="ui-settings-title">Settings</h2>
                  <button
                    type="button"
                    aria-label="Close Settings"
                    onClick={() => setShowSettingsPopup(false)}
                    className="ui-settings-close"
                  >
                    <X size={11} />
                  </button>
                </div>
                <div className="ui-settings-grid">
                  {settingTiles.map((tile) => {
                    const Icon = tile.icon;
                    return (
                      <button
                        key={tile.id}
                        type="button"
                        onClick={() => handleSettingClick(tile.id)}
                        className={`ui-setting-tile ${tile.toggled ? "toggled" : ""}`}
                      >
                        <span className="ui-setting-icon" style={{ background: tile.bg }}>
                          <Icon size={12} />
                        </span>
                        <span>{tile.label}</span>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}
          </aside>
        </div>

        {/* BOTTOM BAR: 6 Circular Neon Icons + Right FAB */}
        <footer className="ui-bottombar">
          <div className="ui-bottom-circles">
            {BOTTOM_APPS.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveModal(item.id)}
                  className={`ui-circle-btn ${activeModal === item.id ? "active" : ""}`}
                  style={{ "--c-ring": item.ring } as React.CSSProperties}
                >
                  <Icon size={16} color={item.iconColor} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            aria-label="Toggle Quick Settings Popup"
            onClick={() => setShowSettingsPopup((prev) => !prev)}
            className={`ui-fab-btn ${showSettingsPopup ? "active" : ""}`}
          >
            <LayoutGrid size={20} />
            <span className="ui-fab-dot" />
          </button>
        </footer>
      </div>
      )}

      {/* Offline network banner */}
      {!pwa.isOnlineNet && (
        <div className="ui-offline-banner">
          <span className="ui-offline-dot" /> Offline — Local mode active
        </div>
      )}

      {/* Subtle Toast */}
      {toast && <div className="ui-toast">{toast}</div>}

      {/* MODALS — Everything stays on one single page */}
      {(activeModal === "chat" || activeModal === "voice" || activeModal === "call") && (
        <ChatVoiceModal
          mode={activeModal}
          character={activeChar}
          settings={activeSettings}
          messages={activeMessages}
          memories={activeMemories}
          isSpeaking={voice.isSpeaking}
          isListening={voice.isListening}
          transcript={voice.transcript}
          voiceError={voice.voiceError}
          muted={voice.muted}
          activeEngine={voice.activeEngine}
          interactionMode={voice.interactionMode}
          handsFreeActive={voice.handsFreeActive}
          micLevel={voice.micLevel}
          vadDetected={voice.vadDetected}
          onChangeInteractionMode={voice.setInteractionMode}
          onToggleMute={() => voice.setMuted((m) => !m)}
          onStartListen={(cb, continuous) =>
            voice.startListening(activeSettings.language, cb, { continuous })
          }
          onStopListen={voice.stopListening}
          onSpeak={(text) => speakForChar(selectedId, text)}
          onEnqueueSpeak={voice.enqueueSpeech}
          onGeminiLiveTurn={voice.speakWithGeminiLive}
          onStopSpeak={voice.stopSpeaking}
          onMessagesChange={(next) => {
            updateMessages(selectedId, next);
            const last = next[next.length - 1];
            if (last && last.role === "assistant" && last.content.trim()) {
              setLatestReplyMap((prev) => ({ ...prev, [selectedId]: last.content.trim() }));
            }
          }}
          onAddMemory={(text, tag) => addMemory(selectedId, text, tag)}
          onToggleOnline={(online) =>
            updateCharSettings(selectedId, { mode: online ? "online" : "offline" })
          }
          onOpenLedger={() => setActiveModal("ledger")}
          onClose={() => {
            voice.stopListening();
            setActiveModal(null);
          }}
        />
      )}

      {videoCallOpen && (
        <VideoCallOverlay
          character={activeChar}
          settings={activeSettings}
          messages={activeMessages}
          memories={activeMemories}
          isSpeaking={voice.isSpeaking}
          isListening={voice.isListening}
          transcript={voice.transcript}
          micLevel={voice.micLevel}
          muted={voice.muted}
          voiceError={voice.voiceError}
          audioLevelRef={voice.audioLevelRef}
          onToggleMute={() => voice.setMuted((m) => !m)}
          onToggleLang={() =>
            updateCharSettings(selectedId, {
              language: activeSettings.language === "BN" ? "EN" : "BN",
            })
          }
          onStartListen={(cb, continuous) =>
            voice.startListening(activeSettings.language, cb, { continuous })
          }
          onStopListen={voice.stopListening}
          onSpeak={(text) => speakForChar(selectedId, text)}
          onStopSpeak={voice.stopSpeaking}
          onMessagesChange={(next) => updateMessages(selectedId, next)}
          onLatestReply={(text) =>
            setLatestReplyMap((prev) => ({ ...prev, [selectedId]: text }))
          }
          onClose={() => {
            voice.stopListening();
            voice.stopSpeaking();
            setVideoCallOpen(false);
          }}
        />
      )}

      {activeModal === "ledger" && (
        <LedgerModal
          entries={ledger}
          onChange={updateLedger}
          onClose={() => setActiveModal("chat")}
        />
      )}

      {activeModal === "memory" && (
        <MemoryModal
          character={activeChar}
          memoryOn={activeSettings.memoryOn}
          memories={activeMemories}
          onToggleMemory={(on) => updateCharSettings(selectedId, { memoryOn: on })}
          onAdd={(text, tag) => addMemory(selectedId, text, tag)}
          onDelete={(id) => deleteMemory(selectedId, id)}
          onClearAll={() => clearMemories(selectedId)}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === "profile" && (
        <ProfileModal
          character={activeChar}
          settings={activeSettings}
          memoryCount={activeMemories.length}
          messageCount={activeMessages.length}
          voices={voice.voices}
          modelMeta={modelMetaMap[selectedId]}
          modelStats={modelStats}
          modelLoadState={modelLoadState}
          forcedClip={forcedClip}
          onPreviewClip={setForcedClip}
          onUploadModel={(file) => void handleUploadModel(selectedId, file)}
          onRemoveModel={() => void handleRemoveModel(selectedId)}
          onUpdateSettings={(patch) => {
            if (patch.poseId) setForcedClip(null);
            updateCharSettings(selectedId, patch);
          }}
          onTestVoice={() =>
            speakForChar(
              selectedId,
              activeSettings.language === "BN" ? activeChar.bnGreeting : activeChar.enGreeting
            )
          }
          onOpenChat={() => setActiveModal("chat")}
          onOpenLedger={() => setActiveModal("ledger")}
          onResetCharacter={() => handleResetCharacter(selectedId)}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === "settings" && (
        <SettingsModal
          initialTab={settingsTab}
          activeCharId={selectedId}
          allSettings={charSettings}
          memoryCounts={memoryCounts}
          messageCounts={messageCounts}
          voices={voice.voices}
          isInstallable={pwa.isInstallable}
          isInstalled={pwa.isInstalled}
          isIOS={pwa.isIOS}
          isOnlineNet={pwa.isOnlineNet}
          onInstallApp={pwa.install}
          onUpdateCharSettings={updateCharSettings}
          onTestVoice={(charId) => {
            const c = getCharacter(charId);
            speakForChar(
              charId,
              charSettings[charId].language === "BN" ? c.bnGreeting : c.enGreeting
            );
          }}
          onDataImported={hydrateAll}
          onResetAll={handleResetAll}
          onClose={() => setActiveModal(null)}
        />
      )}

      {(activeModal === "game" ||
        activeModal === "learn" ||
        activeModal === "songs" ||
        activeModal === "story" ||
        activeModal === "photo" ||
        activeModal === "video") && (
        <EntertainmentModal
          kind={activeModal}
          character={activeChar}
          language={activeSettings.language}
          onSpeak={(text) => speakForChar(selectedId, text)}
          onStopSpeak={voice.stopSpeaking}
          onClose={() => setActiveModal(null)}
        />
      )}
    </div>
  );
}
