import type { CharacterId } from "./types";

export const CHARACTER_MODEL_URLS: Record<CharacterId, string> = {
  lily: "/models/lily.glb",
  emma: "/models/emma.glb",
  jan: "/models/jan.glb",
  maya: "/models/maya.glb",
  jin: "/models/jin.glb",
};

export const STANDARD_ANIMATIONS = [
  "Idle",
  "Talking",
  "Walking",
  "Sitting",
  "Waving",
  "Smiling",
  "Dancing",
] as const;

export type StandardAnimationName = (typeof STANDARD_ANIMATIONS)[number];

export const ANIMATION_ALIASES: Record<StandardAnimationName, string[]> = {
  Idle: ["idle", "breathing", "stand", "neutral", "rest"],
  Talking: ["talking", "talk", "speak", "speaking", "conversation", "chat"],
  Walking: ["walking", "walk", "stride", "stroll"],
  Sitting: ["sitting", "sit", "seated"],
  Waving: ["waving", "wave", "greet", "greeting", "hello"],
  Smiling: ["smiling", "smile", "happy", "joy", "cheer"],
  Dancing: ["dancing", "dance", "groove", "boogie"],
};

export const UI_POSE_TO_STANDARD: Record<string, StandardAnimationName> = {
  idle: "Idle",
  talk: "Talking",
  walk: "Walking",
  walking: "Walking",
  sit: "Sitting",
  sitting: "Sitting",
  wave: "Waving",
  waving: "Waving",
  smile: "Smiling",
  smiling: "Smiling",
  dance: "Dancing",
  dancing: "Dancing",
  pose: "Idle",
  sleep: "Sitting",
  think: "Idle",
};

// Strict morph-target patterns for genuine facial rigging detection (no fake lip-sync!)
export const MOUTH_OPEN_PATTERNS = [
  "jawopen",
  "mouthopen",
  "mouth_open",
  "viseme_aa",
  "viseme_a",
  "viseme_ah",
  "open_mouth",
];

export const MOUTH_ROUND_PATTERNS = [
  "viseme_o",
  "viseme_oh",
  "viseme_u",
  "mouthfunnel",
  "mouthpucker",
];

export const MOUTH_WIDE_PATTERNS = [
  "viseme_e",
  "viseme_ee",
  "viseme_ih",
  "viseme_i",
  "mouthstretch",
];

export const BLINK_PATTERNS = [
  "eyeblinkleft",
  "eyeblinkright",
  "eyeblink",
  "blink_l",
  "blink_r",
  "blink",
  "eyes_closed",
  "eye_close",
];

export const SMILE_PATTERNS = [
  "mouthsmileleft",
  "mouthsmileright",
  "mouthsmile",
  "smile",
  "happy",
];

export const FROWN_PATTERNS = [
  "mouthfrownleft",
  "mouthfrownright",
  "mouthfrown",
  "frown",
  "sad",
];

export const SURPRISE_PATTERNS = [
  "browinnerup",
  "eyewideleft",
  "eyewideright",
  "surprise",
  "surprised",
];

export interface LipSyncCapabilities {
  hasMouthOpenRig: boolean;
  hasRoundViseme: boolean;
  hasWideViseme: boolean;
  hasBlinkRig: boolean;
  hasExpressionRig: boolean;
  matchedMouthTargets: string[];
  matchedExpressionTargets: string[];
  matchedBlinkTargets: string[];
}

export interface ModelInspectionStats {
  source: "public-glb" | "uploaded";
  url: string;
  fileName: string;
  byteSize: number;
  clips: string[];
  matchedAnimations: Partial<Record<StandardAnimationName, string>>;
  missingAnimations: StandardAnimationName[];
  morphTargets: string[];
  lipSync: LipSyncCapabilities;
  meshCount: number;
  triangleCount: number;
  hasSkeleton: boolean;
  boneCount: number;
  activeClip: string | null;
}

export function matchMorphNames(names: string[], patterns: string[]): string[] {
  return names.filter((name) => {
    const lk = name.toLowerCase();
    return patterns.some((p) => lk === p || lk.includes(p));
  });
}

export function inspectLipSyncCapabilities(morphTargets: string[]): LipSyncCapabilities {
  const mouthOpen = matchMorphNames(morphTargets, MOUTH_OPEN_PATTERNS);
  const mouthRound = matchMorphNames(morphTargets, MOUTH_ROUND_PATTERNS);
  const mouthWide = matchMorphNames(morphTargets, MOUTH_WIDE_PATTERNS);
  const blink = matchMorphNames(morphTargets, BLINK_PATTERNS);
  const smile = matchMorphNames(morphTargets, SMILE_PATTERNS);
  const frown = matchMorphNames(morphTargets, FROWN_PATTERNS);
  const surprise = matchMorphNames(morphTargets, SURPRISE_PATTERNS);

  const matchedMouthTargets = Array.from(new Set([...mouthOpen, ...mouthRound, ...mouthWide]));
  const matchedExpressionTargets = Array.from(new Set([...smile, ...frown, ...surprise]));

  return {
    hasMouthOpenRig: matchedMouthTargets.length > 0,
    hasRoundViseme: mouthRound.length > 0,
    hasWideViseme: mouthWide.length > 0,
    hasBlinkRig: blink.length > 0,
    hasExpressionRig: matchedExpressionTargets.length > 0,
    matchedMouthTargets,
    matchedExpressionTargets,
    matchedBlinkTargets: Array.from(new Set(blink)),
  };
}

export function matchClipForStandard(
  clipNames: string[],
  standard: StandardAnimationName
): string | null {
  const aliases = ANIMATION_ALIASES[standard];
  // Prefer exact match first, then substring match
  for (const alias of aliases) {
    const exact = clipNames.find((c) => c.toLowerCase() === alias);
    if (exact) return exact;
  }
  for (const alias of aliases) {
    const partial = clipNames.find((c) => c.toLowerCase().includes(alias));
    if (partial) return partial;
  }
  return null;
}

export function inspectAnimationCompatibility(clipNames: string[]): {
  matchedAnimations: Partial<Record<StandardAnimationName, string>>;
  missingAnimations: StandardAnimationName[];
} {
  const matchedAnimations: Partial<Record<StandardAnimationName, string>> = {};
  const missingAnimations: StandardAnimationName[] = [];

  for (const std of STANDARD_ANIMATIONS) {
    const hit = matchClipForStandard(clipNames, std);
    if (hit) matchedAnimations[std] = hit;
    else missingAnimations.push(std);
  }

  return { matchedAnimations, missingAnimations };
}

export function resolvePlaybackClipName(params: {
  clipNames: string[];
  matchedAnimations: Partial<Record<StandardAnimationName, string>>;
  desiredPoseOrClip: string;
  isSpeaking: boolean;
  forcedClip?: string | null;
}): string | null {
  const { clipNames, matchedAnimations, desiredPoseOrClip, isSpeaking, forcedClip } = params;
  if (clipNames.length === 0) return null;

  // Explicit user-selected clip test from inspector
  if (forcedClip && clipNames.includes(forcedClip)) {
    return forcedClip;
  }

  // While speaking, prefer Talking clip if present
  if (isSpeaking && matchedAnimations.Talking) {
    return matchedAnimations.Talking;
  }

  // Direct match against clip name or standard alias
  const direct = clipNames.find((c) => c.toLowerCase() === desiredPoseOrClip.toLowerCase());
  if (direct) return direct;

  const stdName = UI_POSE_TO_STANDARD[desiredPoseOrClip.toLowerCase()];
  if (stdName && matchedAnimations[stdName]) {
    return matchedAnimations[stdName]!;
  }

  // Check if pose corresponds to another standard animation substring
  const partial = clipNames.find((c) =>
    c.toLowerCase().includes(desiredPoseOrClip.toLowerCase())
  );
  if (partial) return partial;

  // Required rule: Idle as fallback, never assume requested clip exists
  if (matchedAnimations.Idle) return matchedAnimations.Idle;

  return clipNames[0];
}
