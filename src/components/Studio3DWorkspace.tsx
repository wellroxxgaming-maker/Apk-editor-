import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  FileJson,
  Move,
  PackagePlus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  Scaling,
  Trash2,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  AnimationPreset,
  FilePatch,
  LightingPreset,
  StudioAssetCategory,
  StudioSceneObject,
} from '../types/workspace';
import {
  STUDIO_PRESETS,
  buildProceduralAsset,
  disposeGroup,
} from '../lib/studioModels';
import { triggerBlobDownload } from '../lib/zipEngine';

interface Studio3DWorkspaceProps {
  objects: StudioSceneObject[];
  onChangeObjects: React.Dispatch<React.SetStateAction<StudioSceneObject[]>>;
  onInjectPatch: (patch: FilePatch) => void;
  darkMode: boolean;
}

type DockTab = 'scene' | 'look' | 'animate' | 'export';

const encoder = new TextEncoder();

export const Studio3DWorkspace: React.FC<Studio3DWorkspaceProps> = ({
  objects,
  onChangeObjects,
  onInjectPatch,
  darkMode,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const glbInputRef = useRef<HTMLInputElement>(null);
  const importedGroupsRef = useRef<Map<string, THREE.Group>>(new Map());
  const [selectedId, setSelectedId] = useState<string>(objects[1]?.id || objects[0]?.id || '');
  const [gizmoMode, setGizmoMode] = useState<'translate' | 'rotate' | 'scale'>('translate');
  const [lighting, setLighting] = useState<LightingPreset>(darkMode ? 'showroom' : 'studio');
  const [playing, setPlaying] = useState(true);
  const [dockOpen, setDockOpen] = useState(true);
  const [dockTab, setDockTab] = useState<DockTab>('scene');
  const [addCategory, setAddCategory] = useState<StudioAssetCategory>('vehicle');
  const [toast, setToast] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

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
    isSoftwareGl: boolean;
    maxAnisotropy: number;
    requestRender: () => void;
    syncObjects: () => void;
    applyLighting: (preset: LightingPreset) => void;
  } | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2400);
  };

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
    const height = Math.max(container.clientHeight, 260);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf1f5f9);
    scene.fog = new THREE.Fog(0xf1f5f9, 18, 46);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(7.2, 4.6, 8.8);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.0, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 2.5;
    controls.maxDistance = 32;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    controls.update();

    // 3-point warm/cool studio rig
    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0xe7e5e4, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.1);
    keyLight.position.set(8, 12, 9);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 36;
    const d = 9;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.9);
    rimLight.position.set(-8, 6, -9);
    scene.add(rimLight);

    // Subtle ground reference grid + soft contact shadow pad
    const gridHelper = new THREE.GridHelper(24, 24, 0x94a3b8, 0xcbd5e1);
    gridHelper.position.y = -0.01;
    scene.add(gridHelper);

    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 256;
    shadowCanvas.height = 256;
    const sCtx = shadowCanvas.getContext('2d')!;
    const grad = sCtx.createRadialGradient(128, 128, 10, 128, 128, 124);
    grad.addColorStop(0, 'rgba(15,23,42,0.34)');
    grad.addColorStop(1, 'rgba(15,23,42,0)');
    sCtx.fillStyle = grad;
    sCtx.fillRect(0, 0, 256, 256);
    const contactTex = new THREE.CanvasTexture(shadowCanvas);
    const contactPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 14),
      new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, depthWrite: false, opacity: 0.7 }),
    );
    contactPlane.rotation.x = -Math.PI / 2;
    contactPlane.position.y = 0.005;
    scene.add(contactPlane);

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
      if (preset === 'showroom') {
        scene.background = new THREE.Color(0x0b0f17);
        scene.fog = new THREE.Fog(0x0b0f17, 16, 42);
        hemiLight.color.setHex(0x60a5fa);
        hemiLight.groundColor.setHex(0x0f172a);
        hemiLight.intensity = 0.55;
        keyLight.color.setHex(0xf8fafc);
        keyLight.intensity = 2.0;
        rimLight.color.setHex(0x3b82f6);
        rimLight.intensity = 1.4;
      } else if (preset === 'sunset') {
        scene.background = new THREE.Color(0xfde6d2);
        scene.fog = new THREE.Fog(0xfde6d2, 18, 44);
        hemiLight.color.setHex(0xfed7aa);
        hemiLight.groundColor.setHex(0x78716c);
        hemiLight.intensity = 0.85;
        keyLight.color.setHex(0xfb923c);
        keyLight.intensity = 2.4;
        rimLight.color.setHex(0x93c5fd);
        rimLight.intensity = 0.8;
      } else {
        scene.background = new THREE.Color(0xf1f5f9);
        scene.fog = new THREE.Fog(0xf1f5f9, 18, 46);
        hemiLight.color.setHex(0xdbeafe);
        hemiLight.groundColor.setHex(0xe7e5e4);
        hemiLight.intensity = 0.9;
        keyLight.color.setHex(0xfff7ed);
        keyLight.intensity = 2.1;
        rimLight.color.setHex(0x93c5fd);
        rimLight.intensity = 0.9;
      }
    };

    const syncObjects = () => {
      const current = objectsRef.current;
      const validIds = new Set(current.map((o) => o.id));

      // Remove deleted objects
      for (const [id, group] of assetMap.entries()) {
        if (!validIds.has(id)) {
          if (transformControls.object === group) transformControls.detach();
          contentRoot.remove(group);
          disposeGroup(group);
          assetMap.delete(id);
        }
      }

      // Rebuild updated objects cleanly (preserve real imported GLB/GLTF groups)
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

    // Click raycasting for object selection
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

    // Resize handling
    const handleResize = () => {
      if (!container) return;
      const w = Math.max(container.clientWidth, 320);
      const h = Math.max(container.clientHeight, 260);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    const resizeObs = new ResizeObserver(handleResize);
    resizeObs.observe(container);

    // Initial scene population
    applyLighting(lightingRef.current);
    syncObjects();
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Animation loop
    let prevTime = performance.now();
    let elapsed = 0;

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - prevTime) / 1000);
      prevTime = now;

      if (playingRef.current) {
        elapsed += dt;
        objectsRef.current.forEach((cfg) => {
          const grp = assetMap.get(cfg.id);
          if (!grp || cfg.animation === 'none' || transformControls.dragging && transformControls.object === grp) {
            return;
          }
          const t = elapsed * cfg.animationSpeed;
          const amp = cfg.animationAmplitude;
          const baseY = (grp.userData.baseY as number) || 0;
          const baseRotY = (grp.userData.baseRotY as number) || 0;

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
      contactTex.dispose();
      assetMap.forEach((grp) => disposeGroup(grp));
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneApiRef.current = null;
    };
  }, []);

  // Sync object mutations into Three.js without remounting canvas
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

  // Keyboard shortcuts for desktop/landscape users (G/R/S/H/Space/Delete)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const key = e.key.toLowerCase();
      if (key === 'h') setDockOpen((v) => !v);
      else if (key === 'g') setGizmoMode('translate');
      else if (key === 'r') setGizmoMode('rotate');
      else if (key === 's') setGizmoMode('scale');
      else if (e.code === 'Space') {
        e.preventDefault();
        setPlaying((p) => !p);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        const activeId = selectedIdRef.current;
        if (activeId) {
          importedGroupsRef.current.delete(activeId);
          onChangeObjectsRef.current((prev) => prev.filter((o) => o.id !== activeId));
          setSelectedId('');
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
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
    api.camera.position.set(9.5, 5.2, 11.2);
    api.controls.target.set(0, 1.0, 0);
    api.controls.update();
    api.requestRender();
  };

  const selectedObj = objects.find((o) => o.id === selectedId) || objects[0] || null;

  const updateSelected = (patch: Partial<StudioSceneObject>) => {
    if (!selectedObj) return;
    onChangeObjects((prev) =>
      prev.map((item) => (item.id === selectedObj.id ? { ...item, ...patch } : item)),
    );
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
      const offsetX = Number(((laneIdx - 1) * 3.8).toFixed(2));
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
    };
    onChangeObjects((prev) => [...prev, newObj]);
    setSelectedId(newId);
    showToast(`Added ${preset.label} to scene`);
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
        // Ground imported model cleanly at bottom-center y=0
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
        triggerBlobDownload(blob, 'studio_preview.png');
        showToast('Downloaded studio_preview.png');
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

  const filteredPresets = STUDIO_PRESETS.filter((p) => p.category === addCategory);

  return (
    <div className="relative min-h-0 flex-1 overflow-hidden bg-neutral-100 dark:bg-neutral-950">
      {/* Isolated WebGL canvas container (zero sibling React HUD inside) */}
      <div ref={mountRef} className="h-full w-full" />

      {/* Minimal Top-Left Scene Spec */}
      <div className="pointer-events-none absolute left-4 top-4 rounded-lg border border-neutral-200/90 bg-white/95 px-3 py-1.5 text-xs text-neutral-700 shadow-sm dark:border-neutral-800 dark:bg-neutral-950/92 dark:text-neutral-200">
        <span className="font-semibold text-neutral-950 dark:text-white">3D Studio</span>
        <span className="mx-2 text-neutral-300 dark:text-neutral-700">·</span>
        <span className="tabular-nums">{objects.length} objects</span>
        {selectedObj && (
          <>
            <span className="mx-2 text-neutral-300 dark:text-neutral-700">·</span>
            <span className="text-blue-600 dark:text-blue-400">{selectedObj.name}</span>
          </>
        )}
      </div>

      {/* Transient Feedback Notice */}
      {toast && (
        <div className="pointer-events-none absolute right-4 top-4 rounded-lg border border-blue-200 bg-white px-3.5 py-2 text-xs font-medium text-blue-700 shadow-sm dark:border-blue-900 dark:bg-neutral-900 dark:text-blue-300">
          {toast}
        </div>
      )}

      {/* Unified Collapsible Bottom Dock (Zero Mid-Screen Side Clutter, No backdrop-filter over WebGL) */}
      <div className="pointer-events-none absolute inset-x-0 bottom-3 flex flex-col items-center px-3">
        <button
          type="button"
          onClick={() => setDockOpen((v) => !v)}
          className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 rounded-md border border-neutral-200 bg-white/95 px-3 py-1 text-[11px] font-medium text-neutral-700 shadow-sm hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900/95 dark:text-neutral-200"
        >
          {dockOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          {dockOpen ? 'Hide Controls' : 'Show Controls'}
        </button>

        {dockOpen && (
          <div className="pointer-events-auto w-full max-w-[940px] rounded-xl border border-neutral-200 bg-white/95 shadow-lg dark:border-neutral-800 dark:bg-neutral-950/95">
            {/* Dock Tab Row */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 px-3 py-2 dark:border-neutral-800">
              <div className="flex items-center gap-1">
                {(
                  [
                    { id: 'scene', label: 'Scene' },
                    { id: 'look', label: 'Materials' },
                    { id: 'animate', label: 'Animate' },
                    { id: 'export', label: 'Export to APK' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setDockTab(tab.id)}
                    className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      dockTab === tab.id
                        ? 'bg-neutral-950 text-white dark:bg-white dark:text-neutral-950'
                        : 'text-neutral-600 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  title="Move (G)"
                  onClick={() => setGizmoMode('translate')}
                  className={`rounded p-1.5 ${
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
                  className={`rounded p-1.5 ${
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
                  className={`rounded p-1.5 ${
                    gizmoMode === 'scale'
                      ? 'bg-blue-600 text-white'
                      : 'text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800'
                  }`}
                >
                  <Scaling className="h-3.5 w-3.5" />
                </button>
                <span className="mx-1 h-4 w-px bg-neutral-200 dark:bg-neutral-700" />
                <button
                  type="button"
                  title="Zoom In"
                  onClick={() => zoomCamera(0.8)}
                  className="rounded p-1.5 text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="Zoom Out"
                  onClick={() => zoomCamera(1.25)}
                  className="rounded p-1.5 text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="Reset Camera View"
                  onClick={resetCamera}
                  className="rounded p-1.5 text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
                <span className="mx-1 h-4 w-px bg-neutral-200 dark:bg-neutral-700" />
                <button
                  type="button"
                  onClick={() => setPlaying((p) => !p)}
                  className="inline-flex items-center gap-1 rounded-md border border-neutral-200 px-2.5 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800 whitespace-nowrap"
                >
                  {playing ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                  {playing ? 'Pause' : 'Play'}
                </button>
              </div>
            </div>

            {/* Dock Body */}
            <div className="max-h-40 overflow-y-auto px-3 py-3 text-xs">
              {dockTab === 'scene' && (
                <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                  {/* Active objects list */}
                  <div className="flex flex-wrap gap-1.5 md:max-w-[44%]">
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

                  {/* Quick Add Preset Picker */}
                  <div className="flex flex-1 flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        onClick={() => addPresetToScene('euro_truck')}
                        className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-blue-700 whitespace-nowrap"
                      >
                        <Plus className="h-3 w-3" />
                        Add Truck
                      </button>
                      <button
                        type="button"
                        onClick={() => addPresetToScene('cargo_trailer')}
                        className="inline-flex items-center gap-1 rounded-md border border-neutral-300 bg-white px-2.5 py-1 text-[11px] font-medium text-neutral-900 hover:border-blue-500 hover:text-blue-600 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 whitespace-nowrap"
                      >
                        <Plus className="h-3 w-3" />
                        Add Trailer
                      </button>
                      <span className="mx-1 h-4 w-px bg-neutral-200 dark:bg-neutral-700" />
                      {(
                        [
                          { id: 'vehicle', label: 'Vehicles' },
                          { id: 'interior', label: 'Bases' },
                          { id: 'character', label: 'Drivers' },
                          { id: 'prop', label: 'Props' },
                        ] as const
                      ).map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setAddCategory(cat.id)}
                          className={`rounded px-2 py-1 text-[11px] font-medium ${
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
                        className="ml-auto inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300 whitespace-nowrap"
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
                    <div className="flex flex-wrap gap-1.5">
                      {filteredPresets.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => addPresetToScene(p.id)}
                          className="inline-flex items-center gap-1 rounded-md border border-neutral-200 bg-white px-2.5 py-1 text-[11px] font-medium text-neutral-800 hover:border-blue-500 hover:text-blue-600 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 whitespace-nowrap"
                        >
                          <Plus className="h-3 w-3" />
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {dockTab === 'look' && selectedObj && (
                <div className="flex flex-wrap items-center gap-5">
                  <label className="flex items-center gap-2 text-neutral-600 dark:text-neutral-400">
                    <span>Primary</span>
                    <input
                      type="color"
                      value={selectedObj.primaryColor}
                      onChange={(e) => updateSelected({ primaryColor: e.target.value })}
                      className="h-7 w-9 rounded border border-neutral-300 bg-transparent dark:border-neutral-700"
                    />
                  </label>
                  <label className="flex items-center gap-2 text-neutral-600 dark:text-neutral-400">
                    <span>Accent</span>
                    <input
                      type="color"
                      value={selectedObj.secondaryColor}
                      onChange={(e) => updateSelected({ secondaryColor: e.target.value })}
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
                  <div className="flex items-center gap-1 border-l border-neutral-200 pl-4 dark:border-neutral-700">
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
                </div>
              )}

              {dockTab === 'animate' && selectedObj && (
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex flex-wrap gap-1">
                    {(['none', 'turntable', 'drive', 'walk', 'wave', 'idle', 'pulse'] as AnimationPreset[]).map((a) => (
                      <button
                        key={a}
                        type="button"
                        onClick={() => updateSelected({ animation: a })}
                        className={`rounded-md border px-2.5 py-1 text-[11px] font-medium capitalize ${
                          selectedObj.animation === a
                            ? 'border-blue-600 bg-blue-600 text-white'
                            : 'border-neutral-200 bg-white text-neutral-700 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300'
                        }`}
                      >
                        {a}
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
                      className="w-24 accent-blue-600"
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
                      className="w-24 accent-blue-600"
                    />
                    <span className="font-mono tabular-nums">{selectedObj.scale.toFixed(1)}×</span>
                  </label>
                </div>
              )}

              {dockTab === 'export' && (
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={exporting}
                    onClick={handleExportGlbToApk}
                    className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
                  >
                    <PackagePlus className="h-3.5 w-3.5" />
                    {exporting ? 'Exporting GLB…' : 'Export GLB Model to APK'}
                  </button>
                  <button
                    type="button"
                    onClick={handleExportSceneJson}
                    className="inline-flex items-center gap-1.5 rounded-md border border-neutral-200 bg-white px-3.5 py-2 text-xs font-medium text-neutral-800 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 whitespace-nowrap"
                  >
                    <FileJson className="h-3.5 w-3.5" />
                    Save Scene &amp; Anim JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCapturePng(false)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-neutral-200 bg-white px-3.5 py-2 text-xs font-medium text-neutral-800 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 whitespace-nowrap"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    Bake Snapshot Texture to APK
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCapturePng(true)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-neutral-200 bg-white px-3.5 py-2 text-xs font-medium text-neutral-600 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300 whitespace-nowrap"
                  >
                    Download PNG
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
