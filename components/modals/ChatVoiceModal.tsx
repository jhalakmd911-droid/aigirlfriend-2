"use client";

import { useEffect, useRef, useState } from "react";
import {
  BookmarkPlus,
  Calculator,
  Loader2,
  Mic,
  MicOff,
  PhoneOff,
  Send,
  Trash2,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import type {
  CharacterConfig,
  CharacterRuntimeSettings,
  ChatMessage,
  MemoryItem,
} from "@/lib/types";
import { generateOfflineReply, getCharacterFaceStyle } from "@/lib/characters";

interface ChatVoiceModalProps {
  mode: "chat" | "voice" | "call";
  character: CharacterConfig;
  settings: CharacterRuntimeSettings;
  messages: ChatMessage[];
  memories: MemoryItem[];
  isSpeaking: boolean;
  isListening: boolean;
  transcript: string;
  voiceError: string | null;
  muted: boolean;
  onToggleMute: () => void;
  onStartListen: (onFinal: (text: string) => void) => void;
  onStopListen: () => void;
  onSpeak: (text: string) => void;
  onStopSpeak: () => void;
  onMessagesChange: (next: ChatMessage[]) => void;
  onAddMemory: (text: string, tag?: MemoryItem["tag"]) => void;
  onToggleOnline: (online: boolean) => void;
  onOpenLedger: () => void;
  onClose: () => void;
}

export default function ChatVoiceModal({
  mode,
  character,
  settings,
  messages,
  memories,
  isSpeaking,
  isListening,
  transcript,
  voiceError,
  muted,
  onToggleMute,
  onStartListen,
  onStopListen,
  onSpeak,
  onStopSpeak,
  onMessagesChange,
  onAddMemory,
  onToggleOnline,
  onOpenLedger,
  onClose,
}: ChatVoiceModalProps) {
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [autoSpeak, setAutoSpeak] = useState(mode !== "chat");
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, sending, transcript]);

  const sendMessage = async (raw: string) => {
    const text = raw.trim();
    if (!text || sending) return;
    setErrorMsg(null);
    setInput("");

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: "user",
      content: text,
      timestamp: Date.now(),
      mode: settings.mode,
    };

    const withUser = [...messages, userMsg];
    onMessagesChange(withUser);
    setSending(true);

    try {
      let reply = "";
      let usedMode: "online" | "offline" = settings.mode;
      let usedProvider = settings.provider;

      if (settings.mode === "online" && (typeof navigator === "undefined" || navigator.onLine)) {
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
          }),
        });
        const data = (await res.json()) as { reply?: string; error?: string; provider?: string };
        if (!res.ok || !data.reply) {
          setErrorMsg(
            data.error ||
              (settings.language === "BN"
                ? "অনলাইন AI-তে সংযোগ করা যায়নি। নিচ থেকে Offline Mode চালু করে চালাতে পারেন।"
                : "Could not reach online AI. Switch to Offline Mode to continue locally.")
          );
          setSending(false);
          return;
        }
        reply = data.reply;
        usedProvider = (data.provider as typeof settings.provider) || settings.provider;
      } else {
        usedMode = "offline";
        reply = generateOfflineReply(
          character.id,
          text,
          settings.language,
          settings.memoryOn ? memories : []
        );
      }

      const aiMsg: ChatMessage = {
        id: `a_${Date.now()}`,
        role: "assistant",
        content: reply,
        timestamp: Date.now(),
        mode: usedMode,
        provider: usedMode === "online" ? usedProvider : "local",
      };
      onMessagesChange([...withUser, aiMsg]);

      if (autoSpeak || mode === "voice" || mode === "call") {
        onSpeak(reply);
      }
    } catch {
      setErrorMsg(
        settings.language === "BN"
          ? "নেটওয়ার্ক সমস্যা হয়েছে। ইন্টারনেট চেক করুন অথবা Offline Mode ব্যবহার করুন।"
          : "Network error. Check connection or switch to Offline Mode."
      );
    } finally {
      setSending(false);
    }
  };

  const handleMicToggle = () => {
    if (isListening) {
      onStopListen();
    } else {
      onStartListen((finalText) => {
        void sendMessage(finalText);
      });
    }
  };

  const isCallLayout = mode === "call";

  return (
    <div className="ui-modal-backdrop" role="dialog" aria-modal="true" aria-label={character.name}>
      <div className="ui-modal-sheet">
        {/* Header */}
        <div className="ui-modal-head">
          <div className="ui-modal-head-left">
            <div
              role="img"
              aria-label={character.name}
              className="ui-modal-avatar"
              style={{ ...getCharacterFaceStyle(character.id), borderColor: character.accent }}
            />
            <div>
              <h3 className="ui-modal-title">
                {character.name} <span className="ui-modal-role">• {character.role}</span>
              </h3>
              <p className="ui-modal-sub">
                {settings.mode === "online" ? `${settings.provider.toUpperCase()} (${settings.model})` : "Offline Local Engine"} •{" "}
                {settings.memoryOn ? `${memories.length} isolated notes` : "Memory Off"}
              </p>
            </div>
          </div>

          <div className="ui-modal-head-actions">
            {character.id === "lily" && (
              <button
                type="button"
                className="ui-chip-btn"
                onClick={onOpenLedger}
                title="Business Ledger"
              >
                <Calculator size={13} />
                <span>Ledger</span>
              </button>
            )}
            <button
              type="button"
              className={`ui-icon-btn ${settings.mode === "online" ? "is-green" : ""}`}
              onClick={() => onToggleOnline(settings.mode !== "online")}
              title={settings.mode === "online" ? "Switch to Offline" : "Switch to Online"}
            >
              {settings.mode === "online" ? <Wifi size={15} /> : <WifiOff size={15} />}
            </button>
            <button
              type="button"
              className="ui-icon-btn"
              onClick={() => {
                setAutoSpeak((v) => !v);
                onToggleMute();
              }}
              title={muted ? "Unmute Voice" : "Mute Voice"}
            >
              {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
            </button>
            <button type="button" className="ui-icon-btn" onClick={() => { onStopSpeak(); onStopListen(); onClose(); }} aria-label="Close">
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Call Mode Visual Stage */}
        {isCallLayout ? (
          <div className="ui-call-stage">
            <div className={`ui-call-avatar-ring ${isSpeaking ? "is-speaking" : isListening ? "is-listening" : ""}`} style={{ borderColor: character.accent }}>
              <div
                role="img"
                aria-label={character.name}
                className="ui-call-avatar"
                style={getCharacterFaceStyle(character.id)}
              />
            </div>
            <p className="ui-call-state">
              {isListening
                ? settings.language === "BN" ? "শুনছি..." : "Listening..."
                : isSpeaking
                ? settings.language === "BN" ? `${character.bnName} কথা বলছে...` : `${character.name} is speaking...`
                : sending
                ? settings.language === "BN" ? "চিন্তা করছে..." : "Thinking..."
                : settings.language === "BN" ? "কথা বলতে মাইক চাপো" : "Tap mic to speak"}
            </p>
            {(transcript || messages[messages.length - 1]?.content) && (
              <div className="ui-call-caption">
                {transcript || messages[messages.length - 1]?.content}
              </div>
            )}
            {(errorMsg || voiceError) && <div className="ui-inline-error">{errorMsg || voiceError}</div>}
            <div className="ui-call-controls">
              <button
                type="button"
                className={`ui-call-circle ${isListening ? "is-active" : ""}`}
                onClick={handleMicToggle}
                aria-label="Toggle microphone"
              >
                {isListening ? <Mic size={22} /> : <MicOff size={22} />}
              </button>
              <button
                type="button"
                className="ui-call-circle is-end"
                onClick={() => {
                  onStopSpeak();
                  onStopListen();
                  onClose();
                }}
                aria-label="End Call"
              >
                <PhoneOff size={22} />
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Quick Prompts */}
            <div className="ui-quick-row">
              {character.quickPrompts.map((qp, idx) => (
                <button
                  key={idx}
                  type="button"
                  className="ui-quick-chip"
                  onClick={() => void sendMessage(settings.language === "BN" ? qp.bn : qp.en)}
                >
                  {settings.language === "BN" ? qp.bn : qp.en}
                </button>
              ))}
              {messages.length > 0 && (
                <button
                  type="button"
                  className="ui-quick-chip is-danger"
                  onClick={() => {
                    onStopSpeak();
                    onMessagesChange([]);
                  }}
                >
                  <Trash2 size={11} /> Clear
                </button>
              )}
            </div>

            {/* Messages */}
            <div className="ui-chat-scroll">
              {messages.length === 0 && (
                <div className="ui-empty-state">
                  <p>{settings.language === "BN" ? character.bnPersonality : character.personality}</p>
                  <p className="ui-muted-note">
                    {settings.language === "BN"
                      ? `শুধু ${character.bnName}-এর আলাদা মেমোরি ও চ্যাট হিস্ট্রি এখানে থাকে।`
                      : `Isolated private space for ${character.name} only.`}
                  </p>
                </div>
              )}

              {messages.map((m) => (
                <div key={m.id} className={`ui-msg-row ${m.role === "user" ? "is-user" : "is-ai"}`}>
                  <div className="ui-msg-bubble">
                    <p className="ui-msg-text">{m.content}</p>
                    <div className="ui-msg-meta">
                      <span>{m.mode === "offline" ? "Offline" : m.provider || "Online"}</span>
                      <div className="ui-msg-actions">
                        <button
                          type="button"
                          onClick={() => onSpeak(m.content)}
                          title="Read aloud"
                          aria-label="Read aloud"
                        >
                          <Volume2 size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onAddMemory(
                              m.content.slice(0, 180),
                              character.id === "lily"
                                ? "business"
                                : character.id === "jan"
                                ? "music"
                                : character.id === "maya"
                                ? "wellness"
                                : "preference"
                            )
                          }
                          title="Save to this character's memory"
                          aria-label="Save to memory"
                        >
                          <BookmarkPlus size={12} />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}

              {sending && (
                <div className="ui-msg-row is-ai">
                  <div className="ui-msg-bubble ui-typing">
                    <Loader2 size={14} className="ui-spin" />
                    <span>{settings.language === "BN" ? "উত্তর তৈরি হচ্ছে..." : "Replying..."}</span>
                  </div>
                </div>
              )}

              {transcript && isListening && (
                <div className="ui-msg-row is-user">
                  <div className="ui-msg-bubble is-interim">{transcript}...</div>
                </div>
              )}

              {(errorMsg || voiceError) && (
                <div className="ui-inline-error">
                  <span>{errorMsg || voiceError}</span>
                  {settings.mode === "online" && (
                    <button type="button" className="ui-chip-btn" onClick={() => onToggleOnline(false)}>
                      Use Offline Mode
                    </button>
                  )}
                </div>
              )}
              <div ref={endRef} />
            </div>

            {/* Composer */}
            <form
              className="ui-composer"
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage(input);
              }}
            >
              <button
                type="button"
                className={`ui-icon-btn ${isListening ? "is-recording" : ""}`}
                onClick={handleMicToggle}
                aria-label="Voice input"
              >
                {isListening ? <Mic size={16} /> : <MicOff size={16} />}
              </button>
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={
                  settings.language === "BN"
                    ? `${character.bnName}-কে কিছু লিখুন...`
                    : `Message ${character.name}...`
                }
                className="ui-composer-input"
              />
              <button type="submit" disabled={sending || !input.trim()} className="ui-send-btn" aria-label="Send">
                <Send size={15} />
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
