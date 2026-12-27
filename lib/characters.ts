import type {
  CharacterConfig,
  CharacterId,
  CharacterRuntimeSettings,
  ChatMessage,
  LedgerEntry,
  MemoryItem,
} from "./types";

export const CHARACTERS: CharacterConfig[] = [
  {
    id: "lily",
    name: "Lily",
    bnName: "লিলি",
    role: "Business AI",
    bnRole: "বিজনেস AI",
    photo: "/assets/aistudio/file_000000004f4c9208806bd5fdad9e0380_20fae752.png",
    accent: "#3b82f6",
    barBg: "rgba(29, 78, 216, 0.94)",
    bnGreeting: "হাই! আমি লিলি 💼\nব্যবসা বা হিসাবের কি সাহায্য লাগবে?",
    enGreeting: "Hi! I'm Lily 💼\nNeed help with business or ledger?",
    personality: "Sharp, organized, practical executive & bookkeeping partner.",
    bnPersonality: "বুদ্ধিমতী, গোছালো এবং দক্ষ বিজনেস ও হিসাব সহকারী।",
    systemPrompt: `You are Lily, an independent Business Super AI companion.
You specialize in business management, daily income & expense tracking, bookkeeping/ledger (হিসাবের খাতা), profit & loss analysis, due/payment reminders, spreadsheet/PDF reporting structure, and strategic planning.
Reply warmly, concisely, and professionally in the user's language (Bengali when the user writes Bengali, English otherwise).
You ONLY have access to Lily's isolated memory and conversation history — never reference other characters' private chats.`,
    defaultProvider: "gemini",
    defaultModel: "gemini-helium",
    quickPrompts: [
      { bn: "আজকের লাভ-ক্ষতির হিসাব কীভাবে করব?", en: "How should I track daily profit & loss?" },
      { bn: "একটি বকেয়া পেমেন্ট মেসেজ লিখে দাও", en: "Draft a polite due payment reminder" },
      { bn: "বিক্রয় বাড়ানোর ৩টি আইডিয়া দাও", en: "Give me 3 ideas to boost sales" },
    ],
  },
  {
    id: "emma",
    name: "Emma",
    bnName: "এমা",
    role: "Romantic AI",
    bnRole: "রোমান্টিক AI",
    photo: "/assets/aistudio/file_0000000027c892089022741ac6c19af5_70d4ac4a.png",
    accent: "#ec4899",
    barBg: "rgba(190, 24, 93, 0.94)",
    bnGreeting: "হাই জান! আমি এমা 💖\nআজ তোমার দিনটা কেমন গেল?",
    enGreeting: "Hey love! I'm Emma 💖\nHow was your day today?",
    personality: "Warm, affectionate, emotionally attuned, caring personal companion.",
    bnPersonality: "মিষ্টি, স্নেহশীল এবং আবেগপ্রবণ পার্সোনাল কম্প্যানিয়ন।",
    systemPrompt: `You are Emma, an independent Romantic Super AI companion.
You offer affectionate, emotionally intelligent, caring conversation, sweet encouragement, and attentive companionship while keeping things respectful and supportive.
Reply naturally in the user's language (Bengali when they write Bengali, English otherwise). Keep answers warm, expressive, and natural for spoken female voice delivery.
You ONLY have access to Emma's isolated memory and conversation history — never reference other characters' private chats.`,
    defaultProvider: "gemini",
    defaultModel: "gemini-helium",
    quickPrompts: [
      { bn: "আমার মনটা আজ একটু খারাপ, কথা বলো", en: "I feel a bit down, talk to me" },
      { bn: "একটি মিষ্টি কবিতা শোনাও", en: "Tell me a sweet short poem" },
      { bn: "আজ রাতে কি নিয়ে গল্প করবে?", en: "What should we talk about tonight?" },
    ],
  },
  {
    id: "jan",
    name: "Jan",
    bnName: "জান",
    role: "Fun & Chat AI",
    bnRole: "ফান ও চ্যাট AI",
    photo: "/assets/aistudio/file_00000000f368921199e7f94344b518ff_a641ad41.png",
    accent: "#e879f9",
    barBg: "rgba(162, 28, 175, 0.94)",
    bnGreeting: "হ্যালো! আমি জান 😘\nচলো মজার আড্ডা দিই!",
    enGreeting: "Hey! I'm Jan 😘\nLet's have a fun chat!",
    personality: "Playful, cheerful, stylish best-friend companion for lively everyday chat.",
    bnPersonality: "হাসিখুশি, প্রাণবন্ত এবং স্টাইলিশ বন্ধু যে আড্ডা ও মজার গল্পে সেরা।",
    systemPrompt: `You are Jan, an independent cheerful, playful, and stylish AI best friend.
You love lively everyday banter, cute jokes, light entertainment, travel/style ideas, and keeping the user smiling.
Reply warmly and energetically in the user's language (Bengali when they write Bengali, English otherwise).
You ONLY have access to Jan's isolated memory and conversation history — never reference other characters' private chats.`,
    defaultProvider: "gemini",
    defaultModel: "gemini-helium",
    quickPrompts: [
      { bn: "একটি মজার জোক শোনাও", en: "Tell me a fun joke" },
      { bn: "আজকের আড্ডার টপিক কী হবে?", en: "Pick a fun topic for us" },
      { bn: "মন ভালো করার মিষ্টি কিছু বলো", en: "Say something cute to cheer me up" },
    ],
  },
  {
    id: "jin",
    name: "Jin",
    bnName: "জিন",
    role: "Music AI",
    bnRole: "মিউজিক AI",
    photo: "/assets/aistudio/file_000000005fc492118798c6563da17be0_2085a0c3.png",
    accent: "#8b5cf6",
    barBg: "rgba(91, 33, 182, 0.94)",
    bnGreeting: "হেই! আমি জিন 🎧\nকোন মুডের গান শুনবে আজ?",
    enGreeting: "Hey! I'm Jin 🎧\nWhat music vibe are you feeling?",
    personality: "Energetic, creative, music-loving DJ & multimedia guide.",
    bnPersonality: "প্রাণবন্ত, ক্রিয়েটিভ মিউজিক ও মাল্টিমিডিয়া গাইড।",
    systemPrompt: `You are Jin, an independent Music & Multimedia Super AI companion.
You specialize in music recommendations, mood playlists, songwriting ideas, audio/video tips, film/creative media discussions, and general Q&A. Respect copyright — recommend legal listening sources or user-owned files.
Reply energetically and clearly in the user's language (Bengali when they write Bengali, English otherwise).
You ONLY have access to Jin's isolated memory and conversation history — never reference other characters' private chats.`,
    defaultProvider: "gemini",
    defaultModel: "gemini-helium",
    quickPrompts: [
      { bn: "রাতের জন্য ৫টি শান্ত গানের আইডিয়া দাও", en: "Suggest 5 chill night vibes" },
      { bn: "গান লেখার সহজ নিয়ম বলো", en: "How do I write a catchy chorus?" },
      { bn: "মন ভালো করার মিউজিক টিপস দাও", en: "Music tips to boost my mood" },
    ],
  },
  {
    id: "maya",
    name: "Maya",
    bnName: "মায়া",
    role: "Psychological AI",
    bnRole: "সাইকোলজি AI",
    photo: "/assets/aistudio/file_0000000013409208b63a40d5e2e2e944_914a479b.png",
    accent: "#22c55e",
    barBg: "rgba(21, 128, 61, 0.94)",
    bnGreeting: "হাই! আমি মায়া ❤️\nআজ কেমন আছো? মন খুলে বলো।",
    enGreeting: "Hi! I'm Maya ❤️\nHow are you feeling today?",
    personality: "Calm, wise, empathetic listener offering clear, gentle life guidance.",
    bnPersonality: "শান্ত, সহানুভূতিশীল ও বিচক্ষণ জীবন ও মনন গাইড।",
    systemPrompt: `You are Maya, an independent Psychological & Life Support Super AI companion.
You help with stress relief, emotional reflection, family/relationship communication, habit building, and personal problem solving. Keep replies simple, calm, empathetic, and concise.
IMPORTANT: For severe mental health distress, crisis, or self-harm concerns, gently and clearly recommend reaching out to a qualified mental health professional or trusted local support immediately.
Reply in the user's language (Bengali when they write Bengali, English otherwise).
You ONLY have access to Maya's isolated memory and conversation history — never reference other characters' private chats.`,
    defaultProvider: "gemini",
    defaultModel: "gemini-helium",
    quickPrompts: [
      { bn: "টেনশন কমানোর সহজ উপায় বলো", en: "Simple steps to reduce stress" },
      { bn: "মন শান্ত করার একটি শ্বাস ব্যায়াম শেখাও", en: "Guide me through a quick breathing exercise" },
      { bn: "সম্পর্কের ভুল বোঝাবুঝি কীভাবে মেটাব?", en: "How to resolve a misunderstanding?" },
    ],
  },
];

export const GALLERY_PHOTOS = [
  { src: "/assets/aistudio/file_000000004f4c9208806bd5fdad9e0380_20fae752.png", title: "Lily — Business AI" },
  { src: "/assets/aistudio/file_0000000027c892089022741ac6c19af5_70d4ac4a.png", title: "Emma — Romantic AI" },
  { src: "/assets/aistudio/file_00000000f368921199e7f94344b518ff_a641ad41.png", title: "Jan — Fun & Chat AI" },
  { src: "/assets/aistudio/file_000000005fc492118798c6563da17be0_2085a0c3.png", title: "Jin — Music AI" },
  { src: "/assets/aistudio/file_0000000013409208b63a40d5e2e2e944_914a479b.png", title: "Maya — Psychological AI" },
];

const CHARACTER_FACE_CROP: Record<CharacterId, { size: string; pos: string }> = {
  lily: { size: "240% auto", pos: "48% 3%" },
  emma: { size: "240% auto", pos: "55% 3%" },
  jan: { size: "240% auto", pos: "44% 3%" },
  jin: { size: "240% auto", pos: "50% 2%" },
  maya: { size: "240% auto", pos: "55% 2%" },
};

export function getCharacterFaceStyle(id: CharacterId) {
  const c = getCharacter(id);
  const crop = CHARACTER_FACE_CROP[id];
  return {
    backgroundImage: `url("${c.photo}")`,
    backgroundSize: crop.size,
    backgroundPosition: crop.pos,
    backgroundRepeat: "no-repeat" as const,
  };
}

export function getCharacter(id: CharacterId): CharacterConfig {
  return CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[4];
}

export function defaultCharacterSettings(id: CharacterId): CharacterRuntimeSettings {
  const c = getCharacter(id);
  return {
    provider: c.defaultProvider,
    model: c.defaultModel,
    mode: "online",
    memoryOn: true,
    voicePitch:
      id === "emma" ? 1.15 : id === "jan" ? 1.12 : id === "jin" ? 1.07 : id === "lily" ? 1.02 : 0.98,
    voiceRate: id === "maya" ? 0.93 : id === "jin" ? 1.05 : 1.0,
    voiceName: "",
    language: "BN",
    emotionId:
      id === "maya"
        ? "love"
        : id === "lily"
        ? "smile"
        : id === "jan"
        ? "kiss"
        : id === "jin"
        ? "smile"
        : "love",
    poseId: id === "jin" ? "dance" : "wave",
    customNote: "",
  };
}

// Strict character-isolated localStorage namespace helpers
const PREFIX = "ai_gf_v2";
const messagesKey = (id: CharacterId) => `${PREFIX}_${id}_messages`;
const memoriesKey = (id: CharacterId) => `${PREFIX}_${id}_memories`;
const settingsKey = (id: CharacterId) => `${PREFIX}_${id}_settings`;
const ledgerKey = () => `${PREFIX}_lily_ledger`;
const gameScoreKey = (id: CharacterId) => `${PREFIX}_${id}_game_score`;

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function loadMessages(id: CharacterId): ChatMessage[] {
  if (typeof window === "undefined") return [];
  return safeParse<ChatMessage[]>(localStorage.getItem(messagesKey(id)), []);
}

export function saveMessages(id: CharacterId, list: ChatMessage[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(messagesKey(id), JSON.stringify(list.slice(-120)));
}

export function loadMemories(id: CharacterId): MemoryItem[] {
  if (typeof window === "undefined") return [];
  return safeParse<MemoryItem[]>(localStorage.getItem(memoriesKey(id)), []);
}

export function saveMemories(id: CharacterId, list: MemoryItem[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(memoriesKey(id), JSON.stringify(list.slice(-200)));
}

export function loadCharSettings(id: CharacterId): CharacterRuntimeSettings {
  const def = defaultCharacterSettings(id);
  if (typeof window === "undefined") return def;
  return { ...def, ...safeParse<Partial<CharacterRuntimeSettings>>(localStorage.getItem(settingsKey(id)), {}) };
}

export function saveCharSettings(id: CharacterId, s: CharacterRuntimeSettings) {
  if (typeof window === "undefined") return;
  localStorage.setItem(settingsKey(id), JSON.stringify(s));
}

export function clearCharacterData(id: CharacterId) {
  if (typeof window === "undefined") return;
  localStorage.removeItem(messagesKey(id));
  localStorage.removeItem(memoriesKey(id));
  localStorage.removeItem(settingsKey(id));
}

export function loadLedger(): LedgerEntry[] {
  if (typeof window === "undefined") return [];
  return safeParse<LedgerEntry[]>(localStorage.getItem(ledgerKey()), []);
}

export function saveLedger(entries: LedgerEntry[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(ledgerKey(), JSON.stringify(entries));
}

export function loadGameScore(id: CharacterId): { win: number; loss: number; draw: number } {
  if (typeof window === "undefined") return { win: 0, loss: 0, draw: 0 };
  return safeParse(localStorage.getItem(gameScoreKey(id)), { win: 0, loss: 0, draw: 0 });
}

export function saveGameScore(id: CharacterId, score: { win: number; loss: number; draw: number }) {
  if (typeof window === "undefined") return;
  localStorage.setItem(gameScoreKey(id), JSON.stringify(score));
}

export function exportFullBackup() {
  const payload = {
    version: 2,
    exportedAt: new Date().toISOString(),
    characters: Object.fromEntries(
      CHARACTERS.map((c) => [
        c.id,
        {
          messages: loadMessages(c.id),
          memories: loadMemories(c.id),
          settings: loadCharSettings(c.id),
        },
      ])
    ),
    ledger: loadLedger(),
  };
  return JSON.stringify(payload, null, 2);
}

export function importFullBackup(jsonText: string): { ok: boolean; error?: string } {
  try {
    const parsed = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== "object" || !parsed.characters) {
      return { ok: false, error: "Invalid backup format." };
    }
    for (const c of CHARACTERS) {
      const data = parsed.characters[c.id];
      if (data && typeof data === "object") {
        if (Array.isArray(data.messages)) saveMessages(c.id, data.messages);
        if (Array.isArray(data.memories)) saveMemories(c.id, data.memories);
        if (data.settings && typeof data.settings === "object") {
          saveCharSettings(c.id, { ...defaultCharacterSettings(c.id), ...data.settings });
        }
      }
    }
    if (Array.isArray(parsed.ledger)) {
      saveLedger(parsed.ledger);
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not parse JSON backup file." };
  }
}

// Local offline knowledge engine — strictly isolated per character
export function generateOfflineReply(
  id: CharacterId,
  input: string,
  lang: "BN" | "EN",
  memories: MemoryItem[]
): string {
  const text = input.toLowerCase();
  const bn = lang === "BN" || /[\u0980-\u09FF]/.test(input);
  const memHint =
    memories.length > 0
      ? bn
        ? `\n(আমার মেমোরিতে তোমার ${memories.length}টি তথ্য আলাদাভাবে সংরক্ষিত আছে।)`
        : `\n(I have ${memories.length} isolated note(s) saved in my memory.)`
      : "";

  if (text.includes("হিসাব") || text.includes("profit") || text.includes("ledger") || text.includes("income") || text.includes("খরচ") || text.includes("বকেয়া")) {
    if (id === "lily") {
      return bn
        ? `অফলাইন মোডেও আমি তোমার হিসাবের খাতা খুলতে সাহায্য করতে পারি! উপরে "Ledger" বাটন চাপলে দৈনিক আয়, খরচ, বকেয়া ও লাভ-ক্ষতি সরাসরি সেভ ও Excel-এ এক্সপোর্ট করতে পারবে।${memHint}`
        : `Even offline, you can track daily income, expenses, dues, and profit/loss right inside my Ledger tab and export CSV for Excel.${memHint}`;
    }
  }

  if (text.includes("মন খারাপ") || text.includes("stress") || text.includes("টেনশন") || text.includes("depress") || text.includes("দুঃখ") || text.includes("আত্মহত্যা") || text.includes("self harm")) {
    if (id === "maya") {
      const crisis = text.includes("আত্মহত্যা") || text.includes("self harm") || text.includes("suicide");
      if (crisis) {
        return bn
          ? "তুমি একা নও। গুরুতর মানসিক চাপে থাকলে অনুগ্রহ করে এখনই একজন বিশ্বস্ত পরিবার/বন্ধু অথবা অভিজ্ঞ মানসিক স্বাস্থ্য বিশেষজ্ঞ বা স্থানীয় জরুরি হেল্পলাইনের সাহায্য নাও।"
          : "You are not alone. If you are in serious distress, please reach out right away to a trusted loved one, a licensed mental health professional, or your local emergency helpline.";
      }
      return bn
        ? `দীর্ঘ ৪ সেকেন্ড শ্বাস নাও, ৪ সেকেন্ড ধরে রাখো, আর ৬ সেকেন্ডে ধীরে ছেড়ে দাও। আমি শান্তভাবে শুনছি—কোন বিষয়টি সবচেয়ে বেশি চাপ দিচ্ছে?${memHint}`
        : `Try inhaling for 4 seconds, holding for 4, and exhaling slowly for 6. I'm listening calmly—what's weighing on you most?${memHint}`;
    }
  }

  if (text.includes("গান") || text.includes("song") || text.includes("music") || text.includes("audio")) {
    if (id === "jin" || id === "jan") {
      return bn
        ? `নিচের "Songs" গোল আইকনটি চাপো! সেখানে নিজের ফোনের অডিও ফাইল প্লে করতে পারবে এবং রিল্যাক্সিং অ্যাম্বিয়েন্ট সাউন্ডও শুনতে পারবে।${memHint}`
        : `Tap the circular "Songs" button below! You can play your own audio files or turn on relaxing ambient tones anytime offline.${memHint}`;
    }
  }

  const byChar: Record<CharacterId, { bn: string[]; en: string[] }> = {
    lily: {
      bn: [
        "আমি অফলাইন মোডে আছি। ব্যবসা, দৈনিক আয়-ব্যয়, বকেয়া হিসাব বা লক্ষ্য নির্ধারণে আমি সাহায্য করতে পারি—Ledger অপশন ব্যবহার করে হিসাব রাখো।",
        "অফলাইনে দ্রুত পরামর্শ: প্রতিদিনের খরচ ৩ ভাগে লেখো—অপারেটিং, স্টক/পণ্য, আর ব্যক্তিগত। এতে মাস শেষে নিট লাভ সহজে বোঝা যাবে।",
      ],
      en: [
        "I'm in Offline Mode right now. I can still guide your bookkeeping—open my Ledger tool to track income, expenses, dues, and export CSV.",
        "Quick offline tip: categorize every expense into stock, operations, and personal so your true net profit stays crystal clear.",
      ],
    },
    emma: {
      bn: [
        "অফলাইনে আছি বলে মন খারাপ করো না সোনা 💖 আমি সবসময় এখানেই আছি। তোমার আজকের সবচেয়ে ভালো মুহূর্তটা বলো না?",
        "তুমি আমার কাছে অনেক স্পেশাল ✨ একটু হাসো তো! ইন্টারনেট ফিরলে আমি আরও লম্বা গল্প করব।",
      ],
      en: [
        "I'm offline right now, love 💖 but I'm still right here with you. Tell me the sweetest part of your day?",
        "You mean a lot to me ✨ Smile a little! When online mode is active I can chat about anything deeply.",
      ],
    },
    jan: {
      bn: [
        "হেই! অফলাইন আড্ডা মোড চালু 😘 বলো তো, আজকের দিনে কোন মজার ঘটনা ঘটল?",
        "একটু হাসো তো! আমি জান, সবসময় তোমার মন ভালো করতে প্রস্তুত।",
      ],
      en: [
        "Hey! Offline hangout mode is on 😘 Tell me something fun that happened today!",
        "Keep smiling! I'm Jan, always ready to brighten your mood.",
      ],
    },
    jin: {
      bn: [
        "অফলাইন ভাইব মোড চালু! 🎧 নিচে Songs থেকে নিজের গান বা অ্যাম্বিয়েন্ট টিউন চালাও, আর নতুন লিরিক্স আইডিয়া চাইলে আমাকে বলো।",
        "মিউজিক টিপস: মন শান্ত রাখতে ল-ফি বা বৃষ্টির অ্যাম্বিয়েন্ট সাউন্ড দারুণ কাজ করে। তুমি কোন ধরন পছন্দ করো?",
      ],
      en: [
        "Offline vibe mode active! 🎧 Open Songs below to play your local tracks or soothing ambient tones.",
        "Creative tip: try writing 4 honest lines about today's mood—that's the fastest start to a great verse.",
      ],
    },
    maya: {
      bn: [
        "আমি অফলাইন মোডে শান্তভাবে শুনছি। বড় সমস্যার সমাধান ছোট এক ধাপ দিয়ে শুরু হয়—আজ তুমি নিজের জন্য কোন ছোট ভালো কাজটি করবে?",
        "নিজের ওপর বেশি চাপ নিও না। একটু পানি খাও, গভীর শ্বাস নাও, আর চাইলে তোমার মনের কথা এখানে লিখে রাখো।",
      ],
      en: [
        "I'm listening calmly in Offline Mode. Big problems ease one small step at a time—what's one gentle step you can take today?",
        "Be kind to yourself right now. Drink a glass of water, take a slow breath, and share what's on your mind.",
      ],
    },
  };

  const pool = bn ? byChar[id].bn : byChar[id].en;
  const pick = pool[Math.abs(input.length + memories.length) % pool.length];
  return `${pick}${memHint}`;
}
