"use client";

import { useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Database,
  Download,
  Loader2,
  Mic,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Upload,
  Users,
  Volume2,
  X,
  XCircle,
} from "lucide-react";
import {
  CHARACTERS,
  exportFullBackup,
  getCharacterFaceStyle,
  importFullBackup,
} from "@/lib/characters";
import { getVoiceProfile } from "@/lib/voices";
import { CHAT_PROVIDERS, PROVIDERS, getProviderMeta } from "@/lib/providers";
import type {
  CharacterId,
  CharacterRuntimeSettings,
  ProviderStatusInfo,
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
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [statuses, setStatuses] = useState<Record<string, ProviderStatusInfo>>({});
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, { ok: boolean; msg: string }>>({});
  const [permState, setPermState] = useState<Record<string, string>>({});
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const [copiedEnv, setCopiedEnv] = useState<string | null>(null);

  const copyEnvName = async (envName: string) => {
    try {
      await navigator.clipboard.writeText(envName);
      setCopiedEnv(envName);
      setTimeout(() => setCopiedEnv((cur) => (cur === envName ? null : cur)), 1600);
    } catch {
      // clipboard blocked
    }
  };

  const loadStatuses = async () => {
    setLoadingStatus(true);
    try {
      const res = await fetch("/api/providers/status");
      if (res.ok) {
        const data = (await res.json()) as { providers: ProviderStatusInfo[] };
        const map: Record<string, ProviderStatusInfo> = {};
        for (const p of data.providers) map[p.id] = p;
        setStatuses(map);
      }
    } catch {
      // ignore offline fetch failure
    } finally {
      setLoadingStatus(false);
    }
  };

  useEffect(() => {
    if (tab === "providers") {
      void loadStatuses();
    }
  }, [tab]);

  const testProvider = async (id: string) => {
    setTestingId(id);
    try {
      const res = await fetch("/api/providers/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ providerId: id }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; latencyMs?: number };
      setTestResults((prev) => ({
        ...prev,
        [id]: {
          ok: Boolean(data.ok),
          msg: data.latencyMs ? `${data.message} (${data.latencyMs}ms)` : data.message || "Done",
        },
      }));
    } catch {
      setTestResults((prev) => ({ ...prev, [id]: { ok: false, msg: "Network error" } }));
    } finally {
      setTestingId(null);
    }
  };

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

  const configuredCount = PROVIDERS.filter((p) => statuses[p.id]?.configured).length;

  const tabs: { id: SettingsTab; label: string; icon: typeof Cpu }[] = [
    { id: "providers", label: `API Manager (${PROVIDERS.length})`, icon: Cpu },
    { id: "voice", label: "Voice Engine", icon: Mic },
    { id: "characters", label: "Characters (5)", icon: Users },
    { id: "memory", label: "Backup", icon: Database },
    { id: "install", label: "Install App", icon: Smartphone },
    { id: "permissions", label: "Permissions", icon: ShieldCheck },
  ];

  const activeSettings = allSettings[activeCharId];

  return (
    <div className="ui-modal-backdrop" role="dialog" aria-modal="true" aria-label="Settings">
      <div className="ui-modal-sheet ui-modal-tall">
        <div className="ui-modal-head">
          <div>
            <h3 className="ui-modal-title">Settings • Complete Control Center</h3>
            <p className="ui-modal-sub">
              Network: {isOnlineNet ? "Online" : "Offline"} • Secure server-managed provider routing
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
          {tab === "providers" && (
            <div className="ui-settings-section">
              <div className="ui-info-banner">
                <strong>নিরাপদ API Management (Server-side Secrets):</strong> সব গোপন API key
                সার্ভারের <code>Settings &gt; Secrets</code> এ সেভ করা হয় (নামগুলো{" "}
                <code>.env.example</code> এ আছে)—ব্রাউজার বা কোডের ভেতরে কখনো রাখা হয় না। সেভ করার
                পর নিচে <strong>Refresh Status</strong> ও <strong>Test</strong> চাপলেই কাজ করবে।
                <div className="ui-api-summary-row">
                  <span className="ui-api-count-badge">
                    {configuredCount} / {PROVIDERS.length} Configured
                  </span>
                  <button
                    type="button"
                    className="ui-chip-btn"
                    onClick={() => void loadStatuses()}
                    disabled={loadingStatus}
                  >
                    <RefreshCw size={12} className={loadingStatus ? "ui-spin" : ""} /> Refresh Status
                  </button>
                </div>
              </div>

              <h4 className="ui-subhead">Per-Character AI Routing</h4>
              <div className="ui-routing-grid">
                {CHARACTERS.map((c) => {
                  const cs = allSettings[c.id];
                  const meta = getProviderMeta(cs.provider);
                  return (
                    <div key={c.id} className="ui-routing-row">
                      <span className="ui-routing-name" style={{ color: c.accent }}>
                        {c.name} ({c.role})
                      </span>
                      <select
                        className="ui-field"
                        value={cs.provider}
                        onChange={(e) => {
                          const next = getProviderMeta(e.target.value);
                          onUpdateCharSettings(c.id, { provider: next.id, model: next.defaultModel });
                        }}
                      >
                        {CHAT_PROVIDERS.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                      <select
                        className="ui-field"
                        value={cs.model}
                        onChange={(e) => onUpdateCharSettings(c.id, { model: e.target.value })}
                      >
                        {meta.models.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })}
              </div>

              <h4 className="ui-subhead">All {PROVIDERS.length} Supported AI & Voice Providers</h4>
              <div className="ui-provider-list">
                {PROVIDERS.map((p) => {
                  const st = statuses[p.id];
                  const tr = testResults[p.id];
                  const envHint =
                    p.id === "azure"
                      ? "AZURE_SPEECH_KEY + AZURE_SPEECH_REGION"
                      : p.id === "custom"
                      ? "CUSTOM_AI_BASE_URL + CUSTOM_AI_API_KEY"
                      : p.envVar;
                  return (
                    <div key={p.id} className="ui-provider-card">
                      <div>
                        <div className="ui-provider-title">
                          <strong>{p.name}</strong>
                          <span className="ui-cat-tag">
                            {p.category === "voice" ? "VOICE" : "AI"}
                          </span>
                          <span className={`ui-status-tag ${st?.configured ? "is-on" : ""}`}>
                            {st?.configured ? "Configured" : "Not set"}
                          </span>
                        </div>
                        <p className="ui-muted-note">{p.description}</p>
                        <div className="ui-env-copy-row">
                          <code>{envHint}</code>
                          <button
                            type="button"
                            className="ui-env-copy-btn"
                            onClick={() => void copyEnvName(p.envVar)}
                            title={`Copy ${p.envVar}`}
                          >
                            {copiedEnv === p.envVar ? (
                              <>
                                <Check size={10} /> Copied
                              </>
                            ) : (
                              <>
                                <Copy size={10} /> Copy Key Name
                              </>
                            )}
                          </button>
                        </div>
                        {tr && (
                          <p className={`ui-test-msg ${tr.ok ? "is-ok" : "is-err"}`}>
                            {tr.ok ? <CheckCircle2 size={12} /> : <XCircle size={12} />} {tr.msg}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        className="ui-chip-btn"
                        disabled={testingId === p.id}
                        onClick={() => void testProvider(p.id)}
                      >
                        {testingId === p.id ? <Loader2 size={12} className="ui-spin" /> : "Test"}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === "voice" && (
            <div className="ui-settings-section">
              <div className="ui-info-banner">
                Single-speaker coordinated voice pipeline: <strong>Azure Neural TTS</strong>{" "}
                (<code>AZURE_SPEECH_KEY</code> + <code>AZURE_SPEECH_REGION</code>) →{" "}
                <strong>Gemini 4 Live / 3.8 TTS</strong> (<code>GEMINI_API_KEY</code>) →{" "}
                <strong>ElevenLabs</strong> (<code>ELEVENLABS_API_KEY</code>) →{" "}
                <strong>Offline Female Device TTS</strong>. Only one engine plays at any moment.
              </div>
              <div className="ui-voice-profiles-grid">
                {CHARACTERS.map((c) => {
                  const vp = getVoiceProfile(c.id);
                  return (
                    <div key={c.id} className="ui-voice-profile-item">
                      <strong>{c.name}</strong>
                      <span>{vp.bnLabel}</span>
                      <small>
                        Azure: {vp.azureEnVoice} • Gemini: {vp.geminiVoice}
                      </small>
                    </div>
                  );
                })}
              </div>
              <div className="ui-form-grid">
                <label className="ui-form-label">
                  <span>Active Character Voice Speed ({activeSettings.voiceRate.toFixed(2)}x)</span>
                  <input
                    type="range"
                    min="0.7"
                    max="1.4"
                    step="0.05"
                    value={activeSettings.voiceRate}
                    onChange={(e) =>
                      onUpdateCharSettings(activeCharId, { voiceRate: Number(e.target.value) })
                    }
                  />
                </label>
                <label className="ui-form-label">
                  <span>Active Character Pitch ({activeSettings.voicePitch.toFixed(2)})</span>
                  <input
                    type="range"
                    min="0.7"
                    max="1.5"
                    step="0.05"
                    value={activeSettings.voicePitch}
                    onChange={(e) =>
                      onUpdateCharSettings(activeCharId, { voicePitch: Number(e.target.value) })
                    }
                  />
                </label>
                <label className="ui-form-label ui-span-2">
                  <span>Device Voice ({voices.length} available)</span>
                  <select
                    className="ui-field"
                    value={activeSettings.voiceName}
                    onChange={(e) =>
                      onUpdateCharSettings(activeCharId, { voiceName: e.target.value })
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
                onClick={() => onTestVoice(activeCharId)}
              >
                <Volume2 size={14} /> Test {activeCharId.toUpperCase()} Voice
              </button>
            </div>
          )}

          {tab === "characters" && (
            <div className="ui-settings-section">
              <div className="ui-provider-list">
                {CHARACTERS.map((c) => (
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
                          {messageCounts[c.id]} messages • {memoryCounts[c.id]} isolated memories •{" "}
                          {allSettings[c.id].mode.toUpperCase()}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="ui-chip-btn"
                      onClick={() =>
                        onUpdateCharSettings(c.id, {
                          mode: allSettings[c.id].mode === "online" ? "offline" : "online",
                        })
                      }
                    >
                      Toggle Mode
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === "memory" && (
            <div className="ui-settings-section">
              <p className="ui-muted-note">
                Each character keeps its own strictly isolated database namespace on this device.
                Export or restore a full JSON backup anytime.
              </p>
              <div className="ui-profile-actions">
                <button type="button" className="ui-primary-btn" onClick={handleExport}>
                  <Download size={14} /> Export JSON Backup
                </button>
                <label className="ui-chip-btn" style={{ cursor: "pointer" }}>
                  <Upload size={14} /> Restore Backup
                  <input type="file" accept="application/json" hidden onChange={(e) => void handleImport(e)} />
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
                <strong>Install on Android / Phone (PWA):</strong> This application is a standalone
                Progressive Web App that installs directly to your Android home screen with offline
                caching — no sideloaded APK risk needed. (Note: native Kotlin `.apk` compilation and
                rigged skeletal 3D FBX/GLB assets require an external Android Studio / Blender build
                pipeline.)
              </div>

              {isInstalled ? (
                <p className="ui-test-msg is-ok">
                  <CheckCircle2 size={14} /> Already running as an installed standalone app.
                </p>
              ) : isInstallable ? (
                <button type="button" className="ui-primary-btn" onClick={() => void onInstallApp()}>
                  <Download size={15} /> Install App on This Device
                </button>
              ) : isIOS ? (
                <p className="ui-muted-note">
                  On iPhone/iPad Safari: tap <strong>Share</strong> → <strong>Add to Home Screen</strong>.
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
                      Required for Bengali/English Voice Chat & Call. Status: {permState.mic || "Tap to check"}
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
                      Reminders & updates. Status: {permState.notify || (typeof Notification !== "undefined" ? Notification.permission : "Unsupported")}
                    </p>
                  </div>
                  <button type="button" className="ui-chip-btn" onClick={() => void requestNotify()}>
                    Request
                  </button>
                </div>
              </div>
              <p className="ui-muted-note">
                AI Girlfriend • Super AI Companion v2.0 — 5 Independent Characters (Lily, Emma, Jan,
                Jin, Maya).
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
