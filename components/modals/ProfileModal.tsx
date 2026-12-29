"use client";

import { Box, Calculator, MessageSquareText, RotateCcw, Trash2, Upload, Volume2, X } from "lucide-react";
import { getCharacterFaceStyle } from "@/lib/characters";
import { CHAT_PROVIDERS, getProviderMeta } from "@/lib/providers";
import type { AppLanguage, CharacterConfig, CharacterRuntimeSettings } from "@/lib/types";
import type { StoredModelMeta } from "@/lib/modelStore";
import type { ModelInspectionStats, ModelLoadState } from "@/components/Character3DStage";
import { CHARACTER_MODEL_URLS } from "@/lib/characterModels";

interface ProfileModalProps {
  character: CharacterConfig;
  settings: CharacterRuntimeSettings;
  memoryCount: number;
  messageCount: number;
  voices: SpeechSynthesisVoice[];
  modelMeta: StoredModelMeta | null;
  modelStats: ModelInspectionStats | null;
  modelLoadState: ModelLoadState;
  forcedClip: string | null;
  onPreviewClip: (clip: string | null) => void;
  onUploadModel: (file: File) => void;
  onRemoveModel: () => void;
  onUpdateSettings: (patch: Partial<CharacterRuntimeSettings>) => void;
  onTestVoice: () => void;
  onOpenChat: () => void;
  onOpenLedger: () => void;
  onResetCharacter: () => void;
  onClose: () => void;
}

export default function ProfileModal({
  character,
  settings,
  memoryCount,
  messageCount,
  voices,
  modelMeta,
  modelStats,
  modelLoadState,
  forcedClip,
  onPreviewClip,
  onUploadModel,
  onRemoveModel,
  onUpdateSettings,
  onTestVoice,
  onOpenChat,
  onOpenLedger,
  onResetCharacter,
  onClose,
}: ProfileModalProps) {
  const providerMeta = getProviderMeta(settings.provider);

  return (
    <div className="ui-modal-backdrop" role="dialog" aria-modal="true" aria-label={`${character.name} Profile`}>
      <div className="ui-modal-sheet">
        <div className="ui-modal-head">
          <div>
            <h3 className="ui-modal-title">
              {character.name} ({character.bnName}) • Profile
            </h3>
            <p className="ui-modal-sub">{character.role} — Independent AI Brain</p>
          </div>
          <button type="button" className="ui-icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="ui-modal-scroll">
          <div className="ui-profile-hero">
            <div
              role="img"
              aria-label={character.name}
              className="ui-profile-photo"
              style={{ ...getCharacterFaceStyle(character.id), borderColor: character.accent }}
            />
            <div className="ui-profile-info">
              <strong style={{ color: character.accent }}>{character.role}</strong>
              <p>{settings.language === "BN" ? character.bnPersonality : character.personality}</p>
              <div className="ui-profile-badges">
                <span>{messageCount} chats</span>
                <span>{memoryCount} memories</span>
                <span>{settings.mode.toUpperCase()}</span>
              </div>
              <div className="ui-profile-actions">
                <button type="button" className="ui-primary-btn" onClick={onOpenChat}>
                  <MessageSquareText size={13} /> Open Chat
                </button>
                {character.id === "lily" && (
                  <button type="button" className="ui-chip-btn" onClick={onOpenLedger}>
                    <Calculator size={13} /> Ledger
                  </button>
                )}
                <button type="button" className="ui-chip-btn" onClick={onTestVoice}>
                  <Volume2 size={13} /> Test Voice
                </button>
              </div>
            </div>
          </div>

          <div className="ui-form-grid">
            <label className="ui-form-label">
              <span>AI Provider</span>
              <select
                className="ui-field"
                value={settings.provider}
                onChange={(e) => {
                  const nextProv = getProviderMeta(e.target.value);
                  onUpdateSettings({
                    provider: nextProv.id,
                    model: nextProv.defaultModel,
                  });
                }}
              >
                {CHAT_PROVIDERS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="ui-form-label">
              <span>Model</span>
              <select
                className="ui-field"
                value={settings.model}
                onChange={(e) => onUpdateSettings({ model: e.target.value })}
              >
                {providerMeta.models.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </label>

            <label className="ui-form-label">
              <span>Mode</span>
              <select
                className="ui-field"
                value={settings.mode}
                onChange={(e) => onUpdateSettings({ mode: e.target.value as "online" | "offline" })}
              >
                <option value="online">Online Mode (Cloud AI)</option>
                <option value="offline">Offline Mode (Local Engine)</option>
              </select>
            </label>

            <label className="ui-form-label">
              <span>Language</span>
              <select
                className="ui-field"
                value={settings.language}
                onChange={(e) => onUpdateSettings({ language: e.target.value as AppLanguage })}
              >
                <option value="BN">বাংলা (BN)</option>
                <option value="EN">English (EN)</option>
                <option value="AR">العربية (AR)</option>
              </select>
            </label>

            <label className="ui-form-label">
              <span>Voice Speed ({settings.voiceRate.toFixed(2)}x)</span>
              <input
                type="range"
                min="0.7"
                max="1.4"
                step="0.05"
                value={settings.voiceRate}
                onChange={(e) => onUpdateSettings({ voiceRate: Number(e.target.value) })}
              />
            </label>

            <label className="ui-form-label">
              <span>Voice Pitch ({settings.voicePitch.toFixed(2)})</span>
              <input
                type="range"
                min="0.7"
                max="1.5"
                step="0.05"
                value={settings.voicePitch}
                onChange={(e) => onUpdateSettings({ voicePitch: Number(e.target.value) })}
              />
            </label>

            {voices.length > 0 && (
              <label className="ui-form-label ui-span-2">
                <span>Preferred Device Voice</span>
                <select
                  className="ui-field"
                  value={settings.voiceName}
                  onChange={(e) => onUpdateSettings({ voiceName: e.target.value })}
                >
                  <option value="">Auto-select female voice</option>
                  {voices.map((v, idx) => (
                    <option key={`${v.voiceURI || v.name}__${v.lang}__${idx}`} value={v.name}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          <div className="ui-3d-slot-card">
            <div className="ui-3d-slot-head">
              <Box size={14} />
              <span>
                {character.name} • 3D Model ({CHARACTER_MODEL_URLS[character.id]})
              </span>
            </div>
            <p className="ui-muted-note">
              {modelStats
                ? `Active (${modelStats.source === "public-glb" ? "public/models" : "Local Upload"}): ${modelStats.fileName} (${(modelStats.byteSize / (1024 * 1024)).toFixed(2)} MB)`
                : modelLoadState.status === "missing"
                ? `File not found at ${CHARACTER_MODEL_URLS[character.id]}. Showing full-body fallback preview until the .glb is placed in public/models/ or uploaded below.`
                : modelLoadState.status === "error"
                ? `Error: ${modelLoadState.message || "Failed to load GLB."}`
                : modelLoadState.status === "loading"
                ? `Loading 3D model… ${modelLoadState.progress}%`
                : `Checking ${CHARACTER_MODEL_URLS[character.id]}…`}
            </p>
            {modelStats && (
              <>
                <div className="ui-3d-stats">
                  <span>{modelStats.meshCount} meshes</span>
                  <span>{modelStats.triangleCount.toLocaleString()} tris</span>
                  <span>
                    {modelStats.hasSkeleton
                      ? `Rigged (${modelStats.boneCount} bones)`
                      : "Static Mesh"}
                  </span>
                  <span>
                    {modelStats.lipSync.hasMouthOpenRig
                      ? `Lip-Sync Ready (${modelStats.lipSync.matchedMouthTargets.length} mouth)`
                      : "No Mouth Rig (Lip-Sync Off)"}
                  </span>
                  <span>
                    {modelStats.lipSync.hasBlinkRig ? "Blink Ready" : "No Blink Rig"}
                  </span>
                </div>

                {modelStats.clips.length > 0 && (
                  <div className="ui-3d-clip-list">
                    <button
                      type="button"
                      className={`ui-3d-clip-chip ${forcedClip === null ? "active" : ""}`}
                      onClick={() => onPreviewClip(null)}
                    >
                      Auto
                    </button>
                    {modelStats.clips.map((clipName) => (
                      <button
                        key={clipName}
                        type="button"
                        className={`ui-3d-clip-chip ${
                          (forcedClip ?? modelStats.activeClip) === clipName ? "active" : ""
                        }`}
                        onClick={() => onPreviewClip(clipName)}
                      >
                        {clipName}
                      </button>
                    ))}
                  </div>
                )}

                {modelStats.missingAnimations.length > 0 && (
                  <p className="ui-muted-note">
                    Missing clips (fallback to Idle):{" "}
                    <code>{modelStats.missingAnimations.join(", ")}</code>
                  </p>
                )}
              </>
            )}
            <div className="ui-profile-actions">
              <label className="ui-primary-btn" style={{ cursor: "pointer" }}>
                <Upload size={13} /> {modelMeta ? "Replace .glb / .gltf" : "Upload .glb / .gltf"}
                <input
                  type="file"
                  accept=".glb,.gltf,model/gltf-binary,model/gltf+json"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onUploadModel(f);
                    e.target.value = "";
                  }}
                />
              </label>
              {modelMeta && (
                <button type="button" className="ui-quick-chip is-danger" onClick={onRemoveModel}>
                  <Trash2 size={12} /> Remove Override
                </button>
              )}
            </div>
            <p className="ui-muted-note">
              Standard GLB clips: <code>Idle</code>, <code>Talking</code>, <code>Walking</code>,{" "}
              <code>Sitting</code>, <code>Waving</code>, <code>Smiling</code>, <code>Dancing</code>.
              Facial rig morphs: <code>jawOpen</code>, <code>eyeBlinkLeft/Right</code>,{" "}
              <code>mouthSmileLeft/Right</code>.
            </p>
          </div>

          <div className="ui-modal-footer-row">
            <button type="button" className="ui-quick-chip is-danger" onClick={onResetCharacter}>
              <RotateCcw size={12} /> Reset {character.name} Data & Settings
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
