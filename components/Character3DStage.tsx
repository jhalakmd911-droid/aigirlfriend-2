"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import type { CharacterId } from "@/lib/types";
import type { StoredModelRecord } from "@/lib/modelStore";
import {
  BLINK_PATTERNS,
  CHARACTER_MODEL_URLS,
  FROWN_PATTERNS,
  MOUTH_OPEN_PATTERNS,
  MOUTH_ROUND_PATTERNS,
  MOUTH_WIDE_PATTERNS,
  SMILE_PATTERNS,
  SURPRISE_PATTERNS,
  inspectAnimationCompatibility,
  inspectLipSyncCapabilities,
  resolvePlaybackClipName,
  type ModelInspectionStats,
} from "@/lib/characterModels";

export type { ModelInspectionStats } from "@/lib/characterModels";

export interface ModelLoadState {
  status: "checking" | "loading" | "ready" | "missing" | "error";
  progress: number;
  url: string;
  message: string | null;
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
  forcedClip?: string | null;
  studioZoom?: number;
  studioRotate?: boolean;
  studioResetKey?: number;
  showPedestal?: boolean;
  onModelInspected?: (stats: ModelInspectionStats | null) => void;
  onLoadStateChange?: (state: ModelLoadState) => void;
}

// Clean full-body fallback portraits when /models/{id}.glb is not yet supplied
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

const _box = new THREE.Box3();
const _size = new THREE.Vector3();
const _center = new THREE.Vector3();
const _camDir = new THREE.Vector3();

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

function isGlbMagicBytes(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 12) return false;
  const view = new DataView(buffer);
  // ASCII "glTF" little-endian = 0x46546C67
  return view.getUint32(0, true) === 0x46546c67;
}

function isProbablyGltfJson(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 16) return false;
  const head = new TextDecoder().decode(new Uint8Array(buffer, 0, Math.min(256, buffer.byteLength))).trim();
  return head.startsWith("{") && head.includes("asset");
}

function disposeMaterialResources(mat: THREE.Material) {
  const rec = mat as unknown as Record<string, unknown>;
  for (const key of Object.keys(rec)) {
    const val = rec[key];
    if (val && typeof val === "object" && "isTexture" in val) {
      (val as THREE.Texture).dispose();
    }
  }
  mat.dispose();
}

function computeFullBodyCameraDistance(
  height: number,
  width: number,
  fovDeg: number,
  aspect: number
): number {
  const vFov = THREE.MathUtils.degToRad(fovDeg);
  const fitHeightDist = height / (2 * Math.tan(vFov / 2));
  const safeAspect = Math.max(0.45, aspect);
  const fitWidthDist = width / (2 * Math.tan(vFov / 2) * safeAspect);
  // Leave comfortable breathing room for head, feet, and neon VIP header/dock
  return THREE.MathUtils.clamp(Math.max(fitHeightDist, fitWidthDist) * 1.24, 1.9, 7.2);
}

interface ResolvedBinaryAsset {
  source: "public-glb" | "uploaded";
  url: string;
  fileName: string;
  buffer: ArrayBuffer;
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
  forcedClip = null,
  studioZoom = 1,
  studioRotate = false,
  studioResetKey = 0,
  showPedestal = false,
  onModelInspected,
  onLoadStateChange,
}: Character3DStageProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stage2dRef = useRef<HTMLDivElement | null>(null);
  const controlsApiRef = useRef<{
    zoomIn: () => void;
    zoomOut: () => void;
    reset: () => void;
    setAutoRotate: (on: boolean) => void;
    setZoomScale: (scale: number) => void;
  } | null>(null);

  const expectedUrl = CHARACTER_MODEL_URLS[characterId];
  const [resolvedAsset, setResolvedAsset] = useState<ResolvedBinaryAsset | null>(null);
  const [loadState, setLoadState] = useState<ModelLoadState>({
    status: "checking",
    progress: 0,
    url: expectedUrl,
    message: null,
  });

  const livePropsRef = useRef({ poseId, emotionId, isSpeaking, audioLevelRef, forcedClip });
  livePropsRef.current = { poseId, emotionId, isSpeaking, audioLevelRef, forcedClip };

  const inspectedCbRef = useRef(onModelInspected);
  inspectedCbRef.current = onModelInspected;

  const loadStateCbRef = useRef(onLoadStateChange);
  loadStateCbRef.current = onLoadStateChange;

  const updateLoadState = (next: ModelLoadState) => {
    setLoadState(next);
    loadStateCbRef.current?.(next);
  };

  // Step 1: Lazy-resolve the single active character's GLB (uploaded override > /models/{id}.glb)
  useEffect(() => {
    let cancelled = false;
    const ac = new AbortController();
    const url = CHARACTER_MODEL_URLS[characterId];

    // Uploaded IndexedDB model takes priority if the user replaced this character's model
    if (modelRecord && modelRecord.id === characterId) {
      setResolvedAsset({
        source: "uploaded",
        url: `indexeddb://${characterId}/${modelRecord.name}`,
        fileName: modelRecord.name,
        buffer: modelRecord.buffer,
      });
      updateLoadState({
        status: "loading",
        progress: 100,
        url: `local:${modelRecord.name}`,
        message: null,
      });
      return () => {
        cancelled = true;
      };
    }

    setResolvedAsset(null);
    inspectedCbRef.current?.(null);
    updateLoadState({
      status: "checking",
      progress: 0,
      url,
      message: null,
    });

    const loadPublicGlb = async () => {
      try {
        const res = await fetch(url, {
          method: "GET",
          signal: ac.signal,
          cache: "no-store",
        });

        if (cancelled) return;

        if (!res.ok) {
          updateLoadState({
            status: "missing",
            progress: 0,
            url,
            message: `${url} not found (HTTP ${res.status}).`,
          });
          return;
        }

        const contentType = (res.headers.get("content-type") || "").toLowerCase();
        if (contentType.includes("text/html")) {
          updateLoadState({
            status: "missing",
            progress: 0,
            url,
            message: `${url} is missing (received HTML fallback).`,
          });
          return;
        }

        const total = Number(res.headers.get("content-length") || "0");
        updateLoadState({
          status: "loading",
          progress: 5,
          url,
          message: null,
        });

        let buffer: ArrayBuffer;
        if (res.body && total > 0) {
          const reader = res.body.getReader();
          const chunks: Uint8Array[] = [];
          let received = 0;
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            if (cancelled) return;
            if (value) {
              chunks.push(value);
              received += value.byteLength;
              const pct = Math.min(99, Math.round((received / total) * 100));
              updateLoadState({ status: "loading", progress: pct, url, message: null });
            }
          }
          const merged = new Uint8Array(received);
          let offset = 0;
          for (const chunk of chunks) {
            merged.set(chunk, offset);
            offset += chunk.byteLength;
          }
          buffer = merged.buffer;
        } else {
          buffer = await res.arrayBuffer();
        }

        if (cancelled) return;

        if (!isGlbMagicBytes(buffer) && !isProbablyGltfJson(buffer)) {
          updateLoadState({
            status: "error",
            progress: 0,
            url,
            message: `${url} is not a valid GLB/GLTF binary file.`,
          });
          return;
        }

        setResolvedAsset({
          source: "public-glb",
          url,
          fileName: url.split("/").pop() || `${characterId}.glb`,
          buffer,
        });
      } catch (err) {
        if (cancelled || (err instanceof DOMException && err.name === "AbortError")) return;
        updateLoadState({
          status: "missing",
          progress: 0,
          url,
          message: err instanceof Error ? err.message : `Failed to fetch ${url}.`,
        });
      }
    };

    void loadPublicGlb();

    return () => {
      cancelled = true;
      ac.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [characterId, modelRecord]);

  // Step 2: Lightweight speaking visual pulse ONLY for 2D portrait fallback (no fake 3D lip-sync)
  useEffect(() => {
    if (resolvedAsset || !isSpeaking) {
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
  }, [isSpeaking, resolvedAsset]);

  // Step 3: Mount Three.js WebGL renderer ONLY when a verified GLB/GLTF binary is ready
  useEffect(() => {
    const container = mountRef.current;
    if (!container || !resolvedAsset) {
      controlsApiRef.current = null;
      return;
    }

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
    // Cap pixel ratio aggressively for smooth mobile GPU usage
    const isMobile = typeof window !== "undefined" && window.innerWidth < 768;
    const maxDpr = isSoftwareGl ? 1 : isMobile ? 1.5 : 2;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x160a38, 0.085);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmrem.dispose();

    const fov = 34;
    const camera = new THREE.PerspectiveCamera(fov, width / height, 0.05, 50);
    camera.position.set(0, 1.05, 3.8);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.9, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.enableRotate = true;
    controls.enableZoom = true;
    controls.enablePan = false;
    controls.minDistance = 1.25;
    controls.maxDistance = 7.2;
    controls.maxPolarAngle = Math.PI * 0.54;
    controls.minPolarAngle = Math.PI * 0.16;
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_ROTATE,
    };
    controls.update();

    let defaultCamDist = 3.8;
    let defaultTargetY = 0.9;

    const applyZoom = (factor: number) => {
      _camDir.subVectors(camera.position, controls.target);
      const nextLen = THREE.MathUtils.clamp(
        _camDir.length() * factor,
        controls.minDistance,
        controls.maxDistance
      );
      _camDir.normalize().multiplyScalar(nextLen);
      camera.position.copy(controls.target).add(_camDir);
      controls.update();
    };

    controlsApiRef.current = {
      zoomIn: () => applyZoom(0.82),
      zoomOut: () => applyZoom(1.22),
      reset: () => {
        controls.autoRotate = false;
        controls.target.set(0, defaultTargetY, 0);
        camera.position.set(0, defaultTargetY + 0.12, defaultCamDist);
        controls.update();
      },
      setAutoRotate: (on: boolean) => {
        controls.autoRotate = on;
        controls.autoRotateSpeed = 2.2;
      },
      setZoomScale: (scale: number) => {
        const clamped = THREE.MathUtils.clamp(scale, 0.7, 1.85);
        _camDir.subVectors(camera.position, controls.target);
        if (_camDir.lengthSq() < 0.0001) _camDir.set(0, 0.1, 1);
        const nextDist = THREE.MathUtils.clamp(
          defaultCamDist / clamped,
          controls.minDistance,
          controls.maxDistance
        );
        _camDir.normalize().multiplyScalar(nextDist);
        camera.position.copy(controls.target).add(_camDir);
        controls.update();
      },
    };

    // Realistic 3-point warm/cool studio lighting
    const hemi = new THREE.HemisphereLight(0xe0e7ff, 0x2e1065, 1.05);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff3e6, 2.25);
    key.position.set(2.4, 4.4, 3.2);
    key.castShadow = !isSoftwareGl;
    key.shadow.mapSize.set(isMobile ? 512 : 1024, isMobile ? 512 : 1024);
    key.shadow.camera.left = -1.8;
    key.shadow.camera.right = 1.8;
    key.shadow.camera.top = 2.6;
    key.shadow.camera.bottom = -0.6;
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 12;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.02;
    scene.add(key);

    const fill = new THREE.DirectionalLight(0xd8b4fe, 0.72);
    fill.position.set(-2.6, 2.0, 2.2);
    scene.add(fill);

    const rim = new THREE.DirectionalLight(new THREE.Color(accent), 1.4);
    rim.position.set(-2.2, 2.8, -2.8);
    scene.add(rim);

    // Soft radial contact shadow grounded beneath character feet at y = 0.002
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
    const groundShadowGeo = new THREE.PlaneGeometry(2.1, 2.1);
    const groundShadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    });
    const groundShadow = new THREE.Mesh(groundShadowGeo, groundShadowMat);
    groundShadow.rotation.x = -Math.PI / 2;
    groundShadow.position.y = 0.002;
    scene.add(groundShadow);

    // Invisible shadow catcher floor for grounded key-light cast shadow
    const shadowPlaneGeo = new THREE.PlaneGeometry(5, 5);
    const shadowPlaneMat = new THREE.ShadowMaterial({ opacity: 0.28 });
    const shadowPlane = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.receiveShadow = !isSoftwareGl;
    scene.add(shadowPlane);

    let disposed = false;
    let frameId = 0;
    let modelRoot: THREE.Object3D | null = null;
    let rootGroup: THREE.Group | null = null;
    let mixer: THREE.AnimationMixer | null = null;
    let activeAction: THREE.AnimationAction | null = null;
    let activeClipName: string | null = null;
    let clipNames: string[] = [];
    let matchedAnimations: ReturnType<typeof inspectAnimationCompatibility>["matchedAnimations"] = {};
    let actionsMap: Record<string, THREE.AnimationAction> = {};
    let morphMeshes: THREE.Mesh[] = [];
    let hasMouthRig = false;
    let hasExpressionRig = false;
    let hasBlinkRig = false;
    let lastStats: ModelInspectionStats | null = null;
    let headBone: THREE.Object3D | null = null;
    let baseHeadRot = new THREE.Euler();
    let smoothMouth = 0;
    let lastTime = performance.now();
    let blinkTimer = 2.8;
    let blinkPhase = 0;

    const resetMouthMorphs = () => {
      if (!hasMouthRig) return;
      const allMouth = [...MOUTH_OPEN_PATTERNS, ...MOUTH_ROUND_PATTERNS, ...MOUTH_WIDE_PATTERNS];
      setMorph(allMouth, 0);
    };

    const setMorph = (patterns: string[], value: number) => {
      const clamped = THREE.MathUtils.clamp(value, 0, 1);
      for (const m of morphMeshes) {
        const dict = m.morphTargetDictionary;
        const inf = m.morphTargetInfluences;
        if (!dict || !inf) continue;
        for (const keyName of Object.keys(dict)) {
          const lk = keyName.toLowerCase();
          if (patterns.some((p) => lk === p || lk.includes(p))) {
            inf[dict[keyName]] = clamped;
          }
        }
      }
    };

    const loader = new GLTFLoader();
    loader.parse(
      resolvedAsset.buffer.slice(0),
      "",
      (gltf: GLTF) => {
        if (disposed) return;

        const model = gltf.scene;
        modelRoot = model;
        rootGroup = new THREE.Group();
        rootGroup.add(model);

        // Automatic full-body scaling, centering, and grounding at y = 0
        model.updateMatrixWorld(true);
        _box.setFromObject(model);
        _box.getSize(_size);
        _box.getCenter(_center);
        const safeHeight = _size.y > 0.001 ? _size.y : 1;
        const targetHeight = 1.72;
        const heightScale = targetHeight / safeHeight;
        model.scale.setScalar(heightScale);
        model.position.set(
          -_center.x * heightScale,
          -_box.min.y * heightScale,
          -_center.z * heightScale
        );

        model.updateMatrixWorld(true);
        _box.setFromObject(model);
        _box.getSize(_size);
        defaultTargetY = _size.y * 0.52;
        defaultCamDist = computeFullBodyCameraDistance(_size.y, _size.x, fov, width / height);
        controls.target.set(0, defaultTargetY, 0);
        camera.position.set(0, defaultTargetY + 0.12, defaultCamDist);
        controls.update();

        let meshCount = 0;
        let triangleCount = 0;
        let hasSkeleton = false;
        const boneNames = new Set<string>();
        const morphSet = new Set<string>();
        morphMeshes = [];

        model.traverse((child) => {
          const ln = (child.name || "").toLowerCase();
          if (!headBone && /(^|[_:.])head($|[_:.])/.test(ln)) {
            headBone = child;
            baseHeadRot = child.rotation.clone();
          }
          if ((child as THREE.Bone).isBone) {
            boneNames.add(child.uuid);
          }
          if ((child as THREE.Mesh).isMesh) {
            const mesh = child as THREE.Mesh;
            meshCount += 1;
            mesh.castShadow = !isSoftwareGl;
            mesh.receiveShadow = !isSoftwareGl;
            const geo = mesh.geometry;
            if (geo) {
              if (geo.index) triangleCount += Math.round(geo.index.count / 3);
              else if (geo.attributes?.position) triangleCount += Math.round(geo.attributes.position.count / 3);
            }
            if ((child as THREE.SkinnedMesh).isSkinnedMesh) {
              hasSkeleton = true;
              const skel = (child as THREE.SkinnedMesh).skeleton;
              if (skel?.bones) {
                skel.bones.forEach((b) => boneNames.add(b.uuid));
              }
            }
            if (mesh.morphTargetDictionary && mesh.morphTargetInfluences) {
              morphMeshes.push(mesh);
              Object.keys(mesh.morphTargetDictionary).forEach((k) => morphSet.add(k));
            }
            // Ensure proper SRGB / max anisotropy on model textures
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            const maxAniso = renderer.capabilities.getMaxAnisotropy();
            for (const m of mats) {
              if (!m) continue;
              const std = m as THREE.MeshStandardMaterial;
              if (std.map) {
                std.map.colorSpace = THREE.SRGBColorSpace;
                std.map.anisotropy = Math.min(4, maxAniso);
              }
            }
          }
        });

        scene.add(rootGroup);

        const morphTargets = Array.from(morphSet);
        const lipSync = inspectLipSyncCapabilities(morphTargets);
        hasMouthRig = lipSync.hasMouthOpenRig;
        hasExpressionRig = lipSync.hasExpressionRig;
        hasBlinkRig = lipSync.hasBlinkRig;

        // Read REAL animation clip names from GLB — never assume any clip exists
        clipNames = gltf.animations.map((c) => c.name);
        const compat = inspectAnimationCompatibility(clipNames);
        matchedAnimations = compat.matchedAnimations;

        if (clipNames.length > 0) {
          mixer = new THREE.AnimationMixer(model);
          actionsMap = {};
          for (const clip of gltf.animations) {
            actionsMap[clip.name] = mixer.clipAction(clip);
          }
          const initialName = resolvePlaybackClipName({
            clipNames,
            matchedAnimations,
            desiredPoseOrClip: livePropsRef.current.poseId,
            isSpeaking: livePropsRef.current.isSpeaking,
            forcedClip: livePropsRef.current.forcedClip,
          });
          if (initialName && actionsMap[initialName]) {
            activeAction = actionsMap[initialName];
            activeClipName = initialName;
            activeAction.reset().play();
          }
        }

        lastStats = {
          source: resolvedAsset.source,
          url: resolvedAsset.url,
          fileName: resolvedAsset.fileName,
          byteSize: resolvedAsset.buffer.byteLength,
          clips: clipNames,
          matchedAnimations,
          missingAnimations: compat.missingAnimations,
          morphTargets,
          lipSync,
          meshCount,
          triangleCount,
          hasSkeleton,
          boneCount: boneNames.size,
          activeClip: activeClipName,
        };
        inspectedCbRef.current?.(lastStats);
        updateLoadState({
          status: "ready",
          progress: 100,
          url: resolvedAsset.url,
          message: null,
        });
      },
      (err) => {
        if (!disposed) {
          inspectedCbRef.current?.(null);
          updateLoadState({
            status: "error",
            progress: 0,
            url: resolvedAsset.url,
            message: err instanceof Error ? err.message : "Could not parse GLB/GLTF model.",
          });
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

    let wasSpeaking = false;

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      const t = now * 0.001;
      const { poseId: p, emotionId: em, isSpeaking: speaking, forcedClip: forced } =
        livePropsRef.current;

      // Interrupt/stop speaking animation immediately when speech ends
      if (wasSpeaking && !speaking) {
        smoothMouth = 0;
        resetMouthMorphs();
      }
      wasSpeaking = speaking;

      if (mixer && clipNames.length > 0) {
        const targetClip = resolvePlaybackClipName({
          clipNames,
          matchedAnimations,
          desiredPoseOrClip: p,
          isSpeaking: speaking,
          forcedClip: forced,
        });
        if (targetClip && targetClip !== activeClipName && actionsMap[targetClip]) {
          const next = actionsMap[targetClip];
          activeAction?.fadeOut(0.28);
          next.reset().fadeIn(0.28).play();
          activeAction = next;
          activeClipName = targetClip;
          if (lastStats) {
            lastStats = { ...lastStats, activeClip: activeClipName };
            inspectedCbRef.current?.(lastStats);
          }
        }
        mixer.update(dt);
      }

      // STRICT VOICE SYNC: Only drive mouth morph targets from REAL audio playback amplitude
      // when a valid facial mouth rig exists. Zero fake lip-sync otherwise!
      if (hasMouthRig && morphMeshes.length > 0) {
        const realAudioLevel = speaking ? THREE.MathUtils.clamp(livePropsRef.current.audioLevelRef?.current ?? 0, 0, 1) : 0;
        smoothMouth = speaking
          ? THREE.MathUtils.damp(smoothMouth, realAudioLevel, 20, dt)
          : 0;
        setMorph(MOUTH_OPEN_PATTERNS, smoothMouth);
        setMorph(
          MOUTH_ROUND_PATTERNS,
          speaking ? smoothMouth * 0.42 * (0.5 + 0.5 * Math.sin(t * 9)) : 0
        );
        setMorph(
          MOUTH_WIDE_PATTERNS,
          speaking ? smoothMouth * 0.34 * (0.5 + 0.5 * Math.cos(t * 11)) : 0
        );
      }

      // Genuine blinking morph targets (only if the GLB has them)
      if (hasBlinkRig && morphMeshes.length > 0) {
        blinkTimer -= dt;
        if (blinkTimer <= 0) {
          blinkPhase = 0.17;
          blinkTimer = 2.6 + Math.random() * 2.8;
        }
        let blinkVal = 0;
        if (blinkPhase > 0) {
          blinkPhase -= dt;
          blinkVal = Math.sin((1 - Math.max(0, blinkPhase) / 0.17) * Math.PI);
        }
        setMorph(BLINK_PATTERNS, blinkVal);
      }

      // Genuine facial emotion morph targets (only if the GLB has them)
      if (hasExpressionRig && morphMeshes.length > 0) {
        const smileVal = em === "smile" || em === "love" || em === "kiss" ? 0.72 : 0.1;
        const frownVal = em === "cry" || em === "angry" || em === "grumpy" ? 0.55 : 0;
        const surpriseVal = em === "surprise" ? 0.65 : 0;
        setMorph(SMILE_PATTERNS, smileVal);
        setMorph(FROWN_PATTERNS, frownVal);
        setMorph(SURPRISE_PATTERNS, surpriseVal);
      }

      // Subtle natural head nod when a valid head bone exists and no clip is actively driving it
      if (headBone && !mixer) {
        const nodX = speaking ? Math.sin(t * 3.8) * 0.03 * Math.min(1, livePropsRef.current.audioLevelRef?.current ?? 0) : 0;
        const tiltZ = em === "love" || em === "kiss" ? 0.05 : 0;
        headBone.rotation.x = THREE.MathUtils.damp(headBone.rotation.x, baseHeadRot.x + nodX, 8, dt);
        headBone.rotation.z = THREE.MathUtils.damp(headBone.rotation.z, baseHeadRot.z + tiltZ, 6, dt);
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
      controlsApiRef.current = null;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener("resize", onResize);
      if (mixer) {
        mixer.stopAllAction();
        if (modelRoot) mixer.uncacheRoot(modelRoot);
        mixer = null;
      }
      controls.dispose();
      envRT.dispose();
      shadowTex.dispose();
      groundShadowGeo.dispose();
      groundShadowMat.dispose();
      shadowPlaneGeo.dispose();
      shadowPlaneMat.dispose();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          if (mesh === groundShadow || mesh === shadowPlane) return;
          mesh.geometry?.dispose();
          const mat = mesh.material;
          if (Array.isArray(mat)) mat.forEach(disposeMaterialResources);
          else if (mat) disposeMaterialResources(mat);
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolvedAsset, accent]);

  // Sync studio rotation / zoom / reset props into active 3D OrbitControls
  useEffect(() => {
    controlsApiRef.current?.setAutoRotate(Boolean(studioRotate));
  }, [studioRotate]);

  useEffect(() => {
    controlsApiRef.current?.setZoomScale(studioZoom);
  }, [studioZoom]);

  useEffect(() => {
    if (studioResetKey > 0) {
      controlsApiRef.current?.reset();
    }
  }, [studioResetKey]);

  const visual = CHARACTER_VISUAL[characterId];
  const isShowing3D = Boolean(resolvedAsset && loadState.status !== "error");

  const portraitTransform = showPedestal
    ? `scale(${studioZoom.toFixed(2)})`
    : undefined;

  return (
    <div className="ui-bg-stage" style={{ background: visual.bg }}>
      {/* Dedicated Three.js WebGL host (isolated from React HUD overlays) */}
      <div
        ref={mountRef}
        className="ui-3d-canvas-host"
        aria-label={`${characterName} 3D Model`}
        style={{ display: isShowing3D ? "block" : "none" }}
      />

      {/* Full-bleed edge-to-edge portrait (100vh, object-fit: cover, object-position: center top) when GLB is not present */}
      {!isShowing3D && showPedestal && (
        <div
          ref={stage2dRef}
          className={`ui-fullbleed-wrap ${isSpeaking ? "is-speaking" : ""} ${
            studioRotate ? "is-studio-rotate" : ""
          }`}
        >
          <img
            src={visual.src}
            alt=""
            aria-hidden="true"
            className="ui-fullbleed-ambient"
            referrerPolicy="no-referrer"
          />
          <img
            src={visual.src}
            alt={`${characterName} full-screen portrait`}
            className={`ui-fullbleed-portrait pose-${poseId} emotion-${emotionId}`}
            style={portraitTransform ? { transform: portraitTransform } : undefined}
            referrerPolicy="no-referrer"
          />
          <div className="ui-fullbleed-scrim" />
        </div>
      )}

      {!isShowing3D && !showPedestal && (
        <>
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
            className={`ui-ref-fullbody pose-${poseId} emotion-${emotionId} ${
              isSpeaking ? "is-speaking" : ""
            }`}
            style={{
              backgroundImage: `url(${visual.src})`,
              backgroundSize: visual.size,
              backgroundPosition: visual.pos,
            }}
          />
        </>
      )}

      {/* Glowing purple neon floor pedestal ring in Character Studio mode */}
      {showPedestal && (
        <div className="st-pedestal-wrap" aria-hidden="true">
          <div className="st-pedestal-outer" />
          <div className="st-pedestal-inner" />
        </div>
      )}

      {/* Loading progress badge (only while actively fetching/parsing a GLB) */}
      {(loadState.status === "checking" || loadState.status === "loading") && (
        <div className="ui-3d-loading" role="status" aria-live="polite">
          <Loader2 size={12} className="ui-spin" />
          <span>
            {loadState.status === "loading"
              ? `Loading ${characterName} 3D… ${loadState.progress}%`
              : `Checking ${characterName} 3D…`}
          </span>
        </div>
      )}

      {/* Compact non-blocking error banner if GLB is corrupt/failed to parse */}
      {loadState.status === "error" && loadState.message && (
        <div className="ui-3d-error" role="alert">
          {loadState.message}
        </div>
      )}

      {/* Compact Zoom / Reset Camera controls (ONLY shown when a real 3D GLB is rendered) */}
      {isShowing3D && loadState.status === "ready" && (
        <div className="ui-3d-cam-controls" aria-label="3D Camera Controls">
          <button
            type="button"
            aria-label="Zoom In"
            onClick={() => controlsApiRef.current?.zoomIn()}
          >
            <ZoomIn size={13} />
          </button>
          <button
            type="button"
            aria-label="Zoom Out"
            onClick={() => controlsApiRef.current?.zoomOut()}
          >
            <ZoomOut size={13} />
          </button>
          <button
            type="button"
            aria-label="Reset Camera"
            onClick={() => controlsApiRef.current?.reset()}
          >
            <RotateCcw size={12} />
          </button>
        </div>
      )}

      <div className="ui-bg-tint" style={{ pointerEvents: "none" }} />
    </div>
  );
}
