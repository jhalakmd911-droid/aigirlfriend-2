import type { CharacterId } from "./types";

export interface CharacterVoiceProfile {
  id: CharacterId;
  gender: "female";
  azureBnVoice: string;
  azureEnVoice: string;
  azurePitch: string;
  azureRate: string;
  geminiVoice: string;
  geminiStyle: string;
  elevenLabsStability: number;
  elevenLabsSimilarity: number;
  elevenLabsStyle: number;
  browserPitch: number;
  browserRate: number;
  browserVoiceHints: RegExp;
  label: string;
  bnLabel: string;
}

/**
 * Strict male voice detector used across browser SpeechSynthesis filtering,
 * localStorage sanitization, and server TTS guards so NO male voice is ever played.
 */
export const MALE_VOICE_BLOCKLIST =
  /\b(male|man|boy|masculine|baritone|bass|david|mark|george|daniel|ryan|guy|eric|andrew|steffan|roger|christopher|ravi|hemant|pradeep|bashkar|alex|fred|jorge|aaron|adam|arthur|brian|bruce|charles|chris|diego|edward|enrique|frank|gordon|henry|ian|jacob|james|jason|john|jonathan|joseph|josh|kevin|liam|lucas|luke|martin|matthew|michael|nathan|neil|nicholas|oliver|paul|peter|philip|richard|robert|sam|samuel|scott|sean|simon|stephen|thomas|tim|tom|tony|william|yuri|rishabh|arjun|amit|rohit|vikram|soumya|subrata|tarun|madhur|mohan|sagar|prabhat|valluvar|kunal|rahul|raj|deepak|reed|rocko|eddy|grandpa|albert|ralph|junior|boing|organ|zarvox|trinoids|deranged|hysterical|whisper|bad news|good news|bahh|bells|bubbles|cellos|jester|superstar|wobble)\b/i;

export const KNOWN_FEMALE_VOICE_HINTS =
  /\b(female|woman|girl|nabanita|tanisha|tanishaa|swara|neerja|jenny|aria|amber|sara|michelle|ava|emma|zira|samantha|victoria|karen|tessa|moira|serena|sonia|natasha|libby|ana|allison|amelie|audrey|catherine|chloe|claire|ellen|fiona|grace|hannah|helena|isabella|joanna|julia|kendra|kimberly|laura|leah|linda|lisa|lucy|marta|maya|melissa|monica|natalie|nina|nora|olivia|paula|rachel|rebecca|rosa|salli|sarah|sofia|susan|sylvia|tara|tina|veena|lekha|priya|shruti|kavya|ananya|meera|divya|kore|zephyr|callirrhoe|leda|aoede|shelley|sandy|flo|grandma|kathy)\b/i;

export function isMaleVoiceName(name: string): boolean {
  if (!name) return false;
  // Special case: "Female" contains "male" as a substring only without word boundary;
  // \b prevents matching "female", and this extra guard keeps it crystal clear.
  const normalized = name.toLowerCase();
  if (normalized.includes("female")) return false;
  return MALE_VOICE_BLOCKLIST.test(name);
}

export function isKnownFemaleVoiceName(name: string): boolean {
  if (!name || isMaleVoiceName(name)) return false;
  return KNOWN_FEMALE_VOICE_HINTS.test(name);
}

export function clampNaturalSpeechRate(rate: number | undefined, fallback: number): number {
  if (typeof rate !== "number" || Number.isNaN(rate)) return fallback;
  return Math.min(1.0, Math.max(0.9, Number(rate.toFixed(2))));
}

export function clampFemininePitch(pitch: number | undefined, fallback: number): number {
  if (typeof pitch !== "number" || Number.isNaN(pitch)) return fallback;
  return Math.min(1.3, Math.max(0.98, Number(pitch.toFixed(2))));
}

export const CHARACTER_VOICE_PROFILES: Record<CharacterId, CharacterVoiceProfile> = {
  lily: {
    id: "lily",
    gender: "female",
    azureBnVoice: "bn-BD-NabanitaNeural",
    azureEnVoice: "en-US-JennyNeural",
    azurePitch: "+2%",
    azureRate: "-6%",
    geminiVoice: "Kore", // Verified female
    geminiStyle:
      "Warm, calm, mature, soothing, caring motherly female voice with gentle smile and steady patience. NATURAL FEMALE VOICE ONLY, never male, never robotic. Speak at a natural calm pace (0.94x).",
    elevenLabsStability: 0.62,
    elevenLabsSimilarity: 0.8,
    elevenLabsStyle: 0.35,
    browserPitch: 1.02,
    browserRate: 0.94,
    browserVoiceHints: /jenny|zira|samantha|victoria|nabanita|google\s*বাংলা|female/i,
    label: "Calm Mature Female",
    bnLabel: "স্নিগ্ধ ও শান্ত নারী কণ্ঠ",
  },
  emma: {
    id: "emma",
    gender: "female",
    azureBnVoice: "bn-IN-TanishaaNeural",
    azureEnVoice: "en-US-AriaNeural",
    azurePitch: "+6%",
    azureRate: "-7%",
    geminiVoice: "Zephyr", // Verified female
    geminiStyle:
      "Sweet, romantic, affectionate, soft, tender female voice full of warmth, gentle laughter, and loving care. NATURAL FEMALE VOICE ONLY, never male, never robotic. Speak softly at a natural pace (0.93x).",
    elevenLabsStability: 0.48,
    elevenLabsSimilarity: 0.82,
    elevenLabsStyle: 0.6,
    browserPitch: 1.12,
    browserRate: 0.93,
    browserVoiceHints: /aria|emma|ava|karen|samantha|tanishaa|tanisha|female/i,
    label: "Sweet Romantic Female",
    bnLabel: "মিষ্টি ও রোমান্টিক নারী কণ্ঠ",
  },
  jan: {
    id: "jan",
    gender: "female",
    azureBnVoice: "bn-BD-NabanitaNeural",
    azureEnVoice: "en-US-AmberNeural",
    azurePitch: "+7%",
    azureRate: "0%",
    geminiVoice: "Callirrhoe", // Verified female
    geminiStyle:
      "Playful, bubbly, lively, smiling, cheeky female voice with cute energy and playful teasing warmth. NATURAL FEMALE VOICE ONLY, never male, never robotic. Speak briskly yet naturally (1.0x).",
    elevenLabsStability: 0.45,
    elevenLabsSimilarity: 0.78,
    elevenLabsStyle: 0.68,
    browserPitch: 1.1,
    browserRate: 1.0,
    browserVoiceHints: /amber|ana|samantha|tessa|nabanita|google\s*বাংলা|female/i,
    label: "Playful Lively Female",
    bnLabel: "খুনসুটি ও প্রাণবন্ত নারী কণ্ঠ",
  },
  jin: {
    id: "jin",
    gender: "female",
    azureBnVoice: "bn-IN-TanishaaNeural",
    azureEnVoice: "en-US-SaraNeural",
    azurePitch: "+4%",
    azureRate: "-8%",
    geminiVoice: "Leda", // Verified female
    geminiStyle:
      "Soulful, melodic, poetic, tender, deeply emotional female voice like a soft late-night song. NATURAL FEMALE VOICE ONLY, never male, never robotic. Speak gently at a natural pace (0.92x).",
    elevenLabsStability: 0.52,
    elevenLabsSimilarity: 0.84,
    elevenLabsStyle: 0.55,
    browserPitch: 1.06,
    browserRate: 0.92,
    browserVoiceHints: /sara|sonia|natasha|tessa|tanishaa|tanisha|female/i,
    label: "Melodic Soulful Female",
    bnLabel: "সঙ্গীতময় ও আবেগী নারী কণ্ঠ",
  },
  maya: {
    id: "maya",
    gender: "female",
    azureBnVoice: "bn-BD-NabanitaNeural",
    azureEnVoice: "en-US-MichelleNeural",
    azurePitch: "+1%",
    azureRate: "-10%",
    geminiVoice: "Aoede", // Verified female
    geminiStyle:
      "Calm, velvety, mysterious, deeply intelligent, soothing female voice with quiet emotional depth and reassuring warmth. NATURAL FEMALE VOICE ONLY, never male, never robotic. Speak smoothly at a slow natural pace (0.90x).",
    elevenLabsStability: 0.66,
    elevenLabsSimilarity: 0.82,
    elevenLabsStyle: 0.4,
    browserPitch: 1.0,
    browserRate: 0.9,
    browserVoiceHints: /michelle|libby|moira|serena|nabanita|google\s*বাংলা|female/i,
    label: "Calm Mysterious Female",
    bnLabel: "শান্ত ও রহস্যময়ী নারী কণ্ঠ",
  },
};

export function getAzureEmotionStyle(emotionId: string): string {
  switch (emotionId) {
    case "love":
    case "kiss":
      return "affectionate";
    case "smile":
      return "cheerful";
    case "cry":
      return "empathetic";
    case "angry":
    case "grumpy":
      return "serious";
    default:
      return "chat";
  }
}

export function getVoiceProfile(id: CharacterId): CharacterVoiceProfile {
  return CHARACTER_VOICE_PROFILES[id] ?? CHARACTER_VOICE_PROFILES.maya;
}
