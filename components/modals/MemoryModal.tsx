"use client";

import { useState } from "react";
import { Plus, Search, Trash2, X } from "lucide-react";
import { getCharacterFaceStyle } from "@/lib/characters";
import type { CharacterConfig, MemoryItem } from "@/lib/types";

interface MemoryModalProps {
  character: CharacterConfig;
  memoryOn: boolean;
  memories: MemoryItem[];
  onToggleMemory: (on: boolean) => void;
  onAdd: (text: string, tag: MemoryItem["tag"]) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
  onClose: () => void;
}

export default function MemoryModal({
  character,
  memoryOn,
  memories,
  onToggleMemory,
  onAdd,
  onDelete,
  onClearAll,
  onClose,
}: MemoryModalProps) {
  const [text, setText] = useState("");
  const [tag, setTag] = useState<MemoryItem["tag"]>("fact");
  const [query, setQuery] = useState("");

  const filtered = memories.filter((m) =>
    m.text.toLowerCase().includes(query.trim().toLowerCase())
  );

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    onAdd(text.trim(), tag);
    setText("");
  };

  return (
    <div className="ui-modal-backdrop" role="dialog" aria-modal="true" aria-label="Memory">
      <div className="ui-modal-sheet">
        <div className="ui-modal-head">
          <div className="ui-modal-head-left">
            <div
              role="img"
              aria-label={character.name}
              className="ui-modal-avatar"
              style={{ ...getCharacterFaceStyle(character.id), borderColor: character.accent }}
            />
            <div>
              <h3 className="ui-modal-title">{character.name} • Isolated Memory</h3>
              <p className="ui-modal-sub">
                Private to {character.name} only — never shared with other characters.
              </p>
            </div>
          </div>
          <div className="ui-modal-head-actions">
            <button
              type="button"
              className={`ui-chip-btn ${memoryOn ? "is-green" : ""}`}
              onClick={() => onToggleMemory(!memoryOn)}
            >
              {memoryOn ? "Memory ON" : "Memory OFF"}
            </button>
            <button type="button" className="ui-icon-btn" onClick={onClose} aria-label="Close">
              <X size={16} />
            </button>
          </div>
        </div>

        <form className="ui-mem-form" onSubmit={handleAdd}>
          <select value={tag} onChange={(e) => setTag(e.target.value as MemoryItem["tag"])} className="ui-field">
            <option value="fact">Fact</option>
            <option value="preference">Preference</option>
            <option value="business">Business</option>
            <option value="music">Music</option>
            <option value="wellness">Wellness</option>
            <option value="note">Note</option>
          </select>
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={`Add a private memory for ${character.name}...`}
            className="ui-field ui-field-grow"
          />
          <button type="submit" className="ui-primary-btn">
            <Plus size={14} /> Save
          </button>
        </form>

        <div className="ui-search-row">
          <Search size={14} />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search this character's memories..."
            className="ui-search-input"
          />
          {memories.length > 0 && (
            <button type="button" className="ui-quick-chip is-danger" onClick={onClearAll}>
              Clear All
            </button>
          )}
        </div>

        <div className="ui-modal-scroll">
          {filtered.length === 0 ? (
            <div className="ui-empty-state">
              <p>No memories saved for {character.name} yet.</p>
            </div>
          ) : (
            <div className="ui-mem-list">
              {filtered.map((m) => (
                <div key={m.id} className="ui-mem-card">
                  <div>
                    <span className="ui-mem-tag">{m.tag}</span>
                    <p>{m.text}</p>
                  </div>
                  <button
                    type="button"
                    className="ui-icon-btn"
                    onClick={() => onDelete(m.id)}
                    aria-label="Delete memory"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
