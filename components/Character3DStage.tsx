"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import type { CharacterId } from "@/lib/types";
import type { StoredModelRecord } from "@/lib/modelStore";

export interface ModelInspectionStats {
  clips: string[];
  morphTargets: string[];
  meshCount: number;
  hasSkeleton: boolean;
}

interface Character3DStageProps {
  characterId: CharacterId;
  accent: string;
  poseId: string;
  emotionId: string;
  isSpeaking: boolean;
  audioLevelRef?: { current: number };
  modelRecord: StoredModelRecord | null;
  referenceFallbackPhoto: string;
  characterName: string;
  onModelInspected?: (stats: ModelInspectionStats | null) => void;
}

// Clean full-body user-provided character artwork with glowing neon name signs
const CHARACTER_VISUAL: Record<
  CharacterId,
  { src: string; size: string; pos: string; bg: string }
> = {
  lily: {
    src: "/assets/aistudio/file_000000004f4c9208806bd5fdad9e0380_20fae752.png",
    size: "contain",
    pos: "50% center",
    bg: "linear-gradient(160deg, #160c3a 0%, #3b1d7a 48%, #0f172a 100%)",
  },
  emma: {
    src: "/assets/aistudio/file_0000000027c892089022741ac6c19af5_70d4ac4a.png",
    size: "contain",
    pos: "50% center",
    bg: "linear-gradient(160deg, #3b0b4a 0%, #7e22ce 48%, #2e1065 100%)",
  },
  jan: {
    src: "/assets/aistudio/file_00000000f368921199e7f94344b518ff_a641ad41.png",
    size: "contain",
    pos: "50% center",
    bg: "linear-gradient(160deg, #2b1056 0%, #86198f 48%, #1e1b4b 100%)",
  },
  jin: {
    src: "/assets/aistudio/file_000000005fc492118798c6563da17be0_2085a0c3.png",
    size: "contain",
    pos: "50% center",
    bg: "linear-gradient(160deg, #1d1042 0%, #5b21b6 48%, #0c4a6e 100%)",
  },
  maya: {
    src: "/assets/aistudio/file_0000000013409208b63a40d5e2e2e944_914a479b.png",
    size: "contain",
    pos: "50% center",
    bg: "linear-gradient(160deg, #111844 0%, #312e81 48%, #0f4c81 100%)",
  },
};

const POSE_ALIASES: Record<string, string[]> = {
  dance: ["dance", "dancing"],
  sit: ["sit", "sitting"],
  wave: ["wave", "waving", "greet"],
  smile: ["smile", "happy", "idle"],
  pose: ["pose", "stand", "cool"],
  sleep: ["sleep", "relax", "rest"],
  walk: ["walk", "walking"],
  talk: ["talk", "talking", "speak"],
  think: ["think", "read", "idle"],
};

const _box = new THREE.Box3();
const _size = new THREE.Vector3();
const _center = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2");
    if (!gl) return true;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? "");
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export default function Character3DStage({
  characterId,
  accent,
  poseId,
  emotionId,
  isSpeaking,
  audioLevelRef,
  modelRecord,
  referenceFallbackPhoto,
  characterName,
  onModelInspected,
}: Character3DStageProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stage2dRef = useRef<HTMLDivElement | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const livePropsRef = useRef({ poseId, emotionId, isSpeaking, audioLevelRef });
  livePropsRef.current = { poseId, emotionId, isSpeaking, audioLevelRef };

  const inspectedCbRef = useRef(onModelInspected);
  inspectedCbRef.current = onModelInspected;

  // Lightweight 60fps CSS variable sync for expressive speaking motion on 2D preview
  useEffect(() => {
    if (modelRecord || !isSpeaking) {
      stage2dRef.current?.style.setProperty("--audio-level", "0");
      return;
    }
    let raf = 0;
    const sync = () => {
      const lvl = livePropsRef.current.audioLevelRef?.current ?? 0;
      stage2dRef.current?.style.setProperty("--audio-level", lvl.toFixed(3));
      raf = requestAnimationFrame(sync);
    };
    raf = requestAnimationFrame(sync);
    return () => {
      cancelAnimationFrame(raf);
      stage2dRef.current?.style.setProperty("--audio-level", "0");
    };
  }, [isSpeaking, modelRecord]);

  // Mount Three.js WebGL renderer ONLY when an actual GLB/GLTF model is loaded
  useEffect(() => {
    const container = mountRef.current;
    if (!container || !modelRecord) {
      inspectedCbRef.current?.(null);
      return;
    }

    setLoadError(null);
    const isSoftwareGl = detectSoftwareGl();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x160a38, 0.09);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(32, width / height, 0.05, 50);
    camera.position.set(0, 1.15, 3.6);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.92, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.enablePan = false;
    controls.minDistance = 1.5;
    controls.maxDistance = 6.2;
    controls.maxPolarAngle = Math.PI * 0.56;
    controls.minPolarAngle = Math.PI * 0.2;
    controls.update();

    // Balanced 3-point warm/cool studio lighting
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x2e1065, 1.1);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff1e6, 2.2);
    key.position.set(2.4, 4.2, 3.0);
    key.castShadow = !isSoftwareGl;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.02;
    scene.add(key);

    const rim = new THREE.DirectionalLight(new THREE.Color(accent), 1.45);
    rim.position.set(-2.5, 2.8, -2.5);
    scene.add(rim);

    // Subtle soft contact shadow stage disc grounded at y = 0
    const shadowCanvas = document.createElement("canvas");
    shadowCanvas.width = 128;
    shadowCanvas.height = 128;
    const sctx = shadowCanvas.getContext("2d");
    if (sctx) {
      const grad = sctx.createRadialGradient(64, 64, 8, 64, 64, 60);
      grad.addColorStop(0, "rgba(0,0,0,0.48)");
      grad.addColorStop(1, "rgba(0,0,0,0)");
      sctx.fillStyle = grad;
      sctx.fillRect(0, 0, 128, 128);
    }
    const shadowTex = new THREE.CanvasTexture(shadowCanvas);
    shadowTex.colorSpace = THREE.SRGBColorSpace;
    const groundShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 2.2),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
    );
    groundShadow.rotation.x = -Math.PI / 2;
    groundShadow.position.y = 0.002;
    scene.add(groundShadow);

    let disposed = false;
    let frameId = 0;
    let mixer: THREE.AnimationMixer | null = null;
    let activeAction: THREE.AnimationAction | null = null;
    let actionsMap: Record<string, THREE.AnimationAction> = {};
    let morphMeshes: THREE.Mesh[] = [];
    let headBone: THREE.Object3D | null = null;
    let neckBone: THREE.Object3D | null = null;
    let leftArmBone: THREE.Object3D | null = null;
    let rightArmBone: THREE.Object3D | null = null;
    let baseHeadRot = new THREE.Euler();
    let baseNeckRot = new THREE.Euler();
    let baseLeftArmRot = new THREE.Euler();
    let baseRightArmRot = new THREE.Euler();
    let smoothMouth = 0;
    let currentPose = "";
    let rootGroup: THREE.Group | null = null;
    let lastTime = performance.now();
    let blinkTimer = 2.6;
    let blinkPhase = 0;

    const pickActionForPose = (pose: string) => {
      const keys = Object.keys(actionsMap);
      if (keys.length === 0) return null;
      const aliases = POSE_ALIASES[pose] || [pose, "idle"];
      for (const a of aliases) {
        const match = keys.find((k) => k.toLowerCase().includes(a));
        if (match) return actionsMap[match];
      }
      return actionsMap[keys[0]];
    };

    const setMorph = (patterns: string[], value: number) => {
      for (const m of morphMeshes) {
        const dict = m.morphTargetDictionary;
        const inf = m.morphTargetInfluences;
        if (!dict || !inf) continue;
        for (const keyName of Object.keys(dict)) {
          const lk = keyName.toLowerCase();
          if (patterns.some((p) => lk === p || lk.includes(p))) {
            inf[dict[keyName]] = THREE.MathUtils.clamp(value, 0, 1);
          }
        }
      }
    };

    const loader = new GLTFLoader();
    loader.parse(
      modelRecord.buffer.slice(0),
      "",
      (gltf) => {
        if (disposed) return;
        const model = gltf.scene;
        rootGroup = new THREE.Group();
        rootGroup.add(model);

        _box.setFromObject(model);
        _box.getSize(_size);
        _box.getCenter(_center);
        const heightScale = _size.y > 0.001 ? 1.72 / _size.y : 1;
        model.scale.setScalar(heightScale);
        model.position.set(-_center.x * heightScale, -_box.min.y * heightScale, -_center.z * heightScale);

        let meshCount = 0;
        let hasSkeleton = false;
        const morphSet = new Set<string>();
        morphMeshes = [];

        model.traverse((child) => {
          const ln = (child.name || "").toLowerCase();
          if (!headBone && /(^|[_:.])head($|[_:.])/.test(ln)) {
            headBone = child;
            baseHeadRot = child.rotation.clone();
          } else if (!neckBone && /(^|[_:.])neck($|[_:.])/.test(ln)) {
            neckBone = child;
            baseNeckRot = child.rotation.clone();
          } else if (!leftArmBone && /(leftarm|leftupperarm|arm_l|upperarm\.l)/.test(ln)) {
            leftArmBone = child;
            baseLeftArmRot = child.rotation.clone();
          } else if (!rightArmBone && /(rightarm|rightupperarm|arm_r|upperarm\.r)/.test(ln)) {
            rightArmBone = child;
            baseRightArmRot = child.rotation.clone();
          }
          if ((child as THREE.Mesh).isMesh) {
            const mesh = child as THREE.Mesh;
            meshCount += 1;
            mesh.castShadow = !isSoftwareGl;
            mesh.receiveShadow = !isSoftwareGl;
            if ((child as THREE.SkinnedMesh).isSkinnedMesh) hasSkeleton = true;
            if (mesh.morphTargetDictionary && mesh.morphTargetInfluences) {
              morphMeshes.push(mesh);
              Object.keys(mesh.morphTargetDictionary).forEach((k) => morphSet.add(k));
            }
          }
        });

        scene.add(rootGroup);

        const clipNames: string[] = [];
        if (gltf.animations.length > 0) {
          mixer = new THREE.AnimationMixer(model);
          actionsMap = {};
          for (const clip of gltf.animations) {
            clipNames.push(clip.name);
            actionsMap[clip.name] = mixer.clipAction(clip);
          }
          const initial = pickActionForPose(livePropsRef.current.poseId);
          if (initial) {
            activeAction = initial;
            initial.play();
            currentPose = livePropsRef.current.poseId;
          }
        }

        inspectedCbRef.current?.({
          clips: clipNames,
          morphTargets: Array.from(morphSet),
          meshCount,
          hasSkeleton,
        });
      },
      (err) => {
        if (!disposed) {
          setLoadError(err instanceof Error ? err.message : "Could not parse GLB/GLTF model.");
          inspectedCbRef.current?.(null);
        }
      }
    );

    const onResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === "function") {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (st === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      const t = now * 0.001;
      const { poseId: p, emotionId: em, isSpeaking: speaking } = livePropsRef.current;

      if (mixer) {
        const desiredPose = speaking ? "talk" : p;
        if (desiredPose !== currentPose) {
          const next = pickActionForPose(desiredPose);
          if (next && next !== activeAction) {
            activeAction?.fadeOut(0.3);
            next.reset().fadeIn(0.3).play();
            activeAction = next;
          }
          currentPose = desiredPose;
        }
        mixer.update(dt);
      }

      const audioLvl = livePropsRef.current.audioLevelRef?.current ?? 0;
      const targetMouth = speaking
        ? Math.max(audioLvl, Math.abs(Math.sin(t * 14)) * 0.16)
        : 0;
      smoothMouth = THREE.MathUtils.damp(smoothMouth, targetMouth, 18, dt);

      // Subtle breathing, body sway, head nod/tilt & speaking arm gestures
      if (rootGroup && !mixer) {
        const swayAmp = p === "dance" ? 0.25 : speaking ? 0.08 + smoothMouth * 0.06 : 0.045;
        const swayTarget = p === "pose" ? -0.18 : Math.sin(t * (p === "dance" ? 2.4 : speaking ? 1.5 : 0.6)) * swayAmp;
        rootGroup.rotation.y = THREE.MathUtils.damp(rootGroup.rotation.y, swayTarget, 4.5, dt);
        rootGroup.position.y = Math.sin(t * 1.6) * 0.006;
      }

      if (headBone) {
        const nodX = speaking ? Math.sin(t * 4.2) * 0.055 * (0.4 + smoothMouth) : Math.sin(t * 0.9) * 0.02;
        const tiltZ = em === "love" || em === "kiss" ? 0.07 : speaking ? Math.sin(t * 1.9) * 0.045 : 0;
        const turnY = speaking ? Math.sin(t * 1.25) * 0.06 : Math.sin(t * 0.5) * 0.025;
        headBone.rotation.x = THREE.MathUtils.damp(headBone.rotation.x, baseHeadRot.x + nodX, 8, dt);
        headBone.rotation.y = THREE.MathUtils.damp(headBone.rotation.y, baseHeadRot.y + turnY, 6, dt);
        headBone.rotation.z = THREE.MathUtils.damp(headBone.rotation.z, baseHeadRot.z + tiltZ, 6, dt);
      }
      if (neckBone) {
        neckBone.rotation.x = THREE.MathUtils.damp(
          neckBone.rotation.x,
          baseNeckRot.x + (speaking ? Math.sin(t * 2.5) * 0.025 : 0),
          6,
          dt
        );
      }
      if (!mixer && rightArmBone && leftArmBone) {
        const gesture = speaking ? Math.sin(t * 3.1) * (0.09 + smoothMouth * 0.14) : 0;
        const emotionLift = em === "love" || em === "smile" ? -0.05 : em === "cry" ? 0.08 : 0;
        rightArmBone.rotation.x = THREE.MathUtils.damp(
          rightArmBone.rotation.x,
          baseRightArmRot.x - gesture + emotionLift,
          7,
          dt
        );
        leftArmBone.rotation.x = THREE.MathUtils.damp(
          leftArmBone.rotation.x,
          baseLeftArmRot.x + gesture * 0.55 + emotionLift,
          7,
          dt
        );
      }

      // Real-time amplitude-driven lip sync + natural blinking + facial emotion morph targets
      if (morphMeshes.length > 0) {
        setMorph(["jawopen", "mouthopen", "viseme_aa", "mouth_open", "aa"], smoothMouth);
        setMorph(["viseme_o", "mouthfunnel", "mouthpucker"], speaking ? smoothMouth * 0.45 * (0.5 + 0.5 * Math.sin(t * 9)) : 0);
        setMorph(["viseme_e", "viseme_ih", "mouthstretch"], speaking ? smoothMouth * 0.35 * (0.5 + 0.5 * Math.cos(t * 11)) : 0);

        blinkTimer -= dt;
        if (blinkTimer <= 0) {
          blinkPhase = 0.18;
          blinkTimer = 2.4 + Math.random() * 2.6;
        }
        let blinkVal = 0;
        if (blinkPhase > 0) {
          blinkPhase -= dt;
          blinkVal = Math.sin((1 - Math.max(0, blinkPhase) / 0.18) * Math.PI);
        }
        setMorph(["eyeblinkleft", "eyeblinkright", "blink", "eyes_closed"], blinkVal);

        const smileVal = em === "smile" || em === "love" || em === "kiss" ? 0.72 : 0.14;
        const frownVal = em === "cry" || em === "angry" || em === "grumpy" ? 0.58 : 0;
        const surpriseVal = em === "surprise" ? 0.65 : 0;
        setMorph(["mouthsmileleft", "mouthsmileright", "smile"], smileVal);
        setMorph(["mouthfrownleft", "mouthfrownright", "frown", "sad"], frownVal);
        setMorph(["browinnerup", "eyeWideLeft", "eyeWideRight"], surpriseVal);
      }

      controls.update();
      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    if (isSoftwareGl) afterDraw(tick);
    else frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener("resize", onResize);
      controls.dispose();
      envRT.dispose();
      shadowTex.dispose();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.geometry?.dispose();
          const mat = mesh.material;
          if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
          else mat?.dispose();
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [modelRecord, accent]);

  const visual = CHARACTER_VISUAL[characterId];

  // If a real GLB/GLTF 3D model is loaded for THIS character, render it in Three.js
  if (modelRecord) {
    return (
      <div className="ui-bg-stage" style={{ background: visual.bg }}>
        <div ref={mountRef} className="ui-3d-canvas-host" aria-label={`${characterName} 3D Model`} />
        {loadError && <div className="ui-3d-error">{loadError}</div>}
        <div className="ui-bg-tint" style={{ pointerEvents: "none" }} />
      </div>
    );
  }

  // Display ONLY this character's cleanly cropped full-body figure from the user's uploaded image
  return (
    <div className="ui-bg-stage" style={{ background: visual.bg }}>
      <img
        src={referenceFallbackPhoto}
        alt=""
        aria-hidden="true"
        className="ui-bg-blur"
        referrerPolicy="no-referrer"
      />
      <div
        ref={stage2dRef}
        role="img"
        aria-label={`${characterName} character`}
        className={`ui-ref-fullbody pose-${poseId} emotion-${emotionId} ${isSpeaking ? "is-speaking" : ""}`}
        style={{
          backgroundImage: `url(${visual.src})`,
          backgroundSize: visual.size,
          backgroundPosition: visual.pos,
        }}
      />
      <div className="ui-bg-tint" />
    </div>
  );
}
