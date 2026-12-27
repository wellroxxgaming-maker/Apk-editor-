import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import {
  BedDouble,
  Camera,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  FileJson,
  FolderArchive,
  Gamepad2,
  Map as MapIcon,
  MonitorPlay,
  Move,
  PackagePlus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  Scaling,
  Search,
  Trash2,
  Upload,
  Volume2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  AnimationPreset,
  CabinScreenMode,
  CargoLoadConfig,
  CargoLoadType,
  FilePatch,
  LightingPreset,
  LoadedArchive,
  StudioAssetCategory,
  StudioSceneObject,
  VehicleCabinConfig,
} from '../types/workspace';
import {
  STUDIO_PRESETS,
  buildAtmosphereSkyDome,
  buildProceduralAsset,
  disposeGroup,
} from '../lib/studioModels';
import {
  classifyFilePath,
  extractEntryBytes,
  formatBytes,
  getFileName,
  saveBlobToDownloadsDirect,
} from '../lib/zipEngine';

interface Studio3DWorkspaceProps {
  objects: StudioSceneObject[];
  onChangeObjects: React.Dispatch<React.SetStateAction<StudioSceneObject[]>>;
  onInjectPatch: (patch: FilePatch) => void;
  darkMode: boolean;
  archive?: LoadedArchive | null;
  patches?: Map<string, FilePatch>;
  onOpenFileInEditor?: (path: string) => void;
}

type DockTab = 'apk' | 'scene' | 'cabin' | 'look' | 'animate' | 'export';

type ApkAssetFilter =
  | 'all'
  | 'models'
  | 'trucks'
  | 'characters'
  | 'environment'
  | 'textures'
  | 'unity';

interface PendingSyncPrompt {
  sourceName: string;
  summary: string;
  patchFields: Partial<StudioSceneObject>;
  cabinPatch?: Partial<VehicleCabinConfig>;
}

const encoder = new TextEncoder();

// Module-level WebAudio helper & drive input scratch values (zero allocations inside tick)
let sharedAudioCtx: AudioContext | null = null;
function playSynthesizedTruckSound(kind: 'diesel_v8' | 'air_horn' | 'turbo_whine' | 'custom_audio') {
  try {
    const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;
    if (!sharedAudioCtx) sharedAudioCtx = new AudioCtor();
    if (sharedAudioCtx.state === 'suspended') sharedAudioCtx.resume();
    const ctx = sharedAudioCtx;
    const now = ctx.currentTime;

    if (kind === 'air_horn') {
      [220, 277.18].forEach((freq) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.14, now + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.75);
      });
    } else if (kind === 'turbo_whine') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(920, now);
      osc.frequency.exponentialRampToValueAtTime(2150, now + 0.35);
      osc.frequency.exponentialRampToValueAtTime(750, now + 0.7);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.75);
    } else {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(52, now);
      osc.frequency.linearRampToValueAtTime(92, now + 0.28);
      osc.frequency.linearRampToValueAtTime(58, now + 0.75);
      gain.gain.setValueAtTime(0.13, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.78);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.8);
    }
  } catch {
    // ignore WebAudio restrictions
  }
}

export const Studio3DWorkspace: React.FC<Studio3DWorkspaceProps> = ({
  objects,
  onChangeObjects,
  onInjectPatch,
  darkMode,
  archive = null,
  patches,
  onOpenFileInEditor,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const glbInputRef = useRef<HTMLInputElement>(null);
  const audioUploadRef = useRef<HTMLInputElement>(null);
  const apkReplaceInputRef = useRef<HTMLInputElement>(null);
  const [apkReplaceTarget, setApkReplaceTarget] = useState<string | null>(null);
  const [apkAssetFilter, setApkAssetFilter] = useState<ApkAssetFilter>('all');
  const [apkAssetSearch, setApkAssetSearch] = useState('');
  const [loadingApkAsset, setLoadingApkAsset] = useState(false);
  const importedGroupsRef = useRef<Map<string, THREE.Group>>(new Map());
  const customAudioUrlRef = useRef<string | null>(null);

  const [selectedId, setSelectedId] = useState<string>(objects[1]?.id || objects[0]?.id || '');
  const [gizmoMode, setGizmoMode] = useState<'translate' | 'rotate' | 'scale'>('translate');
  const [lighting, setLighting] = useState<LightingPreset>(darkMode ? 'showroom' : 'studio');
  const [playing, setPlaying] = useState(true);
  const [dockOpen, setDockOpen] = useState(true);
  const [dockTab, setDockTab] = useState<DockTab>(archive ? 'apk' : 'scene');
  const [addCategory, setAddCategory] = useState<StudioAssetCategory>('vehicle');
  const [toast, setToast] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  // Controls binding & live driving state
  const [controlsBound, setControlsBound] = useState(true);
  const [customBindInput, setCustomBindInput] = useState('W/S Throttle · A/D Steer · H Horn · B Sleep');
  const [pendingSync, setPendingSync] = useState<PendingSyncPrompt | null>(null);

  const driveInputRef = useRef({
    forward: false,
    backward: false,
    left: false,
    right: false,
  });

  // Refs for stable WebGL loop without tearing down canvas
  const objectsRef = useRef(objects);
  objectsRef.current = objects;
  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;
  const playingRef = useRef(playing);
  playingRef.current = playing;
  const lightingRef = useRef(lighting);
  lightingRef.current = lighting;
  const gizmoModeRef = useRef(gizmoMode);
  gizmoModeRef.current = gizmoMode;
  const controlsBoundRef = useRef(controlsBound);
  controlsBoundRef.current = controlsBound;
  const onChangeObjectsRef = useRef(onChangeObjects);
  onChangeObjectsRef.current = onChangeObjects;

  const sceneApiRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    controls: OrbitControls;
    transformControls: TransformControls;
    contentRoot: THREE.Group;
    assetMap: Map<string, THREE.Group>;
    keyLight: THREE.DirectionalLight;
    hemiLight: THREE.HemisphereLight;
    rimLight: THREE.DirectionalLight;
    gridHelper: THREE.GridHelper;
    skyDome: THREE.Mesh;
    isSoftwareGl: boolean;
    maxAnisotropy: number;
    requestRender: () => void;
    syncObjects: () => void;
    applyLighting: (preset: LightingPreset) => void;
  } | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  useEffect(() => {
    return () => {
      if (customAudioUrlRef.current) URL.revokeObjectURL(customAudioUrlRef.current);
    };
  }, []);

  // Mount Three.js scene exactly once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 220);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.14;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xdbeafe);
    scene.fog = new THREE.Fog(0xdbeafe, 28, 76);

    let skyDome = buildAtmosphereSkyDome(lightingRef.current);
    scene.add(skyDome);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 140);
    camera.position.set(8.5, 5.2, 11.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.1, 0.6);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 0.8;
    controls.maxDistance = 54;
    controls.maxPolarAngle = Math.PI / 2 - 0.02;
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    controls.update();

    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x78716c, 0.92);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.25);
    keyLight.position.set(10, 16, 11);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(isSoftwareGl ? 512 : 2048, isSoftwareGl ? 512 : 2048);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 52;
    const d = 18;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.025;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.9);
    rimLight.position.set(-10, 8, -11);
    scene.add(rimLight);

    const gridHelper = new THREE.GridHelper(36, 36, 0x94a3b8, 0xcbd5e1);
    gridHelper.position.y = -0.02;
    scene.add(gridHelper);

    const contentRoot = new THREE.Group();
    scene.add(contentRoot);

    const transformControls = new TransformControls(camera, renderer.domElement);
    transformControls.setSize(0.75);
    transformControls.setMode(gizmoModeRef.current);
    scene.add(transformControls.getHelper());

    const assetMap = new Map<string, THREE.Group>();

    transformControls.addEventListener('dragging-changed', (ev) => {
      controls.enabled = !ev.value;
      if (!ev.value && transformControls.object) {
        const obj = transformControls.object;
        const id = obj.userData.sceneObjectId as string;
        if (id) {
          onChangeObjectsRef.current((prev) =>
            prev.map((item) =>
              item.id === id
                ? {
                    ...item,
                    position: [
                      Number(obj.position.x.toFixed(2)),
                      Number(obj.position.y.toFixed(2)),
                      Number(obj.position.z.toFixed(2)),
                    ],
                    rotation: [
                      Number(THREE.MathUtils.radToDeg(obj.rotation.x).toFixed(1)),
                      Number(THREE.MathUtils.radToDeg(obj.rotation.y).toFixed(1)),
                      Number(THREE.MathUtils.radToDeg(obj.rotation.z).toFixed(1)),
                    ],
                    scale: Number(Math.max(0.2, obj.scale.x).toFixed(2)),
                  }
                : item,
            ),
          );
        }
      }
    });

    const applyLighting = (preset: LightingPreset) => {
      scene.remove(skyDome);
      skyDome.geometry.dispose();
      const oldMat = skyDome.material as THREE.MeshBasicMaterial;
      oldMat.map?.dispose();
      oldMat.dispose();
      skyDome = buildAtmosphereSkyDome(preset);
      scene.add(skyDome);

      if (preset === 'showroom') {
        scene.background = new THREE.Color(0x0b0f17);
        scene.fog = new THREE.Fog(0x0b0f17, 28, 76);
        hemiLight.color.setHex(0x60a5fa);
        hemiLight.groundColor.setHex(0x0f172a);
        hemiLight.intensity = 0.68;
        keyLight.color.setHex(0xf8fafc);
        keyLight.intensity = 2.15;
        rimLight.color.setHex(0x3b82f6);
        rimLight.intensity = 1.5;
      } else if (preset === 'sunset') {
        scene.background = new THREE.Color(0xfde6d2);
        scene.fog = new THREE.Fog(0xfde6d2, 28, 76);
        hemiLight.color.setHex(0xfed7aa);
        hemiLight.groundColor.setHex(0x78716c);
        hemiLight.intensity = 0.9;
        keyLight.color.setHex(0xfb923c);
        keyLight.intensity = 2.5;
        rimLight.color.setHex(0x93c5fd);
        rimLight.intensity = 0.85;
      } else {
        scene.background = new THREE.Color(0xdbeafe);
        scene.fog = new THREE.Fog(0xdbeafe, 28, 76);
        hemiLight.color.setHex(0xdbeafe);
        hemiLight.groundColor.setHex(0x78716c);
        hemiLight.intensity = 0.92;
        keyLight.color.setHex(0xfff7ed);
        keyLight.intensity = 2.25;
        rimLight.color.setHex(0x93c5fd);
        rimLight.intensity = 0.95;
      }
      if (sceneApiRef.current) sceneApiRef.current.skyDome = skyDome;
    };

    const applyCharacterStaticPose = (grp: THREE.Group, cfg: StudioSceneObject) => {
      if (cfg.category !== 'character') return;
      if (cfg.animation === 'sleep') {
        grp.rotation.x = -Math.PI / 2;
        grp.position.y = Math.max(cfg.position[1], 0.25);
        grp.traverse((child) => {
          const role = child.userData.animRole;
          if (role === 'leftLeg' || role === 'rightLeg' || role === 'leftArm' || role === 'rightArm') {
            child.rotation.set(0, 0, 0);
          }
        });
      } else if (cfg.animation === 'sit') {
        grp.rotation.x = 0;
        grp.traverse((child) => {
          const role = child.userData.animRole;
          if (role === 'leftLeg' || role === 'rightLeg') child.rotation.set(-Math.PI / 2.2, 0, 0);
          if (role === 'leftArm' || role === 'rightArm') child.rotation.set(-Math.PI / 2.5, 0, 0);
        });
      }
    };

    const syncObjects = () => {
      const current = objectsRef.current;
      const validIds = new Set(current.map((o) => o.id));

      for (const [id, group] of assetMap.entries()) {
        if (!validIds.has(id)) {
          if (transformControls.object === group) transformControls.detach();
          contentRoot.remove(group);
          disposeGroup(group);
          assetMap.delete(id);
        }
      }

      current.forEach((cfg) => {
        const imported = importedGroupsRef.current.get(cfg.id);
        if (imported) {
          imported.position.set(cfg.position[0], cfg.position[1], cfg.position[2]);
          imported.rotation.set(
            THREE.MathUtils.degToRad(cfg.rotation[0]),
            THREE.MathUtils.degToRad(cfg.rotation[1]),
            THREE.MathUtils.degToRad(cfg.rotation[2]),
          );
          imported.scale.setScalar(cfg.scale);
          imported.visible = cfg.visible;
          imported.userData.baseY = cfg.position[1];
          imported.userData.baseRotY = THREE.MathUtils.degToRad(cfg.rotation[1]);
          if (!assetMap.has(cfg.id)) {
            contentRoot.add(imported);
            assetMap.set(cfg.id, imported);
          }
          return;
        }
        const prev = assetMap.get(cfg.id);
        if (prev) {
          if (transformControls.object === prev) transformControls.detach();
          contentRoot.remove(prev);
          disposeGroup(prev);
        }
        const rebuilt = buildProceduralAsset(cfg, { isSoftwareGl, maxAnisotropy });
        rebuilt.userData.baseY = cfg.position[1];
        rebuilt.userData.baseRotY = THREE.MathUtils.degToRad(cfg.rotation[1]);
        applyCharacterStaticPose(rebuilt, cfg);
        contentRoot.add(rebuilt);
        assetMap.set(cfg.id, rebuilt);
      });

      const activeGroup = assetMap.get(selectedIdRef.current);
      if (activeGroup && activeGroup.visible) {
        transformControls.attach(activeGroup);
      } else {
        transformControls.detach();
      }
      transformControls.setMode(gizmoModeRef.current);
    };

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const requestRender = () => {
      if (disposed || playingRef.current) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        controls.update();
        renderer.render(scene, camera);
        const done = () => {
          renderBusy = false;
          if (renderDirty) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    controls.addEventListener('change', requestRender);
    transformControls.addEventListener('change', requestRender);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 5) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(contentRoot.children, true);
      if (hits.length > 0) {
        const hitId = hits[0].object.userData.sceneObjectId as string | undefined;
        if (hitId) {
          setSelectedId(hitId);
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const handleResize = () => {
      if (!container) return;
      const w = Math.max(container.clientWidth, 320);
      const h = Math.max(container.clientHeight, 220);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    const resizeObs = new ResizeObserver(handleResize);
    resizeObs.observe(container);

    applyLighting(lightingRef.current);
    syncObjects();
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let prevTime = performance.now();
    let elapsed = 0;

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - prevTime) / 1000);
      prevTime = now;

      if (playingRef.current) {
        elapsed += dt;

        // Apply active drive controls to selected vehicle (or primary truck)
        const di = driveInputRef.current;
        if (controlsBoundRef.current && (di.forward || di.backward || di.left || di.right)) {
          const curList = objectsRef.current;
          const activeCfg =
            curList.find((o) => o.id === selectedIdRef.current && o.category === 'vehicle') ||
            curList.find((o) => o.category === 'vehicle');
          const driveGrp = activeCfg ? assetMap.get(activeCfg.id) : undefined;
          if (driveGrp && activeCfg) {
            const steerDir = (di.left ? 1 : 0) - (di.right ? 1 : 0);
            const throttleDir = (di.forward ? 1 : 0) - (di.backward ? 1 : 0);
            if (steerDir !== 0 && throttleDir !== 0) {
              driveGrp.rotation.y += steerDir * throttleDir * 1.45 * dt;
            } else if (steerDir !== 0) {
              driveGrp.rotation.y += steerDir * 1.1 * dt;
            }
            if (throttleDir !== 0) {
              const spd = 4.8 * throttleDir * dt;
              driveGrp.position.x = THREE.MathUtils.clamp(
                driveGrp.position.x + Math.sin(driveGrp.rotation.y) * spd,
                -15.5,
                15.5,
              );
              driveGrp.position.z = THREE.MathUtils.clamp(
                driveGrp.position.z + Math.cos(driveGrp.rotation.y) * spd,
                -15.5,
                15.5,
              );
              driveGrp.traverse((ch) => {
                if (ch.userData.animRole === 'wheel') ch.rotation.x += throttleDir * 7 * dt;
              });
            }
          }
        }

        let activeDoorAngle = 0;
        let hasDoorDriver = false;
        const primaryTruckCfg = objectsRef.current.find((o) => o.presetId === 'euro_truck');
        const primaryTruckGrp = primaryTruckCfg ? assetMap.get(primaryTruckCfg.id) : undefined;

        objectsRef.current.forEach((cfg) => {
          const grp = assetMap.get(cfg.id);
          if (!grp || (transformControls.dragging && transformControls.object === grp)) {
            return;
          }
          const t = elapsed * cfg.animationSpeed;
          const amp = cfg.animationAmplitude;
          const baseY = (grp.userData.baseY as number) || 0;
          const baseRotY = (grp.userData.baseRotY as number) || 0;

          if (cfg.category === 'character') {
            if (cfg.animation === 'enter_truck' || cfg.animation === 'exit_truck') {
              hasDoorDriver = true;
              const rawPhase = ((t * 0.145) % 1.0 + 1.0) % 1.0;
              const p = cfg.animation === 'exit_truck' ? 1.0 - rawPhase : rawPhase;
              const tx = primaryTruckGrp ? primaryTruckGrp.position.x : 0;
              const ty = primaryTruckGrp ? primaryTruckGrp.position.y : 0;
              const tz = primaryTruckGrp ? primaryTruckGrp.position.z : 3.2;
              const tYaw = primaryTruckGrp ? primaryTruckGrp.rotation.y : 0;
              const cosY = Math.cos(tYaw);
              const sinY = Math.sin(tYaw);

              let lx = -2.65;
              let ly = 0;
              let lz = 1.48;
              let faceRelYaw = Math.PI / 2;
              let walkSwing = 0;
              let leftLegX = 0;
              let rightLegX = 0;
              let leftArmX = 0;
              let rightArmX = 0;
              let armReach = 0;

              if (p < 0.22) {
                const u = p / 0.22;
                lx = -2.65 + u * 0.96;
                walkSwing = Math.sin(u * Math.PI * 3.5) * 0.48;
                leftLegX = walkSwing;
                rightLegX = -walkSwing;
                leftArmX = -walkSwing * 0.7;
                rightArmX = walkSwing * 0.7;
                activeDoorAngle = 0;
              } else if (p < 0.38) {
                const u = (p - 0.22) / 0.16;
                lx = -1.69;
                activeDoorAngle = u * 1.12;
                armReach = Math.sin(u * Math.PI) * 1.1;
                rightArmX = -armReach;
              } else if (p < 0.62) {
                const u = (p - 0.38) / 0.24;
                lx = -1.69 + u * 0.56;
                ly = u * 1.12;
                lz = 1.48 + Math.sin(u * Math.PI) * 0.08;
                activeDoorAngle = 1.12;
                const climb = Math.sin(u * Math.PI * 2.5);
                leftLegX = Math.max(0, climb) * -0.78;
                rightLegX = Math.max(0, -climb) * -0.78;
                leftArmX = -1.05;
                rightArmX = -0.82;
              } else if (p < 0.78) {
                const u = (p - 0.62) / 0.16;
                lx = -1.13 + u * 0.57;
                ly = 1.12 + u * 0.12;
                lz = 1.52;
                faceRelYaw = (Math.PI / 2) * (1 - u);
                activeDoorAngle = 1.12 * (1 - u * 0.25);
                leftLegX = -0.85 * u;
                rightLegX = -0.85 * u;
                leftArmX = -1.15;
                rightArmX = -1.15;
              } else {
                const u = (p - 0.78) / 0.22;
                const closeU = Math.min(1, u * 1.65);
                lx = -0.56;
                ly = 1.24;
                lz = 1.55;
                faceRelYaw = 0;
                activeDoorAngle = 0.84 * (1 - closeU);
                leftLegX = -Math.PI / 2.25;
                rightLegX = -Math.PI / 2.25;
                leftArmX = -Math.PI / 2.5 + Math.sin(t * 1.8) * 0.05;
                rightArmX = -Math.PI / 2.5 - Math.sin(t * 1.8) * 0.05;
              }

              grp.rotation.set(0, tYaw + faceRelYaw, 0);
              grp.position.set(
                tx + lx * cosY + lz * sinY,
                ty + ly,
                tz - lx * sinY + lz * cosY,
              );
              const breath = Math.sin(t * 2.1);
              grp.traverse((child) => {
                const role = child.userData.animRole;
                if (role === 'leftLeg') child.rotation.set(leftLegX, 0, 0);
                else if (role === 'rightLeg') child.rotation.set(rightLegX, 0, 0);
                else if (role === 'leftArm') child.rotation.set(leftArmX, 0, 0);
                else if (role === 'rightArm') child.rotation.set(rightArmX, 0, 0);
                else if (role === 'chest') {
                  child.scale.set(1 + breath * 0.022, 1 + breath * 0.014, 1 + breath * 0.06);
                } else if (role === 'head') {
                  child.rotation.y = Math.sin(t * 1.2) * 0.1;
                }
              });
              return;
            }

            if (cfg.animation === 'sleep') {
              const breath = Math.sin(t * 1.8) * amp;
              grp.rotation.x = -Math.PI / 2;
              grp.position.y = Math.max(baseY, 0.25);
              grp.traverse((child) => {
                const role = child.userData.animRole;
                if (role === 'chest') {
                  child.scale.set(1 + breath * 0.025, 1 + breath * 0.015, 1 + breath * 0.07);
                } else if (role === 'leftLeg' || role === 'rightLeg' || role === 'leftArm' || role === 'rightArm') {
                  child.rotation.set(0, 0, 0);
                }
              });
              return;
            }
            grp.rotation.x = 0;
            if (cfg.animation === 'breath_idle') {
              const breath = Math.sin(t * 2.0) * amp;
              grp.position.y = baseY;
              grp.traverse((child) => {
                const role = child.userData.animRole;
                if (role === 'chest') {
                  child.scale.set(1 + breath * 0.028, 1 + breath * 0.018, 1 + breath * 0.075);
                } else if (role === 'leftArm') {
                  child.rotation.set(0, 0, -0.05 - breath * 0.04);
                } else if (role === 'rightArm') {
                  child.rotation.set(0, 0, 0.05 + breath * 0.04);
                } else if (role === 'leftLeg' || role === 'rightLeg') {
                  child.rotation.set(0, 0, 0);
                } else if (role === 'head') {
                  child.rotation.y = Math.sin(t * 0.9) * 0.14 * amp;
                  child.rotation.x = Math.sin(t * 1.9) * 0.04 * amp;
                }
              });
              return;
            }
            if (cfg.animation === 'sit') {
              const breath = Math.sin(t * 1.9) * amp;
              grp.position.y = baseY;
              grp.traverse((child) => {
                const role = child.userData.animRole;
                if (role === 'leftLeg' || role === 'rightLeg') child.rotation.set(-Math.PI / 2.2, 0, 0);
                if (role === 'leftArm' || role === 'rightArm') {
                  child.rotation.set(-Math.PI / 2.5 + Math.sin(t * 1.5) * 0.08 * amp, 0, 0);
                }
                if (role === 'chest') {
                  child.scale.set(1 + breath * 0.022, 1 + breath * 0.014, 1 + breath * 0.06);
                }
                if (role === 'head') child.rotation.y = Math.sin(t * 1.2) * 0.1 * amp;
              });
              return;
            }
          }

          if (cfg.animation === 'none') return;

          if (cfg.animation === 'turntable') {
            grp.rotation.y = baseRotY + t * 0.65;
          } else if (cfg.animation === 'idle') {
            grp.position.y = baseY + Math.sin(t * 2.2) * 0.08 * amp;
          } else if (cfg.animation === 'drive') {
            grp.traverse((child) => {
              if (child.userData.animRole === 'wheel') {
                child.rotation.x += dt * 4.5 * cfg.animationSpeed;
              } else if (child.userData.animRole === 'body') {
                child.position.y = Math.sin(t * 9.0) * 0.014 * amp;
              }
            });
          } else if (cfg.animation === 'walk') {
            grp.traverse((child) => {
              const role = child.userData.animRole;
              if (role === 'leftLeg') child.rotation.x = Math.sin(t * 4.2) * 0.45 * amp;
              if (role === 'rightLeg') child.rotation.x = -Math.sin(t * 4.2) * 0.45 * amp;
              if (role === 'leftArm') child.rotation.x = -Math.sin(t * 4.2) * 0.36 * amp;
              if (role === 'rightArm') child.rotation.x = Math.sin(t * 4.2) * 0.36 * amp;
              if (role === 'head') child.rotation.y = Math.sin(t * 2.1) * 0.14 * amp;
            });
            grp.position.y = baseY + Math.abs(Math.sin(t * 4.2)) * 0.04 * amp;
          } else if (cfg.animation === 'wave') {
            grp.traverse((child) => {
              const role = child.userData.animRole;
              if (role === 'rightArm') {
                child.rotation.z = 2.35 + Math.sin(t * 5.0) * 0.35 * amp;
                child.rotation.x = -0.2;
              } else if (role === 'leftArm') {
                child.rotation.set(0, 0, 0);
              } else if (role === 'leftLeg' || role === 'rightLeg') {
                child.rotation.set(0, 0, 0);
              } else if (role === 'head') {
                child.rotation.y = Math.sin(t * 1.8) * 0.2 * amp;
              }
            });
          } else if (cfg.animation === 'pulse') {
            grp.traverse((child) => {
              if (child.userData.animRole === 'beacon' && child instanceof THREE.Mesh) {
                const mat = child.material as THREE.MeshStandardMaterial;
                mat.emissiveIntensity = 1.0 + Math.sin(t * 4.0) * 0.8 * amp;
              }
            });
          }
        });

        // Drive hinged left door on the primary Euro truck smoothly
        if (primaryTruckGrp) {
          primaryTruckGrp.traverse((ch) => {
            if (ch.userData.animRole === 'leftDoor') {
              const targetAngle = hasDoorDriver ? activeDoorAngle : 0;
              ch.rotation.y += (targetAngle - ch.rotation.y) * Math.min(1, dt * 10);
            }
          });
        }

        controls.update();
        renderer.render(scene, camera);
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    sceneApiRef.current = {
      scene,
      camera,
      renderer,
      controls,
      transformControls,
      contentRoot,
      assetMap,
      keyLight,
      hemiLight,
      rimLight,
      gridHelper,
      skyDome,
      isSoftwareGl,
      maxAnisotropy,
      requestRender,
      syncObjects,
      applyLighting,
    };

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObs.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      transformControls.dispose();
      envTarget.dispose();
      skyDome.geometry.dispose();
      const sMat = skyDome.material as THREE.MeshBasicMaterial;
      sMat.map?.dispose();
      sMat.dispose();
      assetMap.forEach((grp) => disposeGroup(grp));
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneApiRef.current = null;
    };
  }, []);

  useEffect(() => {
    const api = sceneApiRef.current;
    if (!api) return;
    api.syncObjects();
    api.requestRender();
  }, [objects]);

  useEffect(() => {
    const api = sceneApiRef.current;
    if (!api) return;
    const grp = api.assetMap.get(selectedId);
    if (grp && grp.visible) {
      api.transformControls.attach(grp);
    } else {
      api.transformControls.detach();
    }
    api.transformControls.setMode(gizmoMode);
    api.requestRender();
  }, [selectedId, gizmoMode]);

  useEffect(() => {
    const api = sceneApiRef.current;
    if (!api) return;
    api.applyLighting(lighting);
    api.requestRender();
  }, [lighting]);

  // Auto-sync 3D scene edits (trucks, drivers, animations, cargo loads & weights) into APK patch queue
  const hasAutoSyncedRef = useRef(false);
  const onInjectPatchRef = useRef(onInjectPatch);
  onInjectPatchRef.current = onInjectPatch;
  useEffect(() => {
    if (!hasAutoSyncedRef.current) {
      hasAutoSyncedRef.current = true;
      return;
    }
    const timer = window.setTimeout(() => {
      const now = Date.now();
      const worldBytes = encoder.encode(
        JSON.stringify(
          {
            lightingPreset: lighting,
            updatedAt: new Date(now).toISOString(),
            objects,
          },
          null,
          2,
        ),
      );
      onInjectPatchRef.current({
        path: 'assets/scenes/world_layout.json',
        kind: 'added',
        data: worldBytes,
        mimeType: 'application/json',
        note: `Auto-synced ${objects.length} 3D objects & animations`,
        updatedAt: now,
        newSize: worldBytes.byteLength,
        category: 'text',
      });

      const deliveries = objects
        .filter((o) => o.presetId === 'cargo_trailer' || o.cargoConfig)
        .map((t) => ({
          id: t.id,
          name: t.name,
          cargoType: t.cargoConfig?.cargoType || 'empty',
          cargoWeightTons: t.cargoConfig?.cargoWeightTons ?? 0,
          deliveryRoute: t.cargoConfig?.deliveryRoute || 'Munich → Berlin',
        }));
      const delivBytes = encoder.encode(
        JSON.stringify({ updatedAt: new Date(now).toISOString(), deliveries }, null, 2),
      );
      onInjectPatchRef.current({
        path: 'assets/config/deliveries.json',
        kind: 'added',
        data: delivBytes,
        mimeType: 'application/json',
        note: `Auto-synced ${deliveries.length} trailer cargo loads`,
        updatedAt: now,
        newSize: delivBytes.byteLength,
        category: 'text',
      });

      const vehicles = objects
        .filter((o) => o.category === 'vehicle')
        .map((v) => ({
          id: v.id,
          name: v.name,
          presetId: v.presetId,
          primaryColor: v.primaryColor,
          secondaryColor: v.secondaryColor,
          animation: v.animation,
          cabinConfig: v.cabinConfig || null,
          cargoConfig: v.cargoConfig || null,
        }));
      const vehBytes = encoder.encode(
        JSON.stringify({ updatedAt: new Date(now).toISOString(), vehicles }, null, 2),
      );
      onInjectPatchRef.current({
        path: 'assets/config/vehicles.json',
        kind: 'added',
        data: vehBytes,
        mimeType: 'application/json',
        note: `Auto-synced ${vehicles.length} vehicles`,
        updatedAt: now,
        newSize: vehBytes.byteLength,
        category: 'text',
      });
    }, 650);
    return () => window.clearTimeout(timer);
  }, [objects, lighting]);

  // Keyboard shortcuts (plus live WASD/Arrows driving when bound)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const key = e.key.toLowerCase();

      if (controlsBoundRef.current) {
        if (key === 'w' || e.key === 'ArrowUp') {
          driveInputRef.current.forward = true;
          setPlaying(true);
          return;
        }
        if (key === 's' || e.key === 'ArrowDown') {
          driveInputRef.current.backward = true;
          setPlaying(true);
          return;
        }
        if (key === 'a' || e.key === 'ArrowLeft') {
          driveInputRef.current.left = true;
          setPlaying(true);
          return;
        }
        if (key === 'd' || e.key === 'ArrowRight') {
          driveInputRef.current.right = true;
          setPlaying(true);
          return;
        }
      }

      if (key === 'h') setDockOpen((v) => !v);
      else if (key === 'g') setGizmoMode('translate');
      else if (key === 'r') setGizmoMode('rotate');
      else if (key === 'Delete' || key === 'Backspace') {
        const activeId = selectedIdRef.current;
        if (activeId) {
          importedGroupsRef.current.delete(activeId);
          onChangeObjectsRef.current((prev) => prev.filter((o) => o.id !== activeId));
          setSelectedId('');
        }
      } else if (e.code === 'Space') {
        e.preventDefault();
        setPlaying((p) => !p);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (key === 'w' || e.key === 'ArrowUp') driveInputRef.current.forward = false;
      if (key === 's' || e.key === 'ArrowDown') driveInputRef.current.backward = false;
      if (key === 'a' || e.key === 'ArrowLeft') driveInputRef.current.left = false;
      if (key === 'd' || e.key === 'ArrowRight') driveInputRef.current.right = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  const zoomCamera = (factor: number) => {
    const api = sceneApiRef.current;
    if (!api) return;
    const offset = api.camera.position.clone().sub(api.controls.target);
    const nextLen = THREE.MathUtils.clamp(
      offset.length() * factor,
      api.controls.minDistance,
      api.controls.maxDistance,
    );
    offset.setLength(nextLen);
    api.camera.position.copy(api.controls.target).add(offset);
    api.controls.update();
    api.requestRender();
  };

  const resetCamera = () => {
    const api = sceneApiRef.current;
    if (!api) return;
    api.camera.position.set(8.5, 5.2, 11.2);
    api.controls.target.set(0, 1.1, 0.6);
    api.controls.update();
    api.requestRender();
  };

  const focusFullWorldMap = () => {
    const api = sceneApiRef.current;
    if (!api) return;
    api.camera.position.set(0, 26, 29);
    api.controls.target.set(0, 0, 0);
    api.controls.update();
    api.requestRender();
    showToast('Full 3D World Map overview');
  };

  const focusTruckCabInterior = () => {
    const api = sceneApiRef.current;
    if (!api) return;
    const truck =
      (selectedObj?.presetId === 'euro_truck' ? selectedObj : null) ||
      objects.find((o) => o.presetId === 'euro_truck') ||
      objects.find((o) => o.category === 'vehicle');
    if (!truck) {
      showToast('Add a Euro Semi Truck first to view inside cabin');
      return;
    }
    setSelectedId(truck.id);
    const grp = api.assetMap.get(truck.id);
    const p = grp ? grp.position : new THREE.Vector3(...truck.position);
    const yaw = grp ? grp.rotation.y : THREE.MathUtils.degToRad(truck.rotation[1]);
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    const toWorld = (lx: number, ly: number, lz: number) =>
      new THREE.Vector3(p.x + lx * cos + lz * sin, p.y + ly, p.z - lx * sin + lz * cos);

    // Position camera inside/beside sleeper looking forward at steering wheel & dashboard screen
    api.camera.position.copy(toWorld(0.45, 2.48, 0.95));
    api.controls.target.copy(toWorld(-0.12, 2.1, 2.02));
    api.controls.update();
    api.requestRender();
    showToast(`Cab Interior View · ${truck.name}`);
  };

  const selectedObj = objects.find((o) => o.id === selectedId) || objects[0] || null;
  const vehiclesList = objects.filter((o) => o.category === 'vehicle');

  const promptAllVehiclesSyncIfNeeded = (
    targetObj: StudioSceneObject,
    summary: string,
    patchFields: Partial<StudioSceneObject>,
    cabinPatch?: Partial<VehicleCabinConfig>,
  ) => {
    if (targetObj.category === 'vehicle' && vehiclesList.length >= 2) {
      setPendingSync({
        sourceName: targetObj.name,
        summary,
        patchFields,
        cabinPatch,
      });
    }
  };

  const applyPendingSyncToAll = () => {
    if (!pendingSync) return;
    onChangeObjects((prev) =>
      prev.map((item) => {
        if (item.category !== 'vehicle') return item;
        return {
          ...item,
          ...pendingSync.patchFields,
          cabinConfig: pendingSync.cabinPatch
            ? {
                screenMode: item.cabinConfig?.screenMode || 'split',
                youtubeUrl: item.cabinConfig?.youtubeUrl || 'https://www.youtube.com/embed/jfKfPfyJRdk',
                mapRegion: item.cabinConfig?.mapRegion || 'Munich — Berlin Highway',
                audioPreset: item.cabinConfig?.audioPreset || 'diesel_v8',
                controlScheme: item.cabinConfig?.controlScheme || 'steering_pedals',
                ...pendingSync.cabinPatch,
              }
            : item.cabinConfig,
        };
      }),
    );
    showToast(`Applied "${pendingSync.summary}" to all ${vehiclesList.length} vehicles`);
    setPendingSync(null);
  };

  const updateSelected = (
    patch: Partial<StudioSceneObject>,
    syncSummary?: string,
  ) => {
    if (!selectedObj) return;
    onChangeObjects((prev) =>
      prev.map((item) => (item.id === selectedObj.id ? { ...item, ...patch } : item)),
    );
    if (syncSummary) {
      promptAllVehiclesSyncIfNeeded(selectedObj, syncSummary, patch);
    }
  };

  const updateSelectedCabin = (
    cabinPatch: Partial<VehicleCabinConfig>,
    syncSummary?: string,
  ) => {
    const target =
      selectedObj && (selectedObj.category === 'vehicle' || selectedObj.presetId === 'cabin_screen')
        ? selectedObj
        : vehiclesList[0] || selectedObj;
    if (!target) return;

    const mergedCabin: VehicleCabinConfig = {
      screenMode: target.cabinConfig?.screenMode || 'split',
      youtubeUrl: target.cabinConfig?.youtubeUrl || 'https://www.youtube.com/embed/jfKfPfyJRdk',
      mapRegion: target.cabinConfig?.mapRegion || 'Munich — Berlin Highway',
      audioPreset: target.cabinConfig?.audioPreset || 'diesel_v8',
      controlScheme: target.cabinConfig?.controlScheme || 'steering_pedals',
      ...cabinPatch,
    };

    onChangeObjects((prev) =>
      prev.map((item) => (item.id === target.id ? { ...item, cabinConfig: mergedCabin } : item)),
    );

    // Sync Cabin Screen / Config straight into APK patch queue too
    const screenBytes = encoder.encode(
      JSON.stringify(
        {
          activeVehicle: target.name,
          cabinConfig: mergedCabin,
          updatedAt: new Date().toISOString(),
        },
        null,
        2,
      ),
    );
    onInjectPatch({
      path: 'assets/config/vehicle_screens.json',
      kind: 'added',
      data: screenBytes,
      mimeType: 'application/json',
      note: 'Updated cabin screen & vehicle audio/controls config',
      updatedAt: Date.now(),
      newSize: screenBytes.byteLength,
      category: 'text',
    });

    if (syncSummary) {
      promptAllVehiclesSyncIfNeeded(target, syncSummary, {}, cabinPatch);
    }
  };

  const addPresetToScene = (presetId: string) => {
    const preset = STUDIO_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const newId = `obj-${preset.id}-${Date.now().toString(36).slice(-4)}`;
    let spawnPos: [number, number, number] = [0, 0, 0];
    if (preset.category !== 'interior') {
      const nonBaseCount = objects.filter((o) => o.category !== 'interior').length;
      const laneIdx = nonBaseCount % 3;
      const rowIdx = Math.floor(nonBaseCount / 3);
      const offsetX = Number(((laneIdx - 1) * 4.2).toFixed(2));
      const offsetZ = Number((preset.id === 'cargo_trailer' ? -3.4 - rowIdx * 2.8 : rowIdx * 3.4).toFixed(2));
      spawnPos = [offsetX, 0, offsetZ];
    }
    const newObj: StudioSceneObject = {
      id: newId,
      name: preset.label,
      category: preset.category,
      presetId: preset.id,
      position: spawnPos,
      rotation: [0, 0, 0],
      scale: preset.defaultScale,
      primaryColor: preset.defaultPrimary,
      secondaryColor: preset.defaultSecondary,
      roughness: 0.35,
      metalness: preset.category === 'vehicle' ? 0.72 : 0.25,
      emissiveIntensity: 0.8,
      animation: preset.defaultAnim,
      animationSpeed: 1,
      animationAmplitude: 1,
      visible: true,
      cabinConfig:
        preset.category === 'vehicle' || preset.id === 'cabin_screen'
          ? {
              screenMode: 'split',
              youtubeUrl: 'https://www.youtube.com/embed/jfKfPfyJRdk',
              mapRegion: 'Munich — Berlin Highway',
              audioPreset: 'diesel_v8',
              controlScheme: 'steering_pedals',
            }
          : undefined,
      cargoConfig:
        preset.id === 'cargo_trailer'
          ? {
              cargoType: 'pallets',
              cargoWeightTons: 18,
              deliveryRoute: 'Munich → Berlin',
            }
          : undefined,
    };
    onChangeObjects((prev) => [...prev, newObj]);
    setSelectedId(newId);
    showToast(`Added ${preset.label} to scene`);
  };

  const triggerDriverTruckAction = (mode: 'enter_truck' | 'exit_truck') => {
    const truck = objects.find((o) => o.presetId === 'euro_truck');
    if (!truck) {
      addPresetToScene('euro_truck');
    }
    const driver = objects.find((o) => o.category === 'character');
    if (driver) {
      onChangeObjects((prev) =>
        prev.map((o) => (o.id === driver.id ? { ...o, animation: mode } : o)),
      );
      setSelectedId(driver.id);
    } else {
      const id = `obj-driver-${Date.now().toString(36).slice(-4)}`;
      onChangeObjects((prev) => [
        ...prev,
        {
          id,
          name: 'Truck Driver',
          category: 'character',
          presetId: 'street_racer',
          position: [2.4, 0, 3.6],
          rotation: [0, -35, 0],
          scale: 1,
          primaryColor: '#18181b',
          secondaryColor: '#2563eb',
          roughness: 0.55,
          metalness: 0.25,
          emissiveIntensity: 0.7,
          animation: mode,
          animationSpeed: 1,
          animationAmplitude: 1,
          visible: true,
        },
      ]);
      setSelectedId(id);
    }
    setPlaying(true);
    const api = sceneApiRef.current;
    if (api && truck) {
      api.camera.position.set(truck.position[0] - 5.2, 3.1, truck.position[2] + 3.6);
      api.controls.target.set(truck.position[0] - 0.9, 1.55, truck.position[2] + 1.5);
      api.controls.update();
      api.requestRender();
    }
    showToast(
      mode === 'enter_truck'
        ? 'Driver walking up steps, opening door & entering cab'
        : 'Driver opening door, climbing down & exiting cab',
    );
  };

  const updateSelectedCargo = (cargoPatch: Partial<CargoLoadConfig>) => {
    const target =
      (selectedObj?.presetId === 'cargo_trailer' ? selectedObj : null) ||
      objects.find((o) => o.presetId === 'cargo_trailer');
    if (!target) {
      addPresetToScene('cargo_trailer');
      return;
    }
    const merged: CargoLoadConfig = {
      cargoType: target.cargoConfig?.cargoType || 'container',
      cargoWeightTons: target.cargoConfig?.cargoWeightTons ?? 24,
      deliveryRoute: target.cargoConfig?.deliveryRoute || 'Munich → Berlin',
      ...cargoPatch,
    };
    onChangeObjects((prev) =>
      prev.map((item) => (item.id === target.id ? { ...item, cargoConfig: merged } : item)),
    );
    showToast(`Cargo updated: ${merged.cargoType} · ${merged.cargoWeightTons}t`);
  };

  const handleLieDriverOnBed = () => {
    const sleeper = objects.find((o) => o.presetId === 'sleeping_bunk');
    const driver = objects.find((o) => o.category === 'character');
    const targetPos: [number, number, number] = sleeper
      ? [sleeper.position[0], 0.74, sleeper.position[2] + 0.72]
      : [4.2, 0.74, 2.12];

    if (!sleeper) {
      addPresetToScene('sleeping_bunk');
    }

    if (driver) {
      onChangeObjects((prev) =>
        prev.map((o) =>
          o.id === driver.id
            ? { ...o, position: targetPos, rotation: [0, 0, 0], animation: 'sleep' }
            : o,
        ),
      );
      setSelectedId(driver.id);
    } else {
      const id = `obj-driver-sleep-${Date.now().toString(36).slice(-4)}`;
      onChangeObjects((prev) => [
        ...prev,
        {
          id,
          name: 'Resting Driver',
          category: 'character',
          presetId: 'street_racer',
          position: targetPos,
          rotation: [0, 0, 0],
          scale: 1,
          primaryColor: '#18181b',
          secondaryColor: '#2563eb',
          roughness: 0.55,
          metalness: 0.25,
          emissiveIntensity: 0.7,
          animation: 'sleep',
          animationSpeed: 1,
          animationAmplitude: 1,
          visible: true,
        },
      ]);
      setSelectedId(id);
    }

    setPlaying(true);
    const api = sceneApiRef.current;
    if (api) {
      api.camera.position.set(targetPos[0] + 3.2, 2.4, targetPos[2] + 2.6);
      api.controls.target.set(targetPos[0], 0.7, targetPos[2] - 0.5);
      api.controls.update();
      api.requestRender();
    }
    showToast('Driver lying on Sleeper Bed (sleep animation active)');
  };

  const handleBindAndConnectControls = () => {
    setControlsBound(true);
    setPlaying(true);
    const target =
      selectedObj?.category === 'vehicle' ? selectedObj : vehiclesList[0] || selectedObj;
    const scheme = target?.cabinConfig?.controlScheme || 'steering_pedals';
    const data = encoder.encode(
      JSON.stringify(
        {
          autoConnected: true,
          controlScheme: scheme,
          bindings: customBindInput,
          appliedAt: new Date().toISOString(),
        },
        null,
        2,
      ),
    );
    onInjectPatch({
      path: 'assets/config/controls_binding.json',
      kind: 'added',
      data,
      mimeType: 'application/json',
      note: `Bound live controls (${scheme})`,
      updatedAt: Date.now(),
      newSize: data.byteLength,
      category: 'text',
    });
    showToast('Controls auto-connected! Use W/A/S/D or touch D-pad to drive');
    if (target) {
      promptAllVehiclesSyncIfNeeded(
        target,
        `Controls Binding (${customBindInput.slice(0, 28)})`,
        {},
        { controlScheme: scheme },
      );
    }
  };

  const handleUploadCustomAudio = async (file: File) => {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const cleanName = file.name.replace(/[^a-zA-Z0-9._-]+/g, '_');
    const path = `assets/audio/${cleanName}`;
    onInjectPatch({
      path,
      kind: 'added',
      data: bytes,
      mimeType: file.type || 'audio/mpeg',
      note: `Added custom truck audio ${file.name}`,
      updatedAt: Date.now(),
      newSize: bytes.byteLength,
      category: 'audio',
    });
    if (customAudioUrlRef.current) URL.revokeObjectURL(customAudioUrlRef.current);
    const url = URL.createObjectURL(new Blob([bytes as unknown as BlobPart], { type: file.type || 'audio/mpeg' }));
    customAudioUrlRef.current = url;
    new Audio(url).play().catch(() => {});

    updateSelectedCabin(
      { audioFilePath: path, audioPreset: 'custom_audio' },
      `Custom Audio (${file.name})`,
    );
    showToast(`Added ${path} to APK & playing preview`);
  };

  const deleteSelected = () => {
    if (!selectedObj) return;
    importedGroupsRef.current.delete(selectedObj.id);
    onChangeObjects((prev) => prev.filter((o) => o.id !== selectedObj.id));
    setSelectedId('');
  };

  const handleImportGlbFile = async (file: File) => {
    const buffer = await file.arrayBuffer();
    const loader = new GLTFLoader();
    loader.parse(
      buffer,
      '',
      (gltf) => {
        const root = new THREE.Group();
        const model = gltf.scene;
        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);
        const maxDim = Math.max(size.x, size.y, size.z, 0.001);
        const normScale = maxDim > 5 ? 3 / maxDim : 1;
        model.scale.setScalar(normScale);
        model.position.set(-center.x * normScale, -box.min.y * normScale, -center.z * normScale);
        model.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            child.castShadow = true;
            child.receiveShadow = true;
          }
        });
        root.add(model);

        const newId = `obj-glb-${Date.now().toString(36).slice(-5)}`;
        root.userData.sceneObjectId = newId;
        root.traverse((c) => {
          c.userData.sceneObjectId = newId;
        });

        importedGroupsRef.current.set(newId, root);
        const label = file.name.replace(/\.(glb|gltf)$/i, '');
        onChangeObjects((prev) => [
          ...prev,
          {
            id: newId,
            name: label,
            category: 'prop',
            presetId: 'custom_glb',
            position: [0, 0, 0.8],
            rotation: [0, 0, 0],
            scale: 1,
            primaryColor: '#ffffff',
            secondaryColor: '#2563eb',
            roughness: 0.4,
            metalness: 0.2,
            emissiveIntensity: 0.5,
            animation: 'turntable',
            animationSpeed: 1,
            animationAmplitude: 1,
            visible: true,
          },
        ]);
        setSelectedId(newId);
        showToast(`Imported 3D model ${file.name}`);
      },
      () => {
        showToast('Unable to parse this .glb/.gltf file');
      },
    );
  };

  const handleExportGlbToApk = () => {
    const api = sceneApiRef.current;
    if (!api) return;
    setExporting(true);
    const exporter = new GLTFExporter();
    const target = selectedObj ? api.assetMap.get(selectedObj.id) || api.contentRoot : api.contentRoot;
    const baseName = (selectedObj?.name || 'studio_scene').toLowerCase().replace(/[^a-z0-9]+/g, '_');

    exporter.parse(
      target,
      (result) => {
        if (result instanceof ArrayBuffer) {
          const bytes = new Uint8Array(result);
          onInjectPatch({
            path: `assets/models/${baseName}.glb`,
            kind: 'added',
            data: bytes,
            mimeType: 'model/gltf-binary',
            note: `Exported 3D model ${baseName}.glb`,
            updatedAt: Date.now(),
            newSize: bytes.byteLength,
            category: 'model',
          });
          showToast(`Added assets/models/${baseName}.glb to APK`);
        }
        setExporting(false);
      },
      () => {
        setExporting(false);
        showToast('GLB export failed on current mesh');
      },
      { binary: true },
    );
  };

  const handleExportSceneJson = () => {
    const data = encoder.encode(
      JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          lightingPreset: lighting,
          objects,
        },
        null,
        2,
      ),
    );
    onInjectPatch({
      path: 'assets/scenes/studio_scene.scene.json',
      kind: 'added',
      data,
      mimeType: 'application/json',
      note: 'Exported 3D scene layout & animations',
      updatedAt: Date.now(),
      newSize: data.byteLength,
      category: 'text',
    });
    showToast('Saved assets/scenes/studio_scene.scene.json to APK');
  };

  const handleCapturePng = (downloadOnly = false) => {
    const api = sceneApiRef.current;
    if (!api) return;
    const prevGizmoVis = api.transformControls.getHelper().visible;
    api.transformControls.getHelper().visible = false;
    api.renderer.render(api.scene, api.camera);
    api.renderer.domElement.toBlob(async (blob) => {
      api.transformControls.getHelper().visible = prevGizmoVis;
      if (!blob) return;
      if (downloadOnly) {
        try {
          const saved = await saveBlobToDownloadsDirect(blob, 'studio_preview.png');
          showToast(`Saved PNG → ${saved.location}`);
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Unable to save PNG');
        }
      } else {
        const bytes = new Uint8Array(await blob.arrayBuffer());
        onInjectPatch({
          path: 'assets/textures/studio_snapshot.png',
          kind: 'added',
          data: bytes,
          mimeType: 'image/png',
          note: 'Baked 3D studio snapshot texture',
          updatedAt: Date.now(),
          newSize: bytes.byteLength,
          category: 'texture',
        });
        showToast('Saved assets/textures/studio_snapshot.png to APK');
      }
    }, 'image/png');
  };

  // Categorize real assets straight from the loaded APK
  const apkAssetsList = React.useMemo(() => {
    if (!archive) return [];
    const seen = new Set<string>();
    const items: Array<{ path: string; fileName: string; ext: string; size: number; category: string }> = [];
    for (const e of archive.entries) {
      if (e.isDirectory) continue;
      const p = patches?.get(e.path);
      if (p?.kind === 'deleted') continue;
      seen.add(e.path);
      items.push({
        path: e.path,
        fileName: e.fileName,
        ext: e.extension,
        size: p ? p.newSize : e.uncompressedSize,
        category: e.category,
      });
    }
    patches?.forEach((p, key) => {
      if (seen.has(key) || p.kind === 'deleted') return;
      const ext = key.includes('.') ? key.split('.').pop()?.toLowerCase() || '' : '';
      items.push({
        path: key,
        fileName: getFileName(key),
        ext,
        size: p.newSize,
        category: p.category,
      });
    });

    const q = apkAssetSearch.trim().toLowerCase();
    return items.filter((item) => {
      const low = item.path.toLowerCase();
      if (q && !low.includes(q)) return false;
      if (apkAssetFilter === 'models') {
        return ['glb', 'gltf', 'obj', 'stl'].includes(item.ext) || item.category === 'model';
      }
      if (apkAssetFilter === 'trucks') {
        return /truck|vehicle|trailer|cab|dash|screen|cockpit|wheel|engine|cargo|car|bus/.test(low);
      }
      if (apkAssetFilter === 'characters') {
        return /char|driver|human|person|npc|avatar|player|pilot|anim/.test(low);
      }
      if (apkAssetFilter === 'environment') {
        return /tree|pine|road|highway|map|terrain|world|sky|grass|building|garage|depot|env|prop/.test(low);
      }
      if (apkAssetFilter === 'textures') {
        return item.category === 'texture' || ['png', 'jpg', 'jpeg', 'webp'].includes(item.ext);
      }
      if (apkAssetFilter === 'unity') {
        return item.category === 'unity';
      }
      return (
        item.category === 'model' ||
        item.category === 'texture' ||
        item.category === 'unity' ||
        item.category === 'text' ||
        item.category === 'audio'
      );
    });
  }, [archive, patches, apkAssetFilter, apkAssetSearch]);

  const readApkEntryBytes = async (entryPath: string): Promise<Uint8Array | null> => {
    const patch = patches?.get(entryPath);
    if (patch?.data) return patch.data;
    if (!archive) return null;
    const meta = archive.entryMap.get(entryPath);
    if (!meta) return null;
    return extractEntryBytes(archive.file, meta, 32 * 1024 * 1024);
  };

  const handleLoadModelFromApk = async (entryPath: string) => {
    const ext = entryPath.split('.').pop()?.toLowerCase() || '';
    if (!['glb', 'gltf', 'obj'].includes(ext)) {
      if (onOpenFileInEditor) onOpenFileInEditor(entryPath);
      return;
    }
    setLoadingApkAsset(true);
    try {
      const bytes = await readApkEntryBytes(entryPath);
      if (!bytes) {
        showToast('Unable to read model from APK');
        return;
      }
      if (ext === 'obj') {
        const text = new TextDecoder().decode(bytes);
        const objLoader = new OBJLoader();
        const objRoot = objLoader.parse(text);
        const box = new THREE.Box3().setFromObject(objRoot);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);
        const maxDim = Math.max(size.x, size.y, size.z, 0.001);
        const normScale = maxDim > 5 ? 3 / maxDim : 1;
        objRoot.scale.setScalar(normScale);
        objRoot.position.set(-center.x * normScale, -box.min.y * normScale, -center.z * normScale);
        const wrap = new THREE.Group();
        wrap.add(objRoot);
        const newId = `obj-apk-${Date.now().toString(36).slice(-5)}`;
        wrap.userData.sceneObjectId = newId;
        wrap.traverse((c) => {
          c.userData.sceneObjectId = newId;
          if (c instanceof THREE.Mesh) {
            c.castShadow = true;
            c.receiveShadow = true;
          }
        });
        importedGroupsRef.current.set(newId, wrap);
        const label = getFileName(entryPath).replace(/\.obj$/i, '');
        onChangeObjects((prev) => [
          ...prev,
          {
            id: newId,
            name: `${label} (APK)`,
            category: 'prop',
            presetId: 'custom_glb',
            position: [0, 0, 0.8],
            rotation: [0, 0, 0],
            scale: 1,
            primaryColor: '#ffffff',
            secondaryColor: '#2563eb',
            roughness: 0.45,
            metalness: 0.25,
            emissiveIntensity: 0.5,
            animation: 'none',
            animationSpeed: 1,
            animationAmplitude: 1,
            visible: true,
          },
        ]);
        setSelectedId(newId);
        showToast(`Loaded real APK model: ${getFileName(entryPath)}`);
      } else {
        const fakeFile = new File([bytes as unknown as BlobPart], getFileName(entryPath));
        await handleImportGlbFile(fakeFile);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed loading model from APK');
    } finally {
      setLoadingApkAsset(false);
    }
  };

  const handleApplyApkTextureToSelected = async (entryPath: string) => {
    const api = sceneApiRef.current;
    if (!api || !selectedObj) {
      showToast('Select a 3D object first (truck, trailer, character, or prop)');
      return;
    }
    const grp = api.assetMap.get(selectedObj.id);
    if (!grp) return;
    setLoadingApkAsset(true);
    try {
      const bytes = await readApkEntryBytes(entryPath);
      if (!bytes) return;
      const ext = entryPath.split('.').pop()?.toLowerCase() || 'png';
      const mime = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : ext === 'webp' ? 'image/webp' : 'image/png';
      const url = URL.createObjectURL(new Blob([bytes as unknown as BlobPart], { type: mime }));
      const loader = new THREE.TextureLoader();
      loader.load(
        url,
        (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = Math.max(1, api.maxAnisotropy);
          let applied = 0;
          grp.traverse((child) => {
            if (child instanceof THREE.Mesh) {
              const mats = Array.isArray(child.material) ? child.material : [child.material];
              mats.forEach((m) => {
                if (m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshPhysicalMaterial) {
                  if (m.opacity > 0.65 && child.userData.animRole !== 'beacon') {
                    m.map = tex;
                    m.needsUpdate = true;
                    applied++;
                  }
                }
              });
            }
          });
          URL.revokeObjectURL(url);
          api.requestRender();
          showToast(`Applied APK skin ${getFileName(entryPath)} to ${selectedObj.name} (${applied} surfaces)`);
        },
        undefined,
        () => {
          URL.revokeObjectURL(url);
          showToast('Format not supported for live 3D wrap (use PNG/JPG/WebP)');
        },
      );
    } finally {
      setLoadingApkAsset(false);
    }
  };

  const handleReplaceApkEntryFrom3D = async (entryPath: string, file: File) => {
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      if (buf.byteLength === 0) {
        showToast('Selected file is empty');
        return;
      }
      onInjectPatch({
        path: entryPath,
        kind: archive?.entryMap.has(entryPath) ? 'replaced' : 'added',
        data: buf,
        mimeType: file.type || 'application/octet-stream',
        note: `Replaced ${getFileName(entryPath)} from 3D Studio`,
        updatedAt: Date.now(),
        originalSize: archive?.entryMap.get(entryPath)?.uncompressedSize,
        newSize: buf.byteLength,
        category: classifyFilePath(entryPath),
      });
      showToast(`Replaced ${getFileName(entryPath)} (${formatBytes(buf.byteLength)})`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to replace file');
    }
  };

  const filteredPresets = STUDIO_PRESETS.filter((p) => p.category === addCategory);
  const cabinTarget =
    selectedObj && (selectedObj.category === 'vehicle' || selectedObj.presetId === 'cabin_screen')
      ? selectedObj
      : vehiclesList[0] || selectedObj;
  const activeCabin: VehicleCabinConfig = cabinTarget?.cabinConfig || {
    screenMode: 'split',
    youtubeUrl: 'https://www.youtube.com/embed/jfKfPfyJRdk',
    mapRegion: 'Munich — Berlin Highway',
    audioPreset: 'diesel_v8',
    controlScheme: 'steering_pedals',
  };

  return (
    <div className="relative min-h-0 flex-1 overflow-hidden bg-neutral-100 dark:bg-neutral-950">
      {/* Isolated WebGL canvas container */}
      <div ref={mountRef} className="h-full w-full" />

      {/* Minimal Top-Left Scene Spec */}
      <div className="pointer-events-none absolute left-3 top-3 rounded-lg border border-neutral-200/90 bg-white/95 px-2.5 py-1 text-[11px] text-neutral-700 shadow-sm dark:border-neutral-800 dark:bg-neutral-950/92 dark:text-neutral-200">
        <span className="font-semibold text-neutral-950 dark:text-white">3D Studio</span>
        <span className="mx-1.5 text-neutral-300 dark:text-neutral-700">·</span>
        <span className="tabular-nums">{objects.length} objects</span>
        {selectedObj && (
          <>
            <span className="mx-1.5 text-neutral-300 dark:text-neutral-700">·</span>
            <span className="text-blue-600 dark:text-blue-400">{selectedObj.name}</span>
          </>
        )}
      </div>

      {/* Transient Feedback Notice */}
      {toast && (
        <div className="pointer-events-none absolute right-3 top-3 rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-medium text-blue-700 shadow-sm dark:border-blue-900 dark:bg-neutral-900 dark:text-blue-300">
          {toast}
        </div>
      )}

      {/* Auto-Sync to All Vehicles Confirmation Modal */}
      {pendingSync && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-neutral-200 bg-white p-5 shadow-xl dark:border-neutral-800 dark:bg-neutral-900">
            <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
              Apply Change to All Vehicles?
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
              You updated <strong>{pendingSync.summary}</strong> on{' '}
              <strong>{pendingSync.sourceName}</strong>. There are{' '}
              <strong>{vehiclesList.length} vehicles</strong> in this scene. Apply &amp; fix this setup across all other vehicles automatically?
            </p>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingSync(null)}
                className="rounded-md border border-neutral-300 px-3.5 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
              >
                No — This Vehicle Only
              </button>
              <button
                type="button"
                onClick={applyPendingSyncToAll}
                className="rounded-md bg-blue-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
              >
                Yes — Fix All {vehiclesList.length} Vehicles
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Unified Collapsible Bottom Dock */}
      <div className="pointer-events-none absolute inset-x-0 bottom-2 flex flex-col items-center px-2 sm:px-3">
        <button
          type="button"
          onClick={() => setDockOpen((v) => !v)}
          className="pointer-events-auto mb-1 inline-flex items-center gap-1.5 rounded-md border border-neutral-200 bg-white/95 px-3 py-1 text-[11px] font-medium text-neutral-700 shadow-sm hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900/95 dark:text-neutral-200"
        >
          {dockOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          {dockOpen ? 'Hide Controls' : 'Show Controls'}
        </button>

        {dockOpen && (
          <div className="pointer-events-auto w-full max-w-[980px] rounded-xl border border-neutral-200 bg-white/95 shadow-lg dark:border-neutral-800 dark:bg-neutral-950/95">
            {/* Dock Tab Row + Camera / Gizmo Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-neutral-200 px-2.5 py-1.5 dark:border-neutral-800">
              <div className="flex items-center gap-1 overflow-x-auto">
                {(
                  [
                    { id: 'apk', label: archive ? `From APK (${apkAssetsList.length})` : 'From APK' },
                    { id: 'scene', label: 'Scene' },
                    { id: 'cabin', label: 'Cabin & Controls' },
                    { id: 'look', label: 'Materials' },
                    { id: 'animate', label: 'Animate' },
                    { id: 'export', label: 'Export to APK' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setDockTab(tab.id)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      dockTab === tab.id
                        ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                        : 'text-neutral-600 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 overflow-x-auto">
                <button
                  type="button"
                  title="Overview Full 3D World Map"
                  onClick={focusFullWorldMap}
                  className="inline-flex items-center gap-1 rounded border border-neutral-200 px-2 py-1 text-[11px] font-medium text-neutral-700 hover:border-blue-500 hover:text-blue-600 dark:border-neutral-700 dark:text-neutral-200 whitespace-nowrap"
                >
                  <MapIcon className="h-3 w-3" />
                  Full Map
                </button>
                <button
                  type="button"
                  title="Inspect Inside Truck Cab & Dashboard Screen"
                  onClick={focusTruckCabInterior}
                  className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300 whitespace-nowrap"
                >
                  <MonitorPlay className="h-3 w-3" />
                  Cab View
                </button>
                <span className="mx-0.5 h-4 w-px bg-neutral-200 dark:bg-neutral-700" />
                <button
                  type="button"
                  title="Move (G)"
                  onClick={() => setGizmoMode('translate')}
                  className={`rounded p-1 ${
                    gizmoMode === 'translate'
                      ? 'bg-blue-600 text-white'
                      : 'text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800'
                  }`}
                >
                  <Move className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="Rotate (R)"
                  onClick={() => setGizmoMode('rotate')}
                  className={`rounded p-1 ${
                    gizmoMode === 'rotate'
                      ? 'bg-blue-600 text-white'
                      : 'text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800'
                  }`}
                >
                  <RotateCw className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="Scale (S)"
                  onClick={() => setGizmoMode('scale')}
                  className={`rounded p-1 ${
                    gizmoMode === 'scale'
                      ? 'bg-blue-600 text-white'
                      : 'text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800'
                  }`}
                >
                  <Scaling className="h-3.5 w-3.5" />
                </button>
                <span className="mx-0.5 h-4 w-px bg-neutral-200 dark:bg-neutral-700" />
                <button
                  type="button"
                  title="Zoom In"
                  onClick={() => zoomCamera(0.8)}
                  className="rounded p-1 text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="Zoom Out"
                  onClick={() => zoomCamera(1.25)}
                  className="rounded p-1 text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="Reset Camera View"
                  onClick={resetCamera}
                  className="rounded p-1 text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
                <span className="mx-0.5 h-4 w-px bg-neutral-200 dark:bg-neutral-700" />
                <button
                  type="button"
                  onClick={() => setPlaying((p) => !p)}
                  className="inline-flex items-center gap-1 rounded-md border border-neutral-200 px-2 py-1 text-[11px] font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800 whitespace-nowrap"
                >
                  {playing ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                  {playing ? 'Pause' : 'Play'}
                </button>
              </div>
            </div>

            {/* Dock Body */}
            <div className="max-h-40 overflow-y-auto px-3 py-2.5 text-xs sm:max-h-48">
              <input
                ref={apkReplaceInputRef}
                type="file"
                accept="*/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f && apkReplaceTarget) {
                    handleReplaceApkEntryFrom3D(apkReplaceTarget, f);
                  }
                  setApkReplaceTarget(null);
                  e.target.value = '';
                }}
              />

              {dockTab === 'apk' && (
                <div className="space-y-2">
                  {!archive ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-neutral-300 bg-neutral-50 px-3 py-3 text-xs text-neutral-600 dark:border-neutral-700 dark:bg-neutral-900/50 dark:text-neutral-300">
                      <span>
                        Import your game APK first to browse real trucks, skins, trees, audio, Unity bundles &amp; 3D models here.
                      </span>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <div className="relative min-w-[140px] flex-1">
                          <Search className="pointer-events-none absolute left-2 top-1.5 h-3.5 w-3.5 text-neutral-400" />
                          <input
                            type="text"
                            value={apkAssetSearch}
                            onChange={(e) => setApkAssetSearch(e.target.value)}
                            placeholder={`Search ${archive.fileName}…`}
                            className="w-full rounded border border-neutral-200 bg-white py-1 pl-7 pr-2 text-[11px] text-neutral-900 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                          />
                        </div>
                        {(
                          [
                            { id: 'all', label: 'All' },
                            { id: 'models', label: '3D Models' },
                            { id: 'trucks', label: 'Trucks/Cab' },
                            { id: 'characters', label: 'Characters' },
                            { id: 'environment', label: 'Trees/Map' },
                            { id: 'textures', label: 'Skins/UI' },
                            { id: 'unity', label: 'Unity Data' },
                          ] as Array<{ id: ApkAssetFilter; label: string }>
                        ).map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setApkAssetFilter(f.id)}
                            className={`rounded px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
                              apkAssetFilter === f.id
                                ? 'bg-blue-600 text-white'
                                : 'border border-neutral-200 bg-white text-neutral-700 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300'
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-1.5 rounded-md border border-neutral-200 bg-neutral-50 px-2.5 py-1 text-[10px] text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900/60 dark:text-neutral-400">
                        <FolderArchive className="h-3 w-3 shrink-0 text-blue-600 dark:text-blue-400" />
                        <span>
                          Loaded from <strong>{archive.fileName}</strong>: Open <strong>.glb/.gltf/.obj</strong> models directly, wrap real <strong>PNG/JPG/WebP</strong> skins onto the selected 3D object, or inspect/replace compiled Unity bundles (closed IL2CPP/UnityFS meshes require Unity Editor/PC tools to decompile).
                        </span>
                      </div>

                      {apkAssetsList.length === 0 ? (
                        <p className="py-3 text-center text-[11px] text-neutral-500">
                          No matching files in this category. Try &ldquo;All&rdquo; or &ldquo;Unity Data&rdquo;.
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                          {apkAssetsList.slice(0, 60).map((item) => {
                            const isModel = ['glb', 'gltf', 'obj'].includes(item.ext);
                            const isImg = ['png', 'jpg', 'jpeg', 'webp'].includes(item.ext);
                            return (
                              <div
                                key={item.path}
                                className="flex items-center justify-between gap-2 rounded-md border border-neutral-200 bg-white px-2.5 py-1.5 text-[11px] dark:border-neutral-800 dark:bg-neutral-900/70"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="truncate font-semibold text-neutral-900 dark:text-neutral-100">
                                    {item.fileName}
                                  </div>
                                  <div className="truncate text-[10px] text-neutral-400">
                                    {formatBytes(item.size)} · {item.path}
                                  </div>
                                </div>
                                <div className="flex shrink-0 items-center gap-1">
                                  {isModel && (
                                    <button
                                      type="button"
                                      disabled={loadingApkAsset}
                                      onClick={() => handleLoadModelFromApk(item.path)}
                                      className="rounded bg-blue-600 px-2 py-0.5 text-[10px] font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                                    >
                                      Load 3D
                                    </button>
                                  )}
                                  {isImg && (
                                    <button
                                      type="button"
                                      disabled={loadingApkAsset}
                                      onClick={() => handleApplyApkTextureToSelected(item.path)}
                                      className="rounded bg-emerald-600 px-2 py-0.5 text-[10px] font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                                    >
                                      Apply Skin
                                    </button>
                                  )}
                                  {onOpenFileInEditor && (
                                    <button
                                      type="button"
                                      onClick={() => onOpenFileInEditor(item.path)}
                                      className="rounded border border-neutral-300 px-1.5 py-0.5 text-[10px] font-medium text-neutral-700 hover:border-blue-500 dark:border-neutral-700 dark:text-neutral-300"
                                    >
                                      Edit
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setApkReplaceTarget(item.path);
                                      apkReplaceInputRef.current?.click();
                                    }}
                                    className="rounded border border-neutral-300 px-1.5 py-0.5 text-[10px] font-medium text-neutral-700 hover:border-blue-500 dark:border-neutral-700 dark:text-neutral-300"
                                  >
                                    Replace
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {dockTab === 'scene' && (
                <div className="flex flex-col gap-2.5 md:flex-row md:items-start md:justify-between">
                  <div className="flex flex-wrap gap-1 md:max-w-[42%]">
                    {objects.map((o) => {
                      const active = o.id === selectedObj?.id;
                      return (
                        <div
                          key={o.id}
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 ${
                            active
                              ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                              : 'border-neutral-200 bg-neutral-50 text-neutral-700 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedId(o.id)}
                            className="font-medium whitespace-nowrap"
                          >
                            {o.name}
                          </button>
                          <button
                            type="button"
                            title="Toggle visibility"
                            onClick={() =>
                              onChangeObjects((prev) =>
                                prev.map((it) => (it.id === o.id ? { ...it, visible: !it.visible } : it)),
                              )
                            }
                            className="text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-100"
                          >
                            {o.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                          </button>
                          {active && (
                            <button
                              type="button"
                              title="Remove object"
                              onClick={deleteSelected}
                              className="text-red-500 hover:text-red-700"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-1 flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        onClick={() => addPresetToScene('euro_truck')}
                        className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-blue-700 whitespace-nowrap"
                      >
                        <Plus className="h-3 w-3" />
                        Add Truck
                      </button>
                      <button
                        type="button"
                        onClick={() => addPresetToScene('cargo_trailer')}
                        className="inline-flex items-center gap-1 rounded-md border border-neutral-300 bg-white px-2 py-1 text-[11px] font-medium text-neutral-900 hover:border-blue-500 hover:text-blue-600 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 whitespace-nowrap"
                      >
                        <Plus className="h-3 w-3" />
                        Trailer
                      </button>
                      <button
                        type="button"
                        onClick={() => addPresetToScene('sleeping_bunk')}
                        className="inline-flex items-center gap-1 rounded-md border border-neutral-300 bg-white px-2 py-1 text-[11px] font-medium text-neutral-900 hover:border-blue-500 hover:text-blue-600 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 whitespace-nowrap"
                      >
                        <BedDouble className="h-3 w-3" />
                        Sleep Bed
                      </button>
                      <button
                        type="button"
                        onClick={handleLieDriverOnBed}
                        className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300 whitespace-nowrap"
                      >
                        Lie Driver on Bed
                      </button>
                      <button
                        type="button"
                        onClick={() => triggerDriverTruckAction('enter_truck')}
                        className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 whitespace-nowrap"
                      >
                        Enter Truck
                      </button>
                      <button
                        type="button"
                        onClick={() => triggerDriverTruckAction('exit_truck')}
                        className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300 whitespace-nowrap"
                      >
                        Exit Truck
                      </button>
                      <span className="mx-0.5 h-4 w-px bg-neutral-200 dark:bg-neutral-700" />
                      {(
                        [
                          { id: 'vehicle', label: 'Vehicles' },
                          { id: 'interior', label: 'Maps & Bases' },
                          { id: 'character', label: 'Drivers' },
                          { id: 'prop', label: 'Beds & Props' },
                        ] as const
                      ).map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setAddCategory(cat.id)}
                          className={`rounded px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
                            addCategory === cat.id
                              ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                              : 'text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                          }`}
                        >
                          {cat.label}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => glbInputRef.current?.click()}
                        className="ml-auto inline-flex items-center gap-1 rounded-md border border-neutral-300 bg-white px-2 py-1 text-[11px] font-medium text-neutral-800 hover:border-blue-500 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 whitespace-nowrap"
                      >
                        <Upload className="h-3 w-3" />
                        Import .glb/.gltf
                      </button>
                      <input
                        ref={glbInputRef}
                        type="file"
                        accept=".glb,.gltf"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleImportGlbFile(f);
                          e.target.value = '';
                        }}
                      />
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {filteredPresets.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => addPresetToScene(p.id)}
                          className="inline-flex items-center gap-1 rounded-md border border-neutral-200 bg-white px-2 py-1 text-[11px] font-medium text-neutral-800 hover:border-blue-500 hover:text-blue-600 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 whitespace-nowrap"
                        >
                          <Plus className="h-3 w-3" />
                          {p.label}
                        </button>
                      ))}
                    </div>
                    {/* Trailer Cargo Load & Weight Customization */}
                    {(() => {
                      const activeTrailer =
                        (selectedObj?.presetId === 'cargo_trailer' ? selectedObj : null) ||
                        objects.find((o) => o.presetId === 'cargo_trailer');
                      if (!activeTrailer) return null;
                      const cargo: CargoLoadConfig = activeTrailer.cargoConfig || {
                        cargoType: 'empty',
                        cargoWeightTons: 0,
                        deliveryRoute: 'Munich → Berlin',
                      };
                      return (
                        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-neutral-200 bg-neutral-50/90 px-2.5 py-1.5 dark:border-neutral-800 dark:bg-neutral-900/60">
                          <span className="text-[11px] font-semibold text-neutral-800 dark:text-neutral-200">
                            Cargo Load:
                          </span>
                          {(
                            [
                              { id: 'empty', label: 'Empty' },
                              { id: 'pallets', label: 'Pallets' },
                              { id: 'steel_pipes', label: 'Pipes' },
                              { id: 'container', label: 'Container' },
                              { id: 'fuel_tank', label: 'Fuel Tank' },
                            ] as Array<{ id: CargoLoadType; label: string }>
                          ).map((ct) => (
                            <button
                              key={ct.id}
                              type="button"
                              onClick={() =>
                                updateSelectedCargo({
                                  cargoType: ct.id,
                                  cargoWeightTons:
                                    ct.id === 'empty'
                                      ? 0
                                      : cargo.cargoWeightTons > 0
                                        ? cargo.cargoWeightTons
                                        : 22,
                                })
                              }
                              className={`rounded px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${
                                cargo.cargoType === ct.id
                                  ? 'bg-blue-600 text-white'
                                  : 'border border-neutral-200 bg-white text-neutral-700 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-300'
                              }`}
                            >
                              {ct.label}
                            </button>
                          ))}
                          <label className="flex items-center gap-1.5 text-[11px] text-neutral-600 dark:text-neutral-400">
                            <span>Weight</span>
                            <input
                              type="range"
                              min={0}
                              max={44}
                              step={1}
                              value={cargo.cargoWeightTons}
                              onChange={(e) =>
                                updateSelectedCargo({ cargoWeightTons: Number(e.target.value) })
                              }
                              className="w-16 accent-blue-600"
                            />
                            <span className="w-8 font-mono tabular-nums text-neutral-900 dark:text-neutral-100">
                              {cargo.cargoWeightTons}t
                            </span>
                          </label>
                          <input
                            type="text"
                            value={cargo.deliveryRoute}
                            onChange={(e) => updateSelectedCargo({ deliveryRoute: e.target.value })}
                            placeholder="Delivery route"
                            className="min-w-[120px] flex-1 rounded border border-neutral-200 bg-white px-2 py-0.5 text-[11px] text-neutral-900 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                          />
                        </div>
                      );
                    })()}
                  </div>
                </div>
              )}

              {dockTab === 'cabin' && (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  {/* Screen: Map + YouTube */}
                  <div className="space-y-2 rounded-lg border border-neutral-200 bg-neutral-50/70 p-2.5 dark:border-neutral-800 dark:bg-neutral-900/50">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                        Cabin Screen ({cabinTarget?.name || 'Truck'})
                      </span>
                      <button
                        type="button"
                        onClick={focusTruckCabInterior}
                        className="text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                      >
                        Look Inside
                      </button>
                    </div>
                    <div className="flex gap-1">
                      {(
                        [
                          { id: 'map', label: 'Map' },
                          { id: 'youtube', label: 'YouTube' },
                          { id: 'split', label: 'Split Map+YT' },
                        ] as Array<{ id: CabinScreenMode; label: string }>
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() =>
                            updateSelectedCabin({ screenMode: m.id }, `Cabin Screen: ${m.label}`)
                          }
                          className={`flex-1 rounded px-2 py-1 text-[11px] font-medium ${
                            activeCabin.screenMode === m.id
                              ? 'bg-blue-600 text-white'
                              : 'border border-neutral-200 bg-white text-neutral-700 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-300'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      value={activeCabin.youtubeUrl}
                      onChange={(e) => updateSelectedCabin({ youtubeUrl: e.target.value })}
                      onBlur={() =>
                        cabinTarget &&
                        promptAllVehiclesSyncIfNeeded(
                          cabinTarget,
                          'YouTube Screen URL',
                          {},
                          { youtubeUrl: activeCabin.youtubeUrl },
                        )
                      }
                      placeholder="YouTube embed/watch URL"
                      className="w-full rounded border border-neutral-200 bg-white px-2 py-1 font-mono text-[11px] text-neutral-900 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                    />
                  </div>

                  {/* Audio & Engine Horn */}
                  <div className="space-y-2 rounded-lg border border-neutral-200 bg-neutral-50/70 p-2.5 dark:border-neutral-800 dark:bg-neutral-900/50">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                        Audio &amp; Horn
                      </span>
                      <button
                        type="button"
                        onClick={() => audioUploadRef.current?.click()}
                        className="inline-flex items-center gap-1 rounded border border-neutral-300 bg-white px-2 py-0.5 text-[11px] font-medium text-neutral-800 hover:border-blue-500 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-200"
                      >
                        <Upload className="h-3 w-3" />
                        Upload Audio
                      </button>
                      <input
                        ref={audioUploadRef}
                        type="file"
                        accept="audio/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleUploadCustomAudio(f);
                          e.target.value = '';
                        }}
                      />
                    </div>
                    <div className="flex gap-1">
                      {(
                        [
                          { id: 'diesel_v8', label: 'V8 Engine' },
                          { id: 'air_horn', label: 'Air Horn' },
                          { id: 'turbo_whine', label: 'Turbo' },
                        ] as const
                      ).map((snd) => (
                        <button
                          key={snd.id}
                          type="button"
                          onClick={() => {
                            playSynthesizedTruckSound(snd.id);
                            updateSelectedCabin({ audioPreset: snd.id }, `Audio (${snd.label})`);
                          }}
                          className={`inline-flex flex-1 items-center justify-center gap-1 rounded px-2 py-1 text-[11px] font-medium ${
                            activeCabin.audioPreset === snd.id
                              ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                              : 'border border-neutral-200 bg-white text-neutral-700 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-300'
                          }`}
                        >
                          <Volume2 className="h-3 w-3" />
                          {snd.label}
                        </button>
                      ))}
                    </div>
                    {activeCabin.audioFilePath && (
                      <p className="truncate text-[11px] text-blue-600 dark:text-blue-400">
                        Loaded: {activeCabin.audioFilePath}
                      </p>
                    )}
                  </div>

                  {/* Controls Auto-Connect & Live Drive Pad */}
                  <div className="space-y-2 rounded-lg border border-neutral-200 bg-neutral-50/70 p-2.5 dark:border-neutral-800 dark:bg-neutral-900/50">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 font-semibold text-neutral-900 dark:text-neutral-100">
                        <Gamepad2 className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                        Live Controls
                      </span>
                      <button
                        type="button"
                        onClick={handleBindAndConnectControls}
                        className="rounded bg-blue-600 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-blue-700"
                      >
                        Bind &amp; Connect
                      </button>
                    </div>
                    <div className="flex gap-1">
                      {(
                        [
                          { id: 'steering_pedals', label: 'Steering' },
                          { id: 'touch_arrows', label: 'Arrows' },
                          { id: 'gamepad_wasd', label: 'WASD' },
                        ] as const
                      ).map((sc) => (
                        <button
                          key={sc.id}
                          type="button"
                          onClick={() => {
                            setControlsBound(true);
                            updateSelectedCabin(
                              { controlScheme: sc.id },
                              `Control Scheme (${sc.label})`,
                            );
                          }}
                          className={`flex-1 rounded px-1.5 py-1 text-[11px] font-medium ${
                            activeCabin.controlScheme === sc.id
                              ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                              : 'border border-neutral-200 bg-white text-neutral-700 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-300'
                          }`}
                        >
                          {sc.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={customBindInput}
                        onChange={(e) => setCustomBindInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleBindAndConnectControls();
                        }}
                        className="min-w-0 flex-1 rounded border border-neutral-200 bg-white px-2 py-1 text-[11px] text-neutral-900 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                      />
                    </div>
                    {/* On-screen Touch Drive buttons for Mobile Landscape */}
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onPointerDown={() => {
                          setPlaying(true);
                          driveInputRef.current.left = true;
                        }}
                        onPointerUp={() => (driveInputRef.current.left = false)}
                        onPointerLeave={() => (driveInputRef.current.left = false)}
                        className="flex-1 select-none rounded border border-neutral-300 bg-white py-1 text-[11px] font-semibold active:bg-blue-600 active:text-white dark:border-neutral-700 dark:bg-neutral-950"
                      >
                        Left
                      </button>
                      <button
                        type="button"
                        onPointerDown={() => {
                          setPlaying(true);
                          driveInputRef.current.forward = true;
                        }}
                        onPointerUp={() => (driveInputRef.current.forward = false)}
                        onPointerLeave={() => (driveInputRef.current.forward = false)}
                        className="flex-1 select-none rounded bg-blue-600 py-1 text-[11px] font-semibold text-white active:bg-blue-700"
                      >
                        Drive
                      </button>
                      <button
                        type="button"
                        onPointerDown={() => {
                          setPlaying(true);
                          driveInputRef.current.backward = true;
                        }}
                        onPointerUp={() => (driveInputRef.current.backward = false)}
                        onPointerLeave={() => (driveInputRef.current.backward = false)}
                        className="flex-1 select-none rounded border border-neutral-300 bg-white py-1 text-[11px] font-semibold active:bg-blue-600 active:text-white dark:border-neutral-700 dark:bg-neutral-950"
                      >
                        Rev
                      </button>
                      <button
                        type="button"
                        onPointerDown={() => {
                          setPlaying(true);
                          driveInputRef.current.right = true;
                        }}
                        onPointerUp={() => (driveInputRef.current.right = false)}
                        onPointerLeave={() => (driveInputRef.current.right = false)}
                        className="flex-1 select-none rounded border border-neutral-300 bg-white py-1 text-[11px] font-semibold active:bg-blue-600 active:text-white dark:border-neutral-700 dark:bg-neutral-950"
                      >
                        Right
                      </button>
                      <button
                        type="button"
                        onClick={() => playSynthesizedTruckSound('air_horn')}
                        className="rounded border border-amber-400 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                      >
                        Horn
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {dockTab === 'look' && selectedObj && (
                <div className="flex flex-wrap items-center gap-4">
                  <label className="flex items-center gap-2 text-neutral-600 dark:text-neutral-400">
                    <span>Primary</span>
                    <input
                      type="color"
                      value={selectedObj.primaryColor}
                      onChange={(e) => updateSelected({ primaryColor: e.target.value })}
                      onBlur={() =>
                        promptAllVehiclesSyncIfNeeded(selectedObj, 'Primary Paint Color', {
                          primaryColor: selectedObj.primaryColor,
                        })
                      }
                      className="h-7 w-9 rounded border border-neutral-300 bg-transparent dark:border-neutral-700"
                    />
                  </label>
                  <label className="flex items-center gap-2 text-neutral-600 dark:text-neutral-400">
                    <span>Accent</span>
                    <input
                      type="color"
                      value={selectedObj.secondaryColor}
                      onChange={(e) => updateSelected({ secondaryColor: e.target.value })}
                      onBlur={() =>
                        promptAllVehiclesSyncIfNeeded(selectedObj, 'Accent Paint Color', {
                          secondaryColor: selectedObj.secondaryColor,
                        })
                      }
                      className="h-7 w-9 rounded border border-neutral-300 bg-transparent dark:border-neutral-700"
                    />
                  </label>
                  <label className="flex items-center gap-2 text-neutral-600 dark:text-neutral-400">
                    <span>Roughness</span>
                    <input
                      type="range"
                      min={0.05}
                      max={1}
                      step={0.05}
                      value={selectedObj.roughness}
                      onChange={(e) => updateSelected({ roughness: Number(e.target.value) })}
                      className="w-20 accent-blue-600"
                    />
                    <span className="w-8 font-mono tabular-nums">{selectedObj.roughness.toFixed(2)}</span>
                  </label>
                  <label className="flex items-center gap-2 text-neutral-600 dark:text-neutral-400">
                    <span>Metal</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={selectedObj.metalness}
                      onChange={(e) => updateSelected({ metalness: Number(e.target.value) })}
                      className="w-20 accent-blue-600"
                    />
                    <span className="w-8 font-mono tabular-nums">{selectedObj.metalness.toFixed(2)}</span>
                  </label>
                  <div className="flex items-center gap-1 border-l border-neutral-200 pl-3 dark:border-neutral-700">
                    {(['studio', 'sunset', 'showroom'] as const).map((lp) => (
                      <button
                        key={lp}
                        type="button"
                        onClick={() => setLighting(lp)}
                        className={`rounded px-2.5 py-1 text-[11px] font-medium capitalize ${
                          lighting === lp
                            ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                            : 'text-neutral-600 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800'
                        }`}
                      >
                        {lp}
                      </button>
                    ))}
                  </div>
                  {selectedObj.category === 'vehicle' && vehiclesList.length >= 2 && (
                    <button
                      type="button"
                      onClick={() =>
                        promptAllVehiclesSyncIfNeeded(selectedObj, 'Paint & Finish', {
                          primaryColor: selectedObj.primaryColor,
                          secondaryColor: selectedObj.secondaryColor,
                          roughness: selectedObj.roughness,
                          metalness: selectedObj.metalness,
                        })
                      }
                      className="ml-auto rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300"
                    >
                      Sync Finish to All Vehicles
                    </button>
                  )}
                </div>
              )}

              {dockTab === 'animate' && selectedObj && (
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex flex-wrap gap-1">
                    {(
                      [
                        'none',
                        'drive',
                        'turntable',
                        'walk',
                        'breath_idle',
                        'enter_truck',
                        'exit_truck',
                        'wave',
                        'sit',
                        'sleep',
                        'idle',
                        'pulse',
                      ] as AnimationPreset[]
                    ).map((a) => (
                      <button
                        key={a}
                        type="button"
                        onClick={() => {
                          setPlaying(true);
                          updateSelected({ animation: a }, `Animation: ${a}`);
                        }}
                        className={`rounded-md border px-2 py-1 text-[11px] font-medium capitalize ${
                          selectedObj.animation === a
                            ? 'border-blue-600 bg-blue-600 text-white'
                            : 'border-neutral-200 bg-white text-neutral-700 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300'
                        }`}
                      >
                        {a === 'sleep'
                          ? 'Sleep (Lie Down)'
                          : a === 'sit'
                            ? 'Sit (Drive)'
                            : a === 'breath_idle'
                              ? 'Breath Idle'
                              : a === 'enter_truck'
                                ? 'Enter Truck'
                                : a === 'exit_truck'
                                  ? 'Exit Truck'
                                  : a}
                      </button>
                    ))}
                  </div>
                  <label className="flex items-center gap-2 text-neutral-600 dark:text-neutral-400">
                    <span>Speed</span>
                    <input
                      type="range"
                      min={0.2}
                      max={3}
                      step={0.1}
                      value={selectedObj.animationSpeed}
                      onChange={(e) => updateSelected({ animationSpeed: Number(e.target.value) })}
                      className="w-20 accent-blue-600"
                    />
                    <span className="font-mono tabular-nums">{selectedObj.animationSpeed.toFixed(1)}×</span>
                  </label>
                  <label className="flex items-center gap-2 text-neutral-600 dark:text-neutral-400">
                    <span>Scale</span>
                    <input
                      type="range"
                      min={0.4}
                      max={2.2}
                      step={0.1}
                      value={selectedObj.scale}
                      onChange={(e) => updateSelected({ scale: Number(e.target.value) })}
                      className="w-20 accent-blue-600"
                    />
                    <span className="font-mono tabular-nums">{selectedObj.scale.toFixed(1)}×</span>
                  </label>
                </div>
              )}

              {dockTab === 'export' && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={exporting}
                    onClick={handleExportGlbToApk}
                    className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
                  >
                    <PackagePlus className="h-3.5 w-3.5" />
                    {exporting ? 'Exporting GLB…' : 'Export GLB Model to APK'}
                  </button>
                  <button
                    type="button"
                    onClick={handleExportSceneJson}
                    className="inline-flex items-center gap-1.5 rounded-md border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-800 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 whitespace-nowrap"
                  >
                    <FileJson className="h-3.5 w-3.5" />
                    Save Scene &amp; Anim JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCapturePng(false)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-800 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 whitespace-nowrap"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    Bake Snapshot Texture to APK
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCapturePng(true)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-600 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300 whitespace-nowrap"
                  >
                    Save PNG to Storage
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
