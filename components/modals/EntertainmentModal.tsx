"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw, Upload, Volume2, X } from "lucide-react";
import { GALLERY_PHOTOS, loadGameScore, saveGameScore } from "@/lib/characters";
import type { AppLanguage, CharacterConfig } from "@/lib/types";

type EntertainmentKind = "game" | "learn" | "songs" | "story" | "photo" | "video";

interface EntertainmentModalProps {
  kind: EntertainmentKind;
  character: CharacterConfig;
  language: AppLanguage;
  onSpeak: (text: string) => void;
  onStopSpeak: () => void;
  onClose: () => void;
}

const WIN_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

function checkWinner(board: (string | null)[]) {
  for (const [a, b, c] of WIN_LINES) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) return board[a];
  }
  return board.every(Boolean) ? "draw" : null;
}

const STORIES = [
  {
    titleBn: "তারার নিচে একটি ছোট্ট গল্প",
    titleEn: "A Quiet Story Under the Stars",
    bodyBn:
      "এক শান্ত সন্ধ্যায় শহরের ছাদে বসে দুই বন্ধু তারা গুনছিল। দিনের সব ব্যস্ততা পেছনে ফেলে তারা বুঝল, জীবনের সবচেয়ে সুন্দর মুহূর্তগুলো খুব সাধারণ—এক কাপ চা, মৃদু বাতাস, আর পাশে একজন ভালো শ্রোতা।",
    bodyEn:
      "On a calm evening on a rooftop above the glowing city, two friends realized the happiest moments are rarely grand—just warm tea, gentle breeze, and someone who truly listens.",
  },
  {
    titleBn: "সফল ব্যবসার প্রথম ধাপ",
    titleEn: "The First Step of Smart Business",
    bodyBn:
      "ছোট দোকান হোক বা বড় ব্যবসা, প্রতিদিনের ছোট খরচ লিখে রাখাই বড় লাভের মূল রহস্য। যে নিজের হিসাব পরিষ্কার রাখে, সে যেকোনো ঝুঁকি আগে থেকেই বুঝতে পারে।",
    bodyEn:
      "Whether starting small or scaling up, logging every tiny daily expense builds the clarity required for steady profit and confident growth.",
  },
];

const LESSONS = [
  {
    q: "What is the Bengali word for 'Confidence'?",
    options: ["আত্মবিশ্বাস", "অলসতা", "ভয়", "নীরবতা"],
    answer: 0,
  },
  {
    q: "If Revenue = ৳5,000 and Expense = ৳3,200, what is Net Profit?",
    options: ["৳1,500", "৳1,800", "৳2,200", "৳8,200"],
    answer: 1,
  },
  {
    q: "Which breathing pattern quickly calms stress?",
    options: ["Rapid shallow breaths", "Inhale 4s • Hold 4s • Exhale 6s", "Hold breath 30s", "Skip breathing"],
    answer: 1,
  },
];

export default function EntertainmentModal({
  kind,
  character,
  language,
  onSpeak,
  onStopSpeak,
  onClose,
}: EntertainmentModalProps) {
  // Tic-tac-toe state
  const [board, setBoard] = useState<(string | null)[]>(Array(9).fill(null));
  const [score, setScore] = useState(() => loadGameScore(character.id));
  const [winner, setWinner] = useState<string | null>(null);

  // Learn quiz
  const [lessonIdx, setLessonIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);

  // Audio player
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioName, setAudioName] = useState<string>("Select your audio file");
  const [ambientOn, setAmbientOn] = useState(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const oscRef = useRef<OscillatorNode | null>(null);

  // Video player
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoName, setVideoName] = useState<string>("Select your video file");

  // Photo lightbox
  const [lightbox, setLightbox] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      try {
        oscRef.current?.stop();
        void audioCtxRef.current?.close();
      } catch {
        // ignore
      }
    };
  }, [audioUrl, videoUrl]);

  const toggleAmbient = () => {
    if (ambientOn) {
      try {
        oscRef.current?.stop();
        void audioCtxRef.current?.close();
      } catch {
        // ignore
      }
      oscRef.current = null;
      audioCtxRef.current = null;
      setAmbientOn(false);
      return;
    }
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = 174; // gentle soothing tone
    gain.gain.value = 0.04;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    audioCtxRef.current = ctx;
    oscRef.current = osc;
    setAmbientOn(true);
  };

  const playMove = (index: number) => {
    if (board[index] || winner) return;
    const next = [...board];
    next[index] = "X";
    let w = checkWinner(next);
    if (!w) {
      const empties = next.map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0);
      if (empties.length > 0) {
        const aiPick = empties[Math.floor(Math.random() * empties.length)];
        next[aiPick] = "O";
        w = checkWinner(next);
      }
    }
    setBoard(next);
    if (w) {
      setWinner(w);
      const ns = {
        win: score.win + (w === "X" ? 1 : 0),
        loss: score.loss + (w === "O" ? 1 : 0),
        draw: score.draw + (w === "draw" ? 1 : 0),
      };
      setScore(ns);
      saveGameScore(character.id, ns);
    }
  };

  const titles: Record<EntertainmentKind, string> = {
    game: `Play with ${character.name}`,
    learn: "Learning Hub & Quiz",
    songs: "Music & Audio Player",
    story: "Story Reader",
    photo: "Photo Gallery",
    video: "Local Video Player",
  };

  const lesson = LESSONS[lessonIdx];

  return (
    <div className="ui-modal-backdrop" role="dialog" aria-modal="true" aria-label={titles[kind]}>
      <div className="ui-modal-sheet">
        <div className="ui-modal-head">
          <h3 className="ui-modal-title">{titles[kind]}</h3>
          <button
            type="button"
            className="ui-icon-btn"
            onClick={() => {
              onStopSpeak();
              onClose();
            }}
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </div>

        <div className="ui-modal-scroll">
          {kind === "game" && (
            <div className="ui-game-wrap">
              <div className="ui-game-score">
                <span>You (X): {score.win}</span>
                <span>{character.name} (O): {score.loss}</span>
                <span>Draw: {score.draw}</span>
              </div>
              <div className="ui-ttt-grid">
                {board.map((cell, i) => (
                  <button
                    key={i}
                    type="button"
                    className={`ui-ttt-cell ${cell === "X" ? "is-x" : cell === "O" ? "is-o" : ""}`}
                    onClick={() => playMove(i)}
                  >
                    {cell}
                  </button>
                ))}
              </div>
              <p className="ui-muted-note">
                {winner === "X"
                  ? `You beat ${character.name}! 🎉`
                  : winner === "O"
                  ? `${character.name} won this round!`
                  : winner === "draw"
                  ? "It's a draw!"
                  : `Your turn against ${character.name}`}
              </p>
              <button
                type="button"
                className="ui-primary-btn"
                onClick={() => {
                  setBoard(Array(9).fill(null));
                  setWinner(null);
                }}
              >
                <RotateCcw size={14} /> New Round
              </button>
            </div>
          )}

          {kind === "learn" && (
            <div className="ui-settings-section">
              <div className="ui-provider-card" style={{ flexDirection: "column", alignItems: "stretch" }}>
                <strong>
                  Question {lessonIdx + 1} / {LESSONS.length}: {lesson.q}
                </strong>
                <div className="ui-quiz-grid">
                  {lesson.options.map((opt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className={`ui-quiz-btn ${
                        picked !== null
                          ? idx === lesson.answer
                            ? "is-ok"
                            : picked === idx
                            ? "is-err"
                            : ""
                          : ""
                      }`}
                      onClick={() => setPicked(idx)}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="button"
                className="ui-primary-btn"
                onClick={() => {
                  setPicked(null);
                  setLessonIdx((i) => (i + 1) % LESSONS.length);
                }}
              >
                Next Question
              </button>
            </div>
          )}

          {kind === "songs" && (
            <div className="ui-settings-section">
              <p className="ui-muted-note">
                Play your own local audio files (MP3/M4A/WAV) or switch on soothing offline ambient sound.
              </p>
              <div className="ui-profile-actions">
                <label className="ui-primary-btn" style={{ cursor: "pointer" }}>
                  <Upload size={14} /> Pick Local Audio
                  <input
                    type="file"
                    accept="audio/*"
                    hidden
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      if (audioUrl) URL.revokeObjectURL(audioUrl);
                      setAudioUrl(URL.createObjectURL(f));
                      setAudioName(f.name);
                    }}
                  />
                </label>
                <button type="button" className={`ui-chip-btn ${ambientOn ? "is-green" : ""}`} onClick={toggleAmbient}>
                  {ambientOn ? <Pause size={13} /> : <Play size={13} />} Relax Ambient
                </button>
              </div>
              <div className="ui-provider-card" style={{ flexDirection: "column", alignItems: "stretch" }}>
                <strong>{audioName}</strong>
                {audioUrl && <audio controls src={audioUrl} style={{ width: "100%", marginTop: 8 }} />}
              </div>
            </div>
          )}

          {kind === "story" && (
            <div className="ui-provider-list">
              {STORIES.map((s, idx) => (
                <div key={idx} className="ui-provider-card" style={{ flexDirection: "column", alignItems: "stretch" }}>
                  <div className="ui-provider-title">
                    <strong>{language === "BN" ? s.titleBn : s.titleEn}</strong>
                    <button
                      type="button"
                      className="ui-chip-btn"
                      onClick={() => onSpeak(language === "BN" ? s.bodyBn : s.bodyEn)}
                    >
                      <Volume2 size={12} /> Read Aloud
                    </button>
                  </div>
                  <p className="ui-muted-note" style={{ marginTop: 6, lineHeight: 1.5 }}>
                    {language === "BN" ? s.bodyBn : s.bodyEn}
                  </p>
                </div>
              ))}
            </div>
          )}

          {kind === "photo" && (
            <div className="ui-gallery-grid">
              {GALLERY_PHOTOS.map((img) => (
                <button
                  key={img.src}
                  type="button"
                  className="ui-gallery-item"
                  onClick={() => setLightbox(img.src)}
                >
                  <img src={img.src} alt={img.title} referrerPolicy="no-referrer" />
                  <span>{img.title}</span>
                </button>
              ))}
            </div>
          )}

          {kind === "video" && (
            <div className="ui-settings-section">
              <p className="ui-muted-note">
                Select any video file stored on your device to play offline inside the app.
              </p>
              <label className="ui-primary-btn" style={{ cursor: "pointer", width: "fit-content" }}>
                <Upload size={14} /> Choose Local Video
                <input
                  type="file"
                  accept="video/*"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    if (videoUrl) URL.revokeObjectURL(videoUrl);
                    setVideoUrl(URL.createObjectURL(f));
                    setVideoName(f.name);
                  }}
                />
              </label>
              <div className="ui-provider-card" style={{ flexDirection: "column", alignItems: "stretch" }}>
                <strong>{videoName}</strong>
                {videoUrl && (
                  <video controls src={videoUrl} style={{ width: "100%", maxHeight: 280, marginTop: 8, borderRadius: 10 }} />
                )}
              </div>
            </div>
          )}
        </div>

        {lightbox && (
          <div className="ui-lightbox" onClick={() => setLightbox(null)}>
            <img src={lightbox} alt="Preview" referrerPolicy="no-referrer" />
          </div>
        )}
      </div>
    </div>
  );
}
