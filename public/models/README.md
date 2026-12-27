# Character 3D GLB Models Directory

Place the five independent, rigged character GLB models here using these exact filenames:

| Character | Role | Required File Path |
| --- | --- | --- |
| Lily | Business AI | `/public/models/lily.glb` |
| Emma | Romantic AI | `/public/models/emma.glb` |
| Jan | Fun & Chat AI | `/public/models/jan.glb` |
| Maya | Psychological AI | `/public/models/maya.glb` |
| Jin | Music AI | `/public/models/jin.glb` |

## Supported Animation Clips (Read Dynamically)

The Animation Controller inspects each GLB file dynamically and never assumes a clip exists. Recommended clip names (case-insensitive matching):

- `Idle` (used as fallback whenever a requested clip is missing)
- `Talking`
- `Walking`
- `Sitting`
- `Waving`
- `Smiling`
- `Dancing`

## Supported Facial Morph Targets (Lip-Sync & Expressions)

Real-time lip synchronization is enabled **only** when valid mouth morph targets exist inside the GLB mesh (no fake lip-sync is performed otherwise):

- **Mouth / Lip-sync**: `jawOpen`, `mouthOpen`, `viseme_aa`, `viseme_O`, `viseme_E`, `viseme_ih`, `mouthFunnel`, `mouthPucker`, `mouthStretch`
- **Expressions**: `mouthSmileLeft`, `mouthSmileRight`, `smile`, `mouthFrownLeft`, `mouthFrownRight`, `frown`, `browInnerUp`, `eyeWideLeft`, `eyeWideRight`
- **Blink**: `eyeBlinkLeft`, `eyeBlinkRight`, `blink`, `eyes_closed`

## Mobile Performance Tips

- Keep textures compressed (1024×1024 or 2048×2048 max) and polygon count moderate (20k–60k tris) for smooth mobile WebGL rendering.
- Embed textures directly inside `.glb` binary files.
- The app lazy-loads only the currently selected character's model and disposes previous GPU resources automatically when switching characters.
