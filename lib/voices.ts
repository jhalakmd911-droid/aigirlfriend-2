import type { AppLanguage, CharacterId } from "./types";

export interface CharacterVoiceProfile {
  id: CharacterId;
  gender: "female";
  azureBnVoice: string;
  azureEnVoice: string;
  azureArVoice: string;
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
  /(?:^|[^a-z])(male|man|boy|masculine|baritone|bass|purush|david|mark|george|daniel|ryan|guy|eric|andrew|steffan|roger|christopher|ravi|hemant|pradeep|bashkar|alex|fred|jorge|aaron|adam|arthur|brian|bruce|charles|chris|diego|edward|enrique|frank|gordon|henry|ian|jacob|james|jason|john|jonathan|joseph|josh|kevin|liam|lucas|luke|martin|matthew|michael|nathan|neil|nicholas|oliver|paul|peter|philip|richard|robert|sam|samuel|scott|sean|simon|stephen|thomas|tim|tom|tony|william|yuri|rishabh|arjun|amit|rohit|vikram|soumya|subrata|tarun|madhur|mohan|sagar|prabhat|valluvar|kunal|rahul|raj|deepak|rohan|sumit|akash|anirban|sourav|arup|tanmoy|subho|koushik|bishal|bikash|abhishek|prashant|ankit|harish|mahesh|rajesh|suresh|ramesh|dinesh|ganesh|vijay|sanjay|manoj|vinod|anil|sunil|varun|kabir|neeraj|ashok|mukesh|rakesh|nitin|sachin|gaurav|pankaj|vivek|naveen|shakir|hamed|tarik|hamdan|ramy|fahed|bassel|omar|tamer|maged|maged|naayf|majed|reed|rocko|eddy|grandpa|albert|ralph|junior|boing|organ|zarvox|trinoids|deranged|hysterical|whisper|bad news|good news|bahh|bells|bubbles|cellos|jester|superstar|wobble)(?=neural|multilingual|online|hd|[^a-z]|$)|(?:^|[-_])(bnm|him|iom|iol|rjs|tpd|gbd|gbb|gbe|end|ene|tam|tem|gom|ind|arm)(?:[-_]|$)|(?:wavenet|standard|neural2)-(?:b|d|g|i|j)\b/i;

export const KNOWN_FEMALE_VOICE_HINTS =
  /(?:^|[^a-z])(female|woman|girl|nari|mahila|nabanita|tanisha|tanishaa|swara|neerja|jenny|aria|amber|sara|michelle|ava|emma|zira|samantha|victoria|karen|tessa|moira|serena|sonia|natasha|libby|ana|allison|amelie|audrey|catherine|chloe|claire|ellen|fiona|grace|hannah|helena|isabella|joanna|julia|kendra|kimberly|laura|leah|linda|lisa|lucy|marta|maya|melissa|monica|natalie|nina|nora|olivia|paula|rachel|rebecca|rosa|salli|sarah|sofia|susan|sylvia|tara|tina|veena|lekha|priya|shruti|kavya|ananya|meera|divya|salma|zariyah|layla|fatima|noura|amal|rana|samira|zahra|yasmin|mariam|reem|hana|sana|laila|kore|zephyr|callirrhoe|leda|aoede|shelley|sandy|flo|grandma|kathy)(?=neural|multilingual|online|hd|[^a-z]|$)|(?:^|[-_])(bnf|bna|hif|sfg|iob|tpc|gba|fis|ena|enc|haf|hia|gbf|taf|tef|gof|inf|arf|ara)(?:[-_]|$)|(?:wavenet|standard|neural2)-(?:a|c|e|f|h)\b/i;

export function isMaleVoiceName(name: string): boolean {
  if (!name) return false;
  const normalized = name.toLowerCase();
  if (normalized.includes("female")) return false;
  return MALE_VOICE_BLOCKLIST.test(name);
}

export function isKnownFemaleVoiceName(name: string): boolean {
  if (!name || isMaleVoiceName(name)) return false;
  return KNOWN_FEMALE_VOICE_HINTS.test(name);
}

export function isNeutralBanglaVoiceName(name: string): boolean {
  if (!name || isMaleVoiceName(name) || isKnownFemaleVoiceName(name)) return false;
  return /google\s*বাংলা|bengali|bangla|\bbn[-_]/i.test(name);
}

export function clampNaturalSpeechRate(rate: number | undefined, fallback: number): number {
  if (typeof rate !== "number" || Number.isNaN(rate)) return fallback;
  return Math.min(1.0, Math.max(0.9, Number(rate.toFixed(2))));
}

export function clampFemininePitch(pitch: number | undefined, fallback: number): number {
  if (typeof pitch !== "number" || Number.isNaN(pitch)) return fallback;
  return Math.min(1.3, Math.max(1.04, Number(pitch.toFixed(2))));
}

/**
 * Clean emojis, markdown formatting, and URLs before TTS synthesis so
 * Bengali/English female voices read smoothly with natural pauses.
 */
export function sanitizeTextForSpeech(text: string): string {
  return String(text || "")
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/[*_`~#<>]/g, "")
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export const CHARACTER_VOICE_PROFILES: Record<CharacterId, CharacterVoiceProfile> = {
  lily: {
    id: "lily",
    gender: "female",
    azureBnVoice: "bn-BD-NabanitaNeural",
    azureEnVoice: "en-US-JennyNeural",
    azureArVoice: "ar-EG-SalmaNeural",
    azurePitch: "+2%",
    azureRate: "-6%",
    geminiVoice: "Kore", // Verified female
    geminiStyle:
      "Elegant, velvety, mature, softly alluring and deeply caring close-mic female voice with gentle breathy warmth, subtle pauses, and a knowing smile. Natural headphone intimacy, smooth emotional flow. NATURAL FEMALE VOICE ONLY, never male, never robotic. Speak at a calm poised pace (0.94x).",
    elevenLabsStability: 0.58,
    elevenLabsSimilarity: 0.82,
    elevenLabsStyle: 0.45,
    browserPitch: 1.02,
    browserRate: 0.94,
    browserVoiceHints: /jenny|zira|samantha|victoria|nabanita|google\s*বাংলা|female/i,
    label: "Mature Alluring Female",
    bnLabel: "পরিণত ও স্নিগ্ধ আকর্ষণীয় নারী কণ্ঠ",
  },
  emma: {
    id: "emma",
    gender: "female",
    azureBnVoice: "bn-BD-NabanitaNeural",
    azureEnVoice: "en-US-AriaNeural",
    azureArVoice: "ar-SA-ZariyahNeural",
    azurePitch: "+6%",
    azureRate: "-6%",
    geminiVoice: "Zephyr", // Verified female
    geminiStyle:
      "Sweet, cute, deeply romantic, silky and affectionate close-mic female voice with shy soft laughter, tender whisper-warm phrasing, and natural loving pauses. Ideal for intimate headphone listening. NATURAL FEMALE VOICE ONLY, never male, never robotic. Speak softly at a warm pace (0.93x).",
    elevenLabsStability: 0.44,
    elevenLabsSimilarity: 0.84,
    elevenLabsStyle: 0.65,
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
    azureArVoice: "ar-LB-LaylaNeural",
    azurePitch: "+7%",
    azureRate: "0%",
    geminiVoice: "Callirrhoe", // Verified female
    geminiStyle:
      "Playful, cheeky, bold, lively and flirtatiously smiling close-mic female voice with teasing giggles, sparkling confidence, and spontaneous expressive pauses. NATURAL FEMALE VOICE ONLY, never male, never robotic. Speak lively yet naturally (1.0x).",
    elevenLabsStability: 0.42,
    elevenLabsSimilarity: 0.8,
    elevenLabsStyle: 0.72,
    browserPitch: 1.1,
    browserRate: 1.0,
    browserVoiceHints: /amber|ana|samantha|tessa|nabanita|google\s*বাংলা|female/i,
    label: "Bold Playful Female",
    bnLabel: "দুষ্টু, খুনসুটি ও চঞ্চল নারী কণ্ঠ",
  },
  jin: {
    id: "jin",
    gender: "female",
    azureBnVoice: "bn-BD-NabanitaNeural",
    azureEnVoice: "en-US-SaraNeural",
    azureArVoice: "ar-AE-FatimaNeural",
    azurePitch: "+4%",
    azureRate: "-8%",
    geminiVoice: "Leda", // Verified female
    geminiStyle:
      "Dreamy, melodic, deeply emotional and softly mysterious close-mic female voice with hushed whisper-like tenderness, poetic pauses, and quiet late-night warmth. NATURAL FEMALE VOICE ONLY, never male, never robotic. Speak gently at a soulful pace (0.92x).",
    elevenLabsStability: 0.48,
    elevenLabsSimilarity: 0.85,
    elevenLabsStyle: 0.62,
    browserPitch: 1.06,
    browserRate: 0.92,
    browserVoiceHints: /sara|sonia|natasha|tessa|tanishaa|tanisha|female/i,
    label: "Soft Mysterious Female",
    bnLabel: "মায়াময়, সঙ্গীতময় ও রহস্যময়ী নারী কণ্ঠ",
  },
  maya: {
    id: "maya",
    gender: "female",
    azureBnVoice: "bn-BD-NabanitaNeural",
    azureEnVoice: "en-US-MichelleNeural",
    azureArVoice: "ar-EG-SalmaNeural",
    azurePitch: "+1%",
    azureRate: "-10%",
    geminiVoice: "Aoede", // Verified female
    geminiStyle:
      "Confident, hypnotic, calm, velvety and boldly charming close-mic female voice with composed pauses, subtle teasing warmth, and sharp quiet intimacy. NATURAL FEMALE VOICE ONLY, never male, never robotic. Speak smoothly at a slow commanding natural pace (0.90x).",
    elevenLabsStability: 0.62,
    elevenLabsSimilarity: 0.84,
    elevenLabsStyle: 0.48,
    browserPitch: 1.0,
    browserRate: 0.9,
    browserVoiceHints: /michelle|libby|moira|serena|nabanita|google\s*বাংলা|female/i,
    label: "Confident Velvety Female",
    bnLabel: "আত্মবিশ্বাসী ও বুদ্ধিমতী নারী কণ্ঠ",
  },
};

export function getAzureEmotionStyle(emotionId: string): string {
  switch (emotionId) {
    case "love":
      return "affectionate";
    case "kiss":
      return "whispering";
    case "smile":
      return "cheerful";
    case "cry":
      return "empathetic";
    case "angry":
    case "grumpy":
      return "serious";
    default:
      return "friendly";
  }
}

export function getVoiceProfile(id: CharacterId): CharacterVoiceProfile {
  return CHARACTER_VOICE_PROFILES[id] ?? CHARACTER_VOICE_PROFILES.maya;
}

export function getLanguageLocale(lang: AppLanguage): string {
  switch (lang) {
    case "BN":
      return "bn-BD";
    case "AR":
      return "ar-SA";
    default:
      return "en-US";
  }
}

export function cycleAppLanguage(lang: AppLanguage): AppLanguage {
  if (lang === "BN") return "EN";
  if (lang === "EN") return "AR";
  return "BN";
}

export function getLanguageLabel(lang: AppLanguage): string {
  if (lang === "BN") return "বাংলা (BN)";
  if (lang === "AR") return "العربية (AR)";
  return "English (EN)";
}
