"use client";

import { useEffect, useRef, useState } from "react";
import {
  BookmarkPlus,
  Calculator,
  Headphones,
  Loader2,
  Mic,
  MicOff,
  PhoneOff,
  Radio,
  Send,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import type {
  AppLanguage,
  CharacterConfig,
  CharacterRuntimeSettings,
  ChatMessage,
  MemoryItem,
  SttEngineKind,
  VoiceEngineKind,
  VoiceInteractionMode,
} from "@/lib/types";
import { generateOfflineReply, getCharacterFaceStyle } from "@/lib/characters";
import { getVoiceProfile } from "@/lib/voices";
import type { SpeakOptions } from "@/hooks/useVoiceEngine";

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
  activeEngine: VoiceEngineKind;
  sttEngine?: SttEngineKind;
  isTranscribing?: boolean;
  whisperConfigured?: boolean;
  interactionMode: VoiceInteractionMode;
  handsFreeActive: boolean;
  micLevel: number;
  vadDetected: boolean;
  onChangeInteractionMode: (mode: VoiceInteractionMode) => void;
  onToggleMute: () => void;
  onStartListen: (onFinal: (text: string) => void, continuous: boolean) => void;
  onStopListen: () => void;
  onSpeak: (text: string) => void;
  onEnqueueSpeak: (text: string, opts: SpeakOptions, reset?: boolean) => void;
  onGeminiLiveTurn: (params: {
    characterId: CharacterConfig["id"];
    message: string;
    lang: AppLanguage;
    emotion: string;
    memories: string[];
    onTranscript?: (delta: string) => void;
  }) => Promise<{ ok: boolean; text: string; error?: string }>;
  onStopSpeak: () => void;
  onMessagesChange: (next: ChatMessage[]) => void;
  onAddMemory: (text: string, tag?: MemoryItem["tag"]) => void;
  onToggleOnline: (online: boolean) => void;
  onOpenLedger: () => void;
  onClose: () => void;
}

const ENGINE_LABELS: Record<VoiceEngineKind, { bn: string; en: string; online: boolean }> = {
  "edge-tts": { bn: "Edge TTS (নারী)", en: "Edge TTS (Female)", online: true },
  "azure-neural": { bn: "Edge TTS (নারী)", en: "Edge TTS (Female)", online: true },
  "gemini-live": { bn: "Gemini Live", en: "Gemini Live", online: true },
  "gemini-tts": { bn: "Edge TTS (নারী)", en: "Edge TTS (Female)", online: true },
  elevenlabs: { bn: "Edge TTS (নারী)", en: "Edge TTS (Female)", online: true },
  "browser-offline": { bn: "অফলাইন নারী ভয়েস", en: "Offline Female TTS", online: false },
  idle: { bn: "প্রস্তুত", en: "Ready", online: false },
};

function popReadySentence(buffer: string): { sentence: string | null; rest: string } {
  const match = buffer.match(/^([\s\S]*?[।.?!\n]+)\s*/);
  if (match && match[1].trim().length >= 8) {
    return { sentence: match[1].trim(), rest: buffer.slice(match[0].length) };
  }
  return { sentence: null, rest: buffer };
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
  activeEngine,
  sttEngine,
  isTranscribing,
  whisperConfigured,
  interactionMode,
  handsFreeActive,
  micLevel,
  vadDetected,
  onChangeInteractionMode,
  onToggleMute,
  onStartListen,
  onStopListen,
  onSpeak,
  onEnqueueSpeak,
  onGeminiLiveTurn,
  onStopSpeak,
  onMessagesChange,
  onAddMemory,
  onToggleOnline,
  onOpenLedger,
  onClose,
}: ChatVoiceModalProps) {
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [streamingText, setStreamingText] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [autoSpeak, setAutoSpeak] = useState(mode !== "chat");
  const [useGeminiLive, setUseGeminiLive] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);
  const messagesRef = useRef<ChatMessage[]>(messages);
  const sendingRef = useRef(false);
  messagesRef.current = messages;
  sendingRef.current = sending;

  const isCallLayout = mode === "call";
  const isVoiceExperience = mode === "voice" || mode === "call";
  const voiceProfile = getVoiceProfile(character.id);
  const isNetOnline = typeof navigator === "undefined" || navigator.onLine;
  const effectiveOnline = settings.mode === "online" && isNetOnline;
  const engineInfo = ENGINE_LABELS[activeEngine];

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, sending, streamingText, transcript]);

  const sendMessage = async (raw: string) => {
    const text = raw.trim();
    if (!text || sendingRef.current) return;
    setErrorMsg(null);
    setInput("");
    setStreamingText("");
    onStopSpeak();

    const latestHistory = messagesRef.current;
    const prevTimestamp = latestHistory.length > 0 ? latestHistory[latestHistory.length - 1].timestamp : 0;
    const lastGapMinutes =
      prevTimestamp > 0 ? Math.max(0, Math.round((Date.now() - prevTimestamp) / 60000)) : 0;
    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: "user",
      content: text,
      timestamp: Date.now(),
      mode: effectiveOnline ? "online" : "offline",
    };

    const withUser = [...latestHistory, userMsg];
    onMessagesChange(withUser);
    setSending(true);
    sendingRef.current = true;

    const baseSpeakOpts: SpeakOptions = {
      characterId: character.id,
      lang: settings.language,
      emotion: settings.emotionId,
      pitch: settings.voicePitch,
      rate: settings.voiceRate,
      voiceName: settings.voiceName,
      tryCloudTTS: effectiveOnline,
    };

    try {
      // Path A: Direct Gemini 4 Live Audio (real-time 24kHz PCM streaming)
      if (effectiveOnline && useGeminiLive && isVoiceExperience) {
        let liveReply = "";
        const liveRes = await onGeminiLiveTurn({
          characterId: character.id,
          message: text,
          lang: settings.language,
          emotion: settings.emotionId,
          memories: settings.memoryOn ? memories.slice(-10).map((m) => m.text) : [],
          onTranscript: (delta) => {
            liveReply += delta;
            setStreamingText(liveReply);
          },
        });

        if (liveRes.ok && (liveRes.text || liveReply)) {
          const finalReply = (liveRes.text || liveReply).trim();
          const aiMsg: ChatMessage = {
            id: `a_${Date.now()}`,
            role: "assistant",
            content: finalReply,
            timestamp: Date.now(),
            mode: "online",
            provider: "gemini-4-live",
          };
          onMessagesChange([...withUser, aiMsg]);
          setStreamingText("");
          return;
        }
        // Propagate real error cleanly without silently masking it
        if (!liveRes.ok) {
          setErrorMsg(
            liveRes.error ||
              (settings.language === "BN"
                ? "Gemini Live চালু করা যায়নি। Streaming + Azure/Offline ব্যবহার করুন।"
                : "Gemini Live unavailable. Switch off Live toggle or use Offline Mode.")
          );
          setStreamingText("");
          return;
        }
      }

      // Path B: Low-latency Streaming SSE Chat + Sentence-by-Sentence Female TTS
      if (effectiveOnline) {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            characterId: character.id,
            provider: settings.provider,
            model: settings.model,
            message: text,
            history: latestHistory.slice(-10).map((m) => ({ role: m.role, content: m.content })),
            memories: settings.memoryOn ? memories.slice(-12).map((m) => m.text) : [],
            language: settings.language,
            emotion: settings.emotionId,
            stream: true,
            voiceMode: isVoiceExperience,
            lastGapMinutes,
          }),
        });

        const ctype = res.headers.get("content-type") || "";
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          setErrorMsg(
            data.error ||
              (settings.language === "BN"
                ? "অনলাইন AI-তে সংযোগ করা যায়নি। Offline Mode চালু করে চালাতে পারেন।"
                : "Could not reach online AI. Switch to Offline Mode to continue locally.")
          );
          return;
        }

        let fullReply = "";
        let sentenceBuffer = "";
        let queuedFirst = false;
        let usedProvider = settings.provider;

        if (ctype.includes("text/event-stream") && res.body) {
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let rawBuf = "";

          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            rawBuf += decoder.decode(value, { stream: true });
            const frames = rawBuf.split("\n\n");
            rawBuf = frames.pop() ?? "";

            for (const frame of frames) {
              const line = frame.trim();
              if (!line.startsWith("data:")) continue;
              const jsonStr = line.slice(5).trim();
              if (!jsonStr) continue;
              let ev: { type?: string; text?: string; error?: string; provider?: string };
              try {
                ev = JSON.parse(jsonStr);
              } catch {
                continue;
              }
              if (ev.type === "error") {
                setErrorMsg(ev.error || "Streaming error.");
                return;
              }
              if (ev.type === "delta" && ev.text) {
                fullReply += ev.text;
                sentenceBuffer += ev.text;
                setStreamingText(fullReply);

                if (autoSpeak || isVoiceExperience) {
                  const popped = popReadySentence(sentenceBuffer);
                  if (popped.sentence) {
                    sentenceBuffer = popped.rest;
                    onEnqueueSpeak(popped.sentence, baseSpeakOpts, !queuedFirst);
                    queuedFirst = true;
                  }
                }
              }
              if (ev.type === "done" && ev.provider) {
                usedProvider = ev.provider as typeof settings.provider;
              }
            }
          }

          if ((autoSpeak || isVoiceExperience) && sentenceBuffer.trim()) {
            onEnqueueSpeak(sentenceBuffer.trim(), baseSpeakOpts, !queuedFirst);
          }
        } else {
          const data = (await res.json()) as { reply?: string; provider?: string; error?: string };
          if (!data.reply) {
            setErrorMsg(data.error || "Empty reply.");
            return;
          }
          fullReply = data.reply;
          usedProvider = (data.provider as typeof settings.provider) || settings.provider;
          if (autoSpeak || isVoiceExperience) {
            onSpeak(fullReply);
          }
        }

        if (fullReply.trim()) {
          const aiMsg: ChatMessage = {
            id: `a_${Date.now()}`,
            role: "assistant",
            content: fullReply.trim(),
            timestamp: Date.now(),
            mode: "online",
            provider: usedProvider,
          };
          onMessagesChange([...withUser, aiMsg]);
        }
        setStreamingText("");
        return;
      }

      // Path C: Offline Local Engine + Device Female TTS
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

      if (autoSpeak || isVoiceExperience) {
        onEnqueueSpeak(offlineReply, { ...baseSpeakOpts, tryCloudTTS: false }, true);
      }
    } catch {
      setErrorMsg(
        settings.language === "BN"
          ? "নেটওয়ার্ক সমস্যা হয়েছে। ইন্টারনেট চেক করুন অথবা Offline Mode ব্যবহার করুন।"
          : "Network error. Check connection or switch to Offline Mode."
      );
    } finally {
      setSending(false);
      sendingRef.current = false;
      setStreamingText("");
    }
  };

  const handleMicToggle = () => {
    if (isListening || handsFreeActive) {
      onStopListen();
    } else {
      const continuous = interactionMode === "hands-free";
      onStartListen((finalText) => {
        void sendMessage(finalText);
      }, continuous);
    }
  };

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
                <span className={`ui-voice-pill ${effectiveOnline ? "is-on" : "is-off"}`}>
                  {effectiveOnline ? "Online Voice" : "Offline Voice"}
                </span>{" "}
                • {activeEngine !== "idle" ? engineInfo[settings.language === "BN" ? "bn" : "en"] : voiceProfile.label}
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
              className={`ui-icon-btn ${effectiveOnline ? "is-green" : ""}`}
              onClick={() => onToggleOnline(settings.mode !== "online")}
              title={effectiveOnline ? "Switch to Offline Voice" : "Switch to Online Voice"}
            >
              {effectiveOnline ? <Wifi size={15} /> : <WifiOff size={15} />}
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
            <button
              type="button"
              className="ui-icon-btn"
              onClick={() => {
                onStopSpeak();
                onStopListen();
                onClose();
              }}
              aria-label="Close"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Voice Controls Bar (Hands-Free / Push-to-Talk + Gemini Live + VAD Meter) */}
        {isVoiceExperience && (
          <div className="ui-voice-toolbar">
            <div className="ui-voice-seg">
              <button
                type="button"
                className={`ui-voice-seg-btn ${interactionMode === "hands-free" ? "active" : ""}`}
                onClick={() => onChangeInteractionMode("hands-free")}
              >
                Hands-Free
              </button>
              <button
                type="button"
                className={`ui-voice-seg-btn ${interactionMode === "push-to-talk" ? "active" : ""}`}
                onClick={() => {
                  if (handsFreeActive) onStopListen();
                  onChangeInteractionMode("push-to-talk");
                }}
              >
                Push-to-Talk
              </button>
            </div>

            {effectiveOnline && (
              <button
                type="button"
                className={`ui-chip-btn ${!useGeminiLive ? "is-green" : ""}`}
                onClick={() => setUseGeminiLive((v) => !v)}
                title="Switch between Gemini + Edge TTS (recommended) and Gemini Live"
              >
                <Radio size={12} />
                <span>
                  {useGeminiLive
                    ? "Live Mode ON"
                    : `Edge TTS • ${sttEngine === "whisper" || whisperConfigured ? "Whisper" : "Mic"}`}
                </span>
              </button>
            )}

            <div className="ui-vad-meter" title="Live Microphone & VAD level">
              <div className={`ui-vad-fill ${vadDetected ? "is-hot" : ""}`} style={{ width: `${micLevel}%` }} />
            </div>
          </div>
        )}

        {/* Call Mode Visual Stage */}
        {isCallLayout ? (
          <div className="ui-call-stage">
            <div
              className={`ui-call-avatar-ring ${isSpeaking ? "is-speaking" : isListening ? "is-listening" : ""}`}
              style={{ borderColor: character.accent }}
            >
              <div
                role="img"
                aria-label={character.name}
                className="ui-call-avatar"
                style={getCharacterFaceStyle(character.id)}
              />
            </div>

            <p className="ui-call-state">
              {isSpeaking
                ? settings.language === "BN"
                  ? `${character.bnName} কথা বলছে... (কথা বললেই থামবে)`
                  : `${character.name} is speaking... (speak to interrupt)`
                : isListening
                ? settings.language === "BN"
                  ? handsFreeActive
                    ? "হ্যান্ডস-ফ্রি লিসেনিং চালু..."
                    : "শুনছি..."
                  : handsFreeActive
                  ? "Hands-Free listening..."
                  : "Listening..."
                : isTranscribing
                ? settings.language === "BN"
                  ? "Whisper কথা লিখছে..."
                  : settings.language === "AR"
                  ? "جارٍ تحويل الصوت..."
                  : "Transcribing with Whisper..."
                : sending
                ? settings.language === "BN"
                  ? "উত্তর তৈরি হচ্ছে..."
                  : settings.language === "AR"
                  ? "جارٍ إعداد الرد..."
                  : "Replying..."
                : settings.language === "BN"
                ? "কথা বলতে মাইক চাপো"
                : settings.language === "AR"
                ? "اضغط على الميكروفون للتحدث"
                : "Tap mic to start conversation"}
            </p>

            <div className="ui-call-hint">
              <Headphones size={12} />
              <span>
                {settings.language === "BN"
                  ? `${voiceProfile.bnLabel} • Echo Cancellation ও Noise Suppression চালু`
                  : `${voiceProfile.label} • Echo Cancellation & Noise Suppression ON`}
              </span>
            </div>

            {(transcript || streamingText || messages[messages.length - 1]?.content) && (
              <div className="ui-call-caption">
                {transcript || streamingText || messages[messages.length - 1]?.content}
              </div>
            )}

            {(errorMsg || voiceError) && (
              <div className="ui-inline-error">
                <span>{errorMsg || voiceError}</span>
                {effectiveOnline && (
                  <button type="button" className="ui-chip-btn" onClick={() => onToggleOnline(false)}>
                    Use Offline Mode
                  </button>
                )}
              </div>
            )}

            <div className="ui-call-controls">
              <button
                type="button"
                className={`ui-call-circle ${isListening || handsFreeActive ? "is-active" : ""}`}
                onClick={handleMicToggle}
                aria-label="Toggle microphone"
              >
                {isListening || handsFreeActive ? <Mic size={22} /> : <MicOff size={22} />}
              </button>

              {isSpeaking && (
                <button
                  type="button"
                  className="ui-call-circle is-interrupt"
                  onClick={onStopSpeak}
                  title="Interrupt AI voice"
                  aria-label="Interrupt AI"
                >
                  <Square size={18} fill="currentColor" />
                </button>
              )}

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
              {isSpeaking && (
                <button type="button" className="ui-quick-chip is-danger" onClick={onStopSpeak}>
                  <Square size={10} fill="currentColor" /> Stop AI
                </button>
              )}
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
              {messages.length === 0 && !streamingText && (
                <div className="ui-empty-state">
                  <p>{settings.language === "BN" ? character.bnPersonality : character.personality}</p>
                  <p className="ui-muted-note">
                    {settings.language === "BN"
                      ? `কণ্ঠ: ${voiceProfile.bnLabel} • ${character.bnName}-এর আলাদা মেমোরি ও চ্যাট হিস্ট্রি।`
                      : `Voice: ${voiceProfile.label} • Isolated private space for ${character.name}.`}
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
                                : character.id === "jin"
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

              {streamingText && (
                <div className="ui-msg-row is-ai">
                  <div className="ui-msg-bubble">
                    <p className="ui-msg-text">{streamingText}</p>
                  </div>
                </div>
              )}

              {sending && !streamingText && (
                <div className="ui-msg-row is-ai">
                  <div className="ui-msg-bubble ui-typing">
                    <Loader2 size={14} className="ui-spin" />
                    <span>{settings.language === "BN" ? "উত্তর তৈরি হচ্ছে..." : "Replying..."}</span>
                  </div>
                </div>
              )}

              {transcript && (isListening || handsFreeActive) && (
                <div className="ui-msg-row is-user">
                  <div className="ui-msg-bubble is-interim">{transcript}...</div>
                </div>
              )}

              {(errorMsg || voiceError) && (
                <div className="ui-inline-error">
                  <span>{errorMsg || voiceError}</span>
                  {effectiveOnline && (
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
                className={`ui-icon-btn ${isListening || handsFreeActive ? "is-recording" : ""}`}
                onClick={handleMicToggle}
                aria-label="Voice input"
              >
                {isListening || handsFreeActive ? <Mic size={16} /> : <MicOff size={16} />}
              </button>
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={
                  settings.language === "BN"
                    ? `${character.bnName}-কে কিছু লিখুন বা বলুন...`
                    : `Message or speak to ${character.name}...`
                }
                className="ui-composer-input"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                className="ui-send-btn"
                aria-label="Send"
              >
                <Send size={15} />
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
