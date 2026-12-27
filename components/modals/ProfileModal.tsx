"use client";

import { Calculator, MessageSquareText, RotateCcw, Volume2, X } from "lucide-react";
import { CHAT_PROVIDERS, getProviderMeta } from "@/lib/providers";
import type { CharacterConfig, CharacterRuntimeSettings } from "@/lib/types";

interface ProfileModalProps {
  character: CharacterConfig;
  settings: CharacterRuntimeSettings;
  memoryCount: number;
  messageCount: number;
  voices: SpeechSynthesisVoice[];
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
            <img
              src={character.photo}
              alt={character.name}
              className="ui-profile-photo"
              style={{ borderColor: character.accent }}
              referrerPolicy="no-referrer"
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
                onChange={(e) => onUpdateSettings({ language: e.target.value as "BN" | "EN" })}
              >
                <option value="BN">বাংলা (BN)</option>
                <option value="EN">English (EN)</option>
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
                  {voices.map((v) => (
                    <option key={v.name} value={v.name}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
              </label>
            )}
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
