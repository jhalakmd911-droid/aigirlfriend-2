"use client";

import { useMemo, useState } from "react";
import { Compass, MessageSquareText, Phone, Settings, Sparkles } from "lucide-react";
import { CHARACTERS } from "@/lib/characters";
import type { CharacterId, CharacterRuntimeSettings } from "@/lib/types";

interface ExploreGridViewProps {
  selectedId: CharacterId;
  allSettings: Record<CharacterId, CharacterRuntimeSettings>;
  onSelectCharacter: (id: CharacterId) => void;
  onQuickChat: (id: CharacterId) => void;
  onQuickCall: (id: CharacterId) => void;
  onOpenSettings: () => void;
  onOpenJoinFree: () => void;
}

const FILTER_TABS = [
  { id: "all", label: "All" },
  { id: "lily", label: "Business" },
  { id: "emma", label: "Romantic" },
  { id: "jan", label: "Fun & Chat" },
  { id: "jin", label: "Music" },
  { id: "maya", label: "Wellness" },
] as const;

const PERSONALITY_TAGS: Record<CharacterId, string> = {
  lily: "Business · Executive",
  emma: "Romantic · Caring",
  jan: "Playful · Best Friend",
  jin: "Music · Creative",
  maya: "Calm · Psychological",
};

export default function ExploreGridView({
  selectedId,
  allSettings,
  onSelectCharacter,
  onQuickChat,
  onQuickCall,
  onOpenSettings,
  onOpenJoinFree,
}: ExploreGridViewProps) {
  const [filter, setFilter] = useState<(typeof FILTER_TABS)[number]["id"]>("all");

  const visibleChars = useMemo(() => {
    if (filter === "all") return CHARACTERS;
    return CHARACTERS.filter((c) => c.id === filter);
  }, [filter]);

  return (
    <div className="ex-page">
      {/* Clean single-row dark header */}
      <header className="ex-header">
        <a
          href="#explore"
          className="ex-logo"
          onClick={(e) => {
            e.preventDefault();
            setFilter("all");
          }}
        >
          <Sparkles size={18} className="ex-logo-icon" />
          <span>Aigirlfriends.ai</span>
        </a>

        <div className="ex-header-actions">
          <button
            type="button"
            className="ex-icon-btn"
            aria-label="API & App Settings"
            onClick={onOpenSettings}
          >
            <Settings size={17} />
          </button>
          <button type="button" className="ex-join-btn" onClick={onOpenJoinFree}>
            Join Free
          </button>
        </div>
      </header>

      <main className="ex-main" id="explore">
        {/* Compact Hero Lead + Category Filters */}
        <div className="ex-intro-row">
          <div>
            <h1 className="ex-title">Meet your AI companion</h1>
            <p className="ex-sub">
              Independent voice, memory &amp; personality · Tap any portrait to enter full-screen
              view
            </p>
          </div>
          <div className="ex-filter-bar" role="tablist" aria-label="Filter companions">
            {FILTER_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={filter === t.id}
                className={`ex-filter-btn ${filter === t.id ? "active" : ""}`}
                onClick={() => setFilter(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* 2-Column Mobile-First 9:16 Edge-to-Edge Portrait Grid */}
        <div className="ex-grid">
          {visibleChars.map((char) => {
            const isOnline = allSettings[char.id].mode === "online";
            const isActive = char.id === selectedId;
            return (
              <article
                key={char.id}
                className={`ex-card ${isActive ? "is-selected" : ""}`}
                onClick={() => onSelectCharacter(char.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectCharacter(char.id);
                  }
                }}
                aria-label={`Open ${char.name} full-screen profile`}
              >
                <img
                  src={char.photo}
                  alt={`${char.name} portrait`}
                  className="ex-card-img"
                  referrerPolicy="no-referrer"
                  loading="eager"
                />
                <div className="ex-card-scrim" />

                <div className="ex-card-top">
                  <span className="ex-card-mode">
                    {isOnline ? "Online" : "Offline"}
                  </span>
                </div>

                <div className="ex-card-bottom">
                  <h2 className="ex-card-name">{char.name}</h2>
                  <p className="ex-card-meta">{PERSONALITY_TAGS[char.id]}</p>
                  <p className="ex-card-snippet">
                    {allSettings[char.id].language === "BN"
                      ? char.bnPersonality
                      : char.personality}
                  </p>
                  <div className="ex-card-actions">
                    <button
                      type="button"
                      className="ex-mini-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        onQuickChat(char.id);
                      }}
                      aria-label={`Chat with ${char.name}`}
                    >
                      <MessageSquareText size={14} />
                      <span>Chat</span>
                    </button>
                    <button
                      type="button"
                      className="ex-mini-btn is-call"
                      onClick={(e) => {
                        e.stopPropagation();
                        onQuickCall(char.id);
                      }}
                      aria-label={`Call ${char.name}`}
                    >
                      <Phone size={14} />
                      <span>Call</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </main>

      {/* Slim Mobile-First Bottom Nav */}
      <nav className="ex-bottom-nav" aria-label="Main navigation">
        <button type="button" className="ex-nav-item active" onClick={() => setFilter("all")}>
          <Compass size={19} />
          <span>Explore</span>
        </button>
        <button
          type="button"
          className="ex-nav-item"
          onClick={() => onQuickChat(selectedId)}
        >
          <MessageSquareText size={19} />
          <span>Chat</span>
        </button>
        <button
          type="button"
          className="ex-nav-item is-call-nav"
          onClick={() => onQuickCall(selectedId)}
        >
          <Phone size={19} />
          <span>Call</span>
        </button>
        <button type="button" className="ex-nav-item" onClick={onOpenSettings}>
          <Settings size={19} />
          <span>Settings</span>
        </button>
      </nav>
    </div>
  );
}
