"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Database,
  Download,
  Globe,
  Mic,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Upload,
  Users,
  Volume2,
  X,
} from "lucide-react";
import {
  CHARACTERS,
  exportFullBackup,
  getCharacterFaceStyle,
  importFullBackup,
} from "@/lib/characters";
import { getLanguageLabel, getVoiceProfile } from "@/lib/voices";
import type {
  AppLanguage,
  CharacterId,
  CharacterRuntimeSettings,
  SettingsTab,
} from "@/lib/types";

interface SettingsModalProps {
  initialTab: SettingsTab;
  activeCharId: CharacterId;
  allSettings: Record<CharacterId, CharacterRuntimeSettings>;
  memoryCounts: Record<CharacterId, number>;
  messageCounts: Record<CharacterId, number>;
  voices: SpeechSynthesisVoice[];
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  isOnlineNet: boolean;
  onInstallApp: () => Promise<boolean>;
  onUpdateCharSettings: (id: CharacterId, patch: Partial<CharacterRuntimeSettings>) => void;
  onTestVoice: (charId: CharacterId) => void;
  onDataImported: () => void;
  onResetAll: () => void;
  onClose: () => void;
}

const VOICE_STYLE_PRESETS = [
  { id: "soft", label: "Soft", pitch: 1.05, rate: 0.93 },
  { id: "sweet", label: "Sweet", pitch: 1.12, rate: 0.94 },
  { id: "cheerful", label: "Cheerful", pitch: 1.1, rate: 1.0 },
  { id: "calm", label: "Calm", pitch: 1.0, rate: 0.9 },
  { id: "warm", label: "Warm", pitch: 1.02, rate: 0.92 },
];

export default function SettingsModal({
  initialTab,
  activeCharId,
  allSettings,
  memoryCounts,
  messageCounts,
  voices,
  isInstallable,
  isInstalled,
  isIOS,
  isOnlineNet,
  onInstallApp,
  onUpdateCharSettings,
  onTestVoice,
  onDataImported,
  onResetAll,
  onClose,
}: SettingsModalProps) {
  const safeInitial: SettingsTab = initialTab === "providers" ? "voice" : initialTab;
  const [tab, setTab] = useState<SettingsTab>(safeInitial);
  const [voiceTargetId, setVoiceTargetId] = useState<CharacterId>(activeCharId);
  const [permState, setPermState] = useState<Record<string, string>>({});
  const [backupNotice, setBackupNotice] = useState<string | null>(null);

  const requestMic = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      setPermState((p) => ({ ...p, mic: "Granted" }));
    } catch {
      setPermState((p) => ({ ...p, mic: "Denied / Blocked" }));
    }
  };

  const requestCam = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      stream.getTracks().forEach((t) => t.stop());
      setPermState((p) => ({ ...p, cam: "Granted" }));
    } catch {
      setPermState((p) => ({ ...p, cam: "Denied / Blocked" }));
    }
  };

  const requestNotify = async () => {
    if (typeof Notification === "undefined") {
      setPermState((p) => ({ ...p, notify: "Unsupported" }));
      return;
    }
    const res = await Notification.requestPermission();
    setPermState((p) => ({ ...p, notify: res }));
  };

  const handleExport = () => {
    const data = exportFullBackup();
    const blob = new Blob([data], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ai-girlfriend-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupNotice("Backup exported as JSON.");
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = importFullBackup(text);
    if (res.ok) {
      onDataImported();
      setBackupNotice("Backup restored successfully.");
    } else {
      setBackupNotice(res.error || "Restore failed.");
    }
  };

  const tabs: { id: SettingsTab; label: string; icon: typeof Mic }[] = [
    { id: "voice", label: "Voice Settings", icon: Mic },
    { id: "characters", label: "Characters (5)", icon: Users },
    { id: "memory", label: "Backup", icon: Database },
    { id: "install", label: "Install App", icon: Smartphone },
    { id: "permissions", label: "Permissions", icon: ShieldCheck },
  ];

  const targetSettings = allSettings[voiceTargetId];
  const targetChar = CHARACTERS.find((c) => c.id === voiceTargetId) ?? CHARACTERS[0];

  return (
    <div className="ui-modal-backdrop" role="dialog" aria-modal="true" aria-label="Settings">
      <div className="ui-modal-sheet ui-modal-tall">
        <div className="ui-modal-head">
          <div>
            <h3 className="ui-modal-title">Settings</h3>
            <p className="ui-modal-sub">
              {isOnlineNet ? "Online" : "Offline"} • Voice, Characters, Backup &amp; App Preferences
            </p>
          </div>
          <button type="button" className="ui-icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="ui-tabs-row">
          {tabs.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className={`ui-tab-btn ${tab === item.id ? "active" : ""}`}
                onClick={() => setTab(item.id)}
              >
                <Icon size={13} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="ui-modal-scroll">
          {tab === "voice" && (
            <div className="ui-settings-section">
              <div className="ui-info-banner">
                প্রতিটি ক্যারেক্টারের জন্য আলাদা সফট ও ন্যাচারাল ফিমেল ভয়েস অটোমেটিক সেট করা আছে।
                নিচ থেকে স্পিড, পিচ, ভাষা ও ভয়েস স্টাইল পছন্দমতো ঠিক করে নিতে পারবেন।
              </div>

              <h4 className="ui-subhead">Choose Companion Voice</h4>
              <div className="ui-voice-profiles-grid">
                {CHARACTERS.map((c) => {
                  const vp = getVoiceProfile(c.id);
                  const selected = c.id === voiceTargetId;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      className={`ui-voice-profile-item ${selected ? "is-selected" : ""}`}
                      style={{
                        textAlign: "left",
                        cursor: "pointer",
                        borderColor: selected ? c.accent : undefined,
                        boxShadow: selected ? `0 0 14px ${c.accent}55` : undefined,
                      }}
                      onClick={() => setVoiceTargetId(c.id)}
                    >
                      <strong style={{ color: c.accent }}>{c.name}</strong>
                      <span>{vp.bnLabel}</span>
                      <small>{getLanguageLabel(allSettings[c.id].language)}</small>
                    </button>
                  );
                })}
              </div>

              <h4 className="ui-subhead">{targetChar.name} • Voice Style</h4>
              <div className="ui-profile-actions">
                {VOICE_STYLE_PRESETS.map((preset) => {
                  const isCurrent =
                    Math.abs(targetSettings.voicePitch - preset.pitch) < 0.025 &&
                    Math.abs(targetSettings.voiceRate - preset.rate) < 0.025;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      className={`ui-chip-btn ${isCurrent ? "is-active" : ""}`}
                      style={
                        isCurrent
                          ? {
                              borderColor: "#f472b6",
                              background: "rgba(236, 72, 153, 0.28)",
                              color: "#fff",
                            }
                          : undefined
                      }
                      onClick={() =>
                        onUpdateCharSettings(voiceTargetId, {
                          voicePitch: preset.pitch,
                          voiceRate: preset.rate,
                        })
                      }
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <div className="ui-form-grid">
                <label className="ui-form-label">
                  <span>Voice Speed ({targetSettings.voiceRate.toFixed(2)}x)</span>
                  <input
                    type="range"
                    min="0.8"
                    max="1.15"
                    step="0.01"
                    value={targetSettings.voiceRate}
                    onChange={(e) =>
                      onUpdateCharSettings(voiceTargetId, { voiceRate: Number(e.target.value) })
                    }
                  />
                </label>

                <label className="ui-form-label">
                  <span>Voice Pitch ({targetSettings.voicePitch.toFixed(2)})</span>
                  <input
                    type="range"
                    min="0.85"
                    max="1.3"
                    step="0.02"
                    value={targetSettings.voicePitch}
                    onChange={(e) =>
                      onUpdateCharSettings(voiceTargetId, { voicePitch: Number(e.target.value) })
                    }
                  />
                </label>

                <label className="ui-form-label">
                  <span>Preferred Language</span>
                  <select
                    className="ui-field"
                    value={targetSettings.language}
                    onChange={(e) =>
                      onUpdateCharSettings(voiceTargetId, {
                        language: e.target.value as AppLanguage,
                      })
                    }
                  >
                    <option value="BN">বাংলা (Bengali)</option>
                    <option value="EN">English</option>
                    <option value="AR">العربية (Arabic)</option>
                  </select>
                </label>

                <label className="ui-form-label">
                  <span>Connection Mode</span>
                  <button
                    type="button"
                    className="ui-chip-btn"
                    style={{ height: 38, justifyContent: "center" }}
                    onClick={() =>
                      onUpdateCharSettings(voiceTargetId, {
                        mode: targetSettings.mode === "online" ? "offline" : "online",
                      })
                    }
                  >
                    <Globe size={13} />{" "}
                    {targetSettings.mode === "online" ? "Online (Smart HD)" : "Offline (Device)"}
                  </button>
                </label>

                <label className="ui-form-label ui-span-2">
                  <span>Device Female Voice ({voices.length} available)</span>
                  <select
                    className="ui-field"
                    value={targetSettings.voiceName}
                    onChange={(e) =>
                      onUpdateCharSettings(voiceTargetId, { voiceName: e.target.value })
                    }
                  >
                    <option value="">Auto-select best female voice</option>
                    {voices.map((v, idx) => (
                      <option key={`${v.voiceURI || v.name}__${v.lang}__${idx}`} value={v.name}>
                        {v.name} ({v.lang})
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <button
                type="button"
                className="ui-primary-btn"
                onClick={() => onTestVoice(voiceTargetId)}
              >
                <Volume2 size={14} /> Test {targetChar.name}&apos;s Voice
              </button>
            </div>
          )}

          {tab === "characters" && (
            <div className="ui-settings-section">
              <div className="ui-provider-list">
                {CHARACTERS.map((c) => {
                  const cs = allSettings[c.id];
                  return (
                    <div key={c.id} className="ui-provider-card">
                      <div className="ui-modal-head-left">
                        <div
                          role="img"
                          aria-label={c.name}
                          className="ui-modal-avatar"
                          style={{ ...getCharacterFaceStyle(c.id), borderColor: c.accent }}
                        />
                        <div>
                          <strong>
                            {c.name} ({c.bnName}) — {c.role}
                          </strong>
                          <p className="ui-muted-note">
                            {messageCounts[c.id]} messages • {memoryCounts[c.id]} memories •{" "}
                            {getLanguageLabel(cs.language)} •{" "}
                            {cs.mode === "online" ? "Online" : "Offline"}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="ui-chip-btn"
                        onClick={() =>
                          onUpdateCharSettings(c.id, {
                            mode: cs.mode === "online" ? "offline" : "online",
                          })
                        }
                      >
                        {cs.mode === "online" ? "Online" : "Offline"}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === "memory" && (
            <div className="ui-settings-section">
              <p className="ui-muted-note">
                Each companion keeps her own private chat &amp; memory on this device. Export or
                restore a backup anytime.
              </p>
              <div className="ui-profile-actions">
                <button type="button" className="ui-primary-btn" onClick={handleExport}>
                  <Download size={14} /> Export JSON Backup
                </button>
                <label className="ui-chip-btn" style={{ cursor: "pointer" }}>
                  <Upload size={14} /> Restore Backup
                  <input
                    type="file"
                    accept="application/json"
                    hidden
                    onChange={(e) => void handleImport(e)}
                  />
                </label>
                <button type="button" className="ui-quick-chip is-danger" onClick={onResetAll}>
                  <RefreshCw size={12} /> Factory Reset All
                </button>
              </div>
              {backupNotice && <div className="ui-info-banner">{backupNotice}</div>}
            </div>
          )}

          {tab === "install" && (
            <div className="ui-settings-section">
              <div className="ui-info-banner">
                <strong>Install on Your Phone:</strong> Add this app directly to your home screen
                for a full-screen, smooth experience with offline support.
              </div>

              {isInstalled ? (
                <p className="ui-test-msg is-ok">
                  <CheckCircle2 size={14} /> Already running as an installed app.
                </p>
              ) : isInstallable ? (
                <button type="button" className="ui-primary-btn" onClick={() => void onInstallApp()}>
                  <Download size={15} /> Install App on This Device
                </button>
              ) : isIOS ? (
                <p className="ui-muted-note">
                  On iPhone/iPad Safari: tap <strong>Share</strong> →{" "}
                  <strong>Add to Home Screen</strong>.
                </p>
              ) : (
                <p className="ui-muted-note">
                  In Chrome on Android: tap the top-right <strong>⋮ menu</strong> →{" "}
                  <strong>Install app</strong> / <strong>Add to Home screen</strong>.
                </p>
              )}
            </div>
          )}

          {tab === "permissions" && (
            <div className="ui-settings-section">
              <div className="ui-provider-list">
                <div className="ui-provider-card">
                  <div>
                    <strong>Microphone</strong>
                    <p className="ui-muted-note">
                      Required for Bengali/English/Arabic Voice Chat &amp; Call. Status:{" "}
                      {permState.mic || "Tap to check"}
                    </p>
                  </div>
                  <button type="button" className="ui-chip-btn" onClick={() => void requestMic()}>
                    Request
                  </button>
                </div>
                <div className="ui-provider-card">
                  <div>
                    <strong>Camera</strong>
                    <p className="ui-muted-note">
                      Optional media capture access. Status: {permState.cam || "Tap to check"}
                    </p>
                  </div>
                  <button type="button" className="ui-chip-btn" onClick={() => void requestCam()}>
                    Request
                  </button>
                </div>
                <div className="ui-provider-card">
                  <div>
                    <strong>Notifications</strong>
                    <p className="ui-muted-note">
                      Reminders &amp; updates. Status:{" "}
                      {permState.notify ||
                        (typeof Notification !== "undefined"
                          ? Notification.permission
                          : "Unsupported")}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="ui-chip-btn"
                    onClick={() => void requestNotify()}
                  >
                    Request
                  </button>
                </div>
              </div>
              <p className="ui-muted-note">
                AI Girlfriend • Super AI Companion — 5 Independent Companions (Lily, Emma, Jan, Jin,
                Maya).
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
