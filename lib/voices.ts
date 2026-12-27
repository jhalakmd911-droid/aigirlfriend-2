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
  browserPitch: number;
  browserRate: number;
  browserVoiceHints: RegExp;
  label: string;
  bnLabel: string;
}

export const CHARACTER_VOICE_PROFILES: Record<CharacterId, CharacterVoiceProfile> = {
  lily: {
    id: "lily",
    gender: "female",
    azureBnVoice: "bn-BD-NabanitaNeural",
    azureEnVoice: "en-US-JennyNeural",
    azurePitch: "+1%",
    azureRate: "+2%",
    geminiVoice: "Kore",
    geminiStyle: "Confident, crisp, warm, intelligent female business assistant voice.",
    browserPitch: 1.03,
    browserRate: 1.02,
    browserVoiceHints: /jenny|zira|samantha|victoria|nabanita|tanisha|google.*female|female/i,
    label: "Crisp Professional Female",
    bnLabel: "স্পষ্ট ও পেশাদার নারী কণ্ঠ",
  },
  emma: {
    id: "emma",
    gender: "female",
    azureBnVoice: "bn-BD-NabanitaNeural",
    azureEnVoice: "en-US-AriaNeural",
    azurePitch: "+6%",
    azureRate: "-3%",
    geminiVoice: "Zephyr",
    geminiStyle: "Sweet, affectionate, soft, expressive romantic female companion voice.",
    browserPitch: 1.15,
    browserRate: 0.97,
    browserVoiceHints: /aria|emma|ava|karen|samantha|nabanita|tanisha|google.*female|female/i,
    label: "Warm Sweet Female",
    bnLabel: "মিষ্টি ও স্নেহশীল নারী কণ্ঠ",
  },
  jan: {
    id: "jan",
    gender: "female",
    azureBnVoice: "bn-BD-NabanitaNeural",
    azureEnVoice: "en-US-AmberNeural",
    azurePitch: "+7%",
    azureRate: "+4%",
    geminiVoice: "Callirrhoe",
    geminiStyle: "Cheerful, playful, youthful, bubbly female best-friend voice.",
    browserPitch: 1.13,
    browserRate: 1.04,
    browserVoiceHints: /amber|ana|samantha|tessa|nabanita|tanisha|google.*female|female/i,
    label: "Playful Cheerful Female",
    bnLabel: "হাসিখুশি ও চঞ্চল নারী কণ্ঠ",
  },
  jin: {
    id: "jin",
    gender: "female",
    azureBnVoice: "bn-BD-NabanitaNeural",
    azureEnVoice: "en-US-SaraNeural",
    azurePitch: "+4%",
    azureRate: "+6%",
    geminiVoice: "Leda",
    geminiStyle: "Bright, lively, upbeat, energetic female music & multimedia guide voice.",
    browserPitch: 1.08,
    browserRate: 1.06,
    browserVoiceHints: /sara|sonia|natasha|tessa|nabanita|tanisha|google.*female|female/i,
    label: "Bright Energetic Female",
    bnLabel: "প্রাণবন্ত ও উচ্ছ্বসিত নারী কণ্ঠ",
  },
  maya: {
    id: "maya",
    gender: "female",
    azureBnVoice: "bn-BD-NabanitaNeural",
    azureEnVoice: "en-US-MichelleNeural",
    azurePitch: "-2%",
    azureRate: "-6%",
    geminiVoice: "Aoede",
    geminiStyle: "Calm, gentle, empathetic, reassuring female wellness companion voice.",
    browserPitch: 0.98,
    browserRate: 0.93,
    browserVoiceHints: /michelle|libby|moira|serena|nabanita|tanisha|google.*female|female/i,
    label: "Calm Soothing Female",
    bnLabel: "শান্ত ও স্নিগ্ধ নারী কণ্ঠ",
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
