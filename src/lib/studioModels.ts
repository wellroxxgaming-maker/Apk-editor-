import * as THREE from 'three';
import { AnimationPreset, StudioAssetCategory, StudioSceneObject } from '../types/workspace';

export interface PresetCatalogEntry {
  id: string;
  label: string;
  category: StudioAssetCategory;
  defaultPrimary: string;
  defaultSecondary: string;
  defaultScale: number;
  defaultAnim: AnimationPreset;
  description: string;
}

export const STUDIO_PRESETS: PresetCatalogEntry[] = [
  // Vehicles
  {
    id: 'sports_coupe',
    label: 'Sports Coupe',
    category: 'vehicle',
    defaultPrimary: '#1d4ed8',
    defaultSecondary: '#18181b',
    defaultScale: 1,
    defaultAnim: 'drive',
    description: 'Low-profile GT body with rear wing, tinted canopy, LED strips, and alloy wheels.',
  },
  {
    id: 'city_bus',
    label: 'City Coach Bus',
    category: 'vehicle',
    defaultPrimary: '#f59e0b',
    defaultSecondary: '#1e293b',
    defaultScale: 1,
    defaultAnim: 'drive',
    description: 'Multi-window passenger coach with roof AC unit, mirrors, bumper lights, and dual axles.',
  },
  {
    id: 'offroad_suv',
    label: 'Off-Road 4x4 SUV',
    category: 'vehicle',
    defaultPrimary: '#15803d',
    defaultSecondary: '#27272a',
    defaultScale: 1,
    defaultAnim: 'drive',
    description: 'High-clearance utility vehicle with roof rack, spare wheel, skid plate, and wide tires.',
  },
  {
    id: 'armored_truck',
    label: 'Cargo Truck',
    category: 'vehicle',
    defaultPrimary: '#475569',
    defaultSecondary: '#0f172a',
    defaultScale: 1,
    defaultAnim: 'drive',
    description: 'Heavy-duty cab-over transport truck with ribbed cargo bay, exhaust stacks, and bumper guard.',
  },
  // Characters
  {
    id: 'street_racer',
    label: 'Street Racer',
    category: 'character',
    defaultPrimary: '#18181b',
    defaultSecondary: '#2563eb',
    defaultScale: 1,
    defaultAnim: 'walk',
    description: 'Articulated humanoid rig with jacket torso, helmet visor, hinged limbs, and grounded boots.',
  },
  {
    id: 'tactical_unit',
    label: 'Tactical Operative',
    category: 'character',
    defaultPrimary: '#3f3f46',
    defaultSecondary: '#f59e0b',
    defaultScale: 1,
    defaultAnim: 'idle',
    description: 'Armored vest character with shoulder pauldrons, visor headset, utility pack, and hinged arms.',
  },
  {
    id: 'mech_scout',
    label: 'Mech Unit',
    category: 'character',
    defaultPrimary: '#e4e4e7',
    defaultSecondary: '#2563eb',
    defaultScale: 1,
    defaultAnim: 'wave',
    description: 'Heavy industrial biped with cockpit chest, sensor eye, shoulder pods, and hydraulic legs.',
  },
  // Interiors
  {
    id: 'loft_garage',
    label: 'Modern Loft Garage',
    category: 'interior',
    defaultPrimary: '#f4f4f5',
    defaultSecondary: '#2563eb',
    defaultScale: 1,
    defaultAnim: 'none',
    description: 'Architectural bay with tiled floor, back wall framing, tool bench, light strips, and pillars.',
  },
  {
    id: 'showroom_bay',
    label: 'Showroom Turntable',
    category: 'interior',
    defaultPrimary: '#18181b',
    defaultSecondary: '#f59e0b',
    defaultScale: 1,
    defaultAnim: 'turntable',
    description: 'Circular raised display stage with recessed rim lighting, angled backdrop arch, and pedestals.',
  },
  // Props
  {
    id: 'street_lamp',
    label: 'Street Lamp',
    category: 'prop',
    defaultPrimary: '#27272a',
    defaultSecondary: '#fef08a',
    defaultScale: 1,
    defaultAnim: 'pulse',
    description: 'Tapered steel pole with cantilevered luminaire arm, housing bezel, and warm emitter.',
  },
  {
    id: 'cargo_crate',
    label: 'Supply Crates',
    category: 'prop',
    defaultPrimary: '#b45309',
    defaultSecondary: '#292524',
    defaultScale: 1,
    defaultAnim: 'idle',
    description: 'Reinforced corner-braced game crate cluster sitting flush on the ground plane.',
  },
  {
    id: 'pine_tree',
    label: 'Stylized Pine',
    category: 'prop',
    defaultPrimary: '#166534',
    defaultSecondary: '#78350f',
    defaultScale: 1,
    defaultAnim: 'idle',
    description: 'Multi-tiered tapered conifer canopy with textured trunk base for outdoor scenes.',
  },
];

export function createGridTileTexture(primaryHex: string, secondaryHex: string, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = secondaryHex;
  ctx.lineWidth = 3;
  ctx.globalAlpha = 0.22;
  for (let i = 0; i <= 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }
  ctx.globalAlpha = 0.08;
  ctx.fillStyle = '#000000';
  for (let y = 0; y < 512; y += 128) {
    for (let x = 0; x < 512; x += 128) {
      if ((x / 128 + y / 128) % 2 === 0) {
        ctx.fillRect(x, y, 64, 64);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  return tex;
}

function buildWheel(radius: number, width: number, rimColor: string): THREE.Group {
  const wheel = new THREE.Group();
  wheel.userData.animRole = 'wheel';

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.88,
    metalness: 0.08,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(rimColor),
    roughness: 0.22,
    metalness: 0.88,
  });
  const hubMat = new THREE.MeshStandardMaterial({
    color: 0x09090b,
    roughness: 0.45,
    metalness: 0.5,
  });

  const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 24), tireMat);
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  tire.receiveShadow = true;
  wheel.add(tire);

  const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, width + 0.02, 16), rimMat);
  rim.rotation.z = Math.PI / 2;
  wheel.add(rim);

  // Spokes for clear rotation readability
  const spokeGeo = new THREE.BoxGeometry(width + 0.035, radius * 1.12, 0.045);
  for (let i = 0; i < 3; i++) {
    const spoke = new THREE.Mesh(spokeGeo, hubMat);
    spoke.rotation.x = (i * Math.PI) / 3;
    wheel.add(spoke);
  }

  return wheel;
}

function buildSportsCoupe(cfg: StudioSceneObject, isSoftwareGl: boolean): THREE.Group {
  const root = new THREE.Group();
  const bodyWrap = new THREE.Group();
  bodyWrap.userData.animRole = 'body';
  root.add(bodyWrap);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(cfg.primaryColor),
    roughness: Math.max(0.08, cfg.roughness * 0.45),
    metalness: Math.min(0.95, Math.max(0.35, cfg.metalness)),
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(cfg.secondaryColor),
    roughness: 0.68,
    metalness: 0.25,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e293b,
    roughness: 0.06,
    metalness: 0.1,
    transmission: isSoftwareGl ? 0 : 0.45,
    transparent: true,
    opacity: isSoftwareGl ? 0.52 : 0.85,
  });
  const headLightMat = new THREE.MeshStandardMaterial({
    color: 0xfefce8,
    emissive: 0xfef08a,
    emissiveIntensity: Math.max(0.3, cfg.emissiveIntensity * 2.2),
    roughness: 0.2,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xef4444,
    emissiveIntensity: Math.max(0.3, cfg.emissiveIntensity * 2.0),
    roughness: 0.2,
  });

  // Lower chassis splitter (beveled extrude silhouette)
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-2.1, 0.28);
  hullShape.lineTo(2.15, 0.28);
  hullShape.lineTo(2.2, 0.58);
  hullShape.lineTo(1.7, 0.86);
  hullShape.lineTo(0.85, 0.96);
  hullShape.lineTo(-1.75, 0.94);
  hullShape.lineTo(-2.15, 0.72);
  hullShape.closePath();

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 1.72,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.05,
    bevelSegments: 3,
  });
  hullGeo.center();
  hullGeo.rotateY(Math.PI / 2);
  const hull = new THREE.Mesh(hullGeo, paintMat);
  hull.position.set(0, 0.62, 0);
  hull.castShadow = true;
  hull.receiveShadow = true;
  bodyWrap.add(hull);

  // Cabin greenhouse
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.5, 2.05), glassMat);
  cabin.position.set(0, 1.13, -0.18);
  cabin.castShadow = true;
  bodyWrap.add(cabin);

  // Roof cap
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.09, 1.38), paintMat);
  roof.position.set(0, 1.39, -0.22);
  roof.castShadow = true;
  bodyWrap.add(roof);

  // Side skirts & front splitter
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.14, 4.35), trimMat);
  skirt.position.set(0, 0.32, 0);
  skirt.castShadow = true;
  bodyWrap.add(skirt);

  // Rear wing
  const wingDeck = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.06, 0.34), trimMat);
  wingDeck.position.set(0, 1.24, -1.96);
  wingDeck.castShadow = true;
  bodyWrap.add(wingDeck);
  [-0.55, 0.55].forEach((x) => {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, 0.14), trimMat);
    pylon.position.set(x, 1.07, -1.92);
    bodyWrap.add(pylon);
  });

  // Headlights & Taillights
  [-0.62, 0.62].forEach((x) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.08), headLightMat);
    hl.position.set(x, 0.68, 2.16);
    bodyWrap.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.1, 0.08), tailLightMat);
    tl.position.set(x, 0.78, -2.14);
    bodyWrap.add(tl);
  });

  // Exhaust tips
  [-0.45, 0.45].forEach((x) => {
    const ex = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.22, 12),
      new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.92, roughness: 0.18 }),
    );
    ex.rotation.x = Math.PI / 2;
    ex.position.set(x, 0.36, -2.18);
    bodyWrap.add(ex);
  });

  // Four wheels grounded cleanly at y = 0 (center y = radius)
  const wR = 0.36;
  const positions: Array<[number, number]> = [
    [-0.92, 1.34],
    [0.92, 1.34],
    [-0.92, -1.32],
    [0.92, -1.32],
  ];
  positions.forEach(([x, z]) => {
    const w = buildWheel(wR, 0.26, '#e4e4e7');
    w.position.set(x, wR, z);
    root.add(w);
  });

  return root;
}

function buildCityBus(cfg: StudioSceneObject, isSoftwareGl: boolean): THREE.Group {
  const root = new THREE.Group();
  const bodyWrap = new THREE.Group();
  bodyWrap.userData.animRole = 'body';
  root.add(bodyWrap);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(cfg.primaryColor),
    roughness: Math.max(0.18, cfg.roughness * 0.55),
    metalness: Math.min(0.85, cfg.metalness * 0.75),
    clearcoat: 0.85,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(cfg.secondaryColor),
    roughness: 0.65,
    metalness: 0.2,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.08,
    metalness: 0.15,
    transparent: true,
    opacity: isSoftwareGl ? 0.58 : 0.78,
  });
  const lightMat = new THREE.MeshStandardMaterial({
    color: 0xfefce8,
    emissive: 0xfde047,
    emissiveIntensity: Math.max(0.25, cfg.emissiveIntensity * 2),
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xef4444,
    emissiveIntensity: Math.max(0.25, cfg.emissiveIntensity * 1.8),
  });

  // Main coach hull
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.35, 2.25, 6.2), paintMat);
  body.position.set(0, 1.62, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  bodyWrap.add(body);

  // Lower skirt band
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(2.39, 0.58, 6.26), trimMat);
  skirt.position.set(0, 0.72, 0);
  skirt.castShadow = true;
  bodyWrap.add(skirt);

  // Wrap-around window band
  const windows = new THREE.Mesh(new THREE.BoxGeometry(2.39, 0.86, 5.75), glassMat);
  windows.position.set(0, 1.98, 0.12);
  bodyWrap.add(windows);

  // Windshield
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.14, 1.12, 0.08), glassMat);
  windshield.position.set(0, 1.88, 3.12);
  bodyWrap.add(windshield);

  // Roof AC pods
  [-1.2, 1.2].forEach((z) => {
    const pod = new THREE.Mesh(
      new THREE.BoxGeometry(1.18, 0.24, 1.15),
      new THREE.MeshStandardMaterial({ color: 0xf4f4f5, roughness: 0.48, metalness: 0.1 }),
    );
    pod.position.set(0, 2.86, z);
    pod.castShadow = true;
    bodyWrap.add(pod);
  });

  // Side mirrors
  [-1.32, 1.32].forEach((x) => {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.18), trimMat);
    mirror.position.set(x, 1.88, 2.85);
    bodyWrap.add(mirror);
  });

  // Front headlights & rear taillights
  [-0.86, 0.86].forEach((x) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.08), lightMat);
    hl.position.set(x, 0.84, 3.14);
    bodyWrap.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.28, 0.08), tailMat);
    tl.position.set(x, 0.92, -3.14);
    bodyWrap.add(tl);
  });

  // Destination LED panel
  const dest = new THREE.Mesh(
    new THREE.BoxGeometry(1.36, 0.22, 0.06),
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: Math.max(0.2, cfg.emissiveIntensity * 1.4),
    }),
  );
  dest.position.set(0, 2.52, 3.12);
  bodyWrap.add(dest);

  // Wheels
  const wR = 0.48;
  const wCoords: Array<[number, number]> = [
    [-1.12, 1.95],
    [1.12, 1.95],
    [-1.12, -1.75],
    [1.12, -1.75],
  ];
  wCoords.forEach(([x, z]) => {
    const w = buildWheel(wR, 0.32, '#d4d4d8');
    w.position.set(x, wR, z);
    root.add(w);
  });

  return root;
}

function buildOffroadSuv(cfg: StudioSceneObject, isSoftwareGl: boolean): THREE.Group {
  const root = new THREE.Group();
  const bodyWrap = new THREE.Group();
  bodyWrap.userData.animRole = 'body';
  root.add(bodyWrap);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(cfg.primaryColor),
    roughness: Math.max(0.22, cfg.roughness * 0.65),
    metalness: Math.min(0.85, cfg.metalness * 0.8),
    clearcoat: 0.6,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(cfg.secondaryColor),
    roughness: 0.82,
    metalness: 0.2,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.1,
    transparent: true,
    opacity: isSoftwareGl ? 0.55 : 0.78,
  });
  const lightMat = new THREE.MeshStandardMaterial({
    color: 0xfefce8,
    emissive: 0xfef08a,
    emissiveIntensity: Math.max(0.3, cfg.emissiveIntensity * 2),
  });

  // Lower body
  const lower = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.78, 4.15), paintMat);
  lower.position.set(0, 0.88, 0);
  lower.castShadow = true;
  lower.receiveShadow = true;
  bodyWrap.add(lower);

  // Upper cabin
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.72, 2.55), paintMat);
  cabin.position.set(0, 1.56, -0.42);
  cabin.castShadow = true;
  bodyWrap.add(cabin);

  // Glass belt
  const windows = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.5, 2.38), glassMat);
  windows.position.set(0, 1.56, -0.42);
  bodyWrap.add(windows);

  // Roof rack rails
  [-0.7, 0.7].forEach((x) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 2.1), trimMat);
    rail.position.set(x, 1.98, -0.42);
    bodyWrap.add(rail);
  });
  for (let i = 0; i < 4; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.05, 0.07), trimMat);
    bar.position.set(0, 2.02, -1.25 + i * 0.55);
    bodyWrap.add(bar);
  }

  // Front bull bar & skid plate
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.24, 0.28), trimMat);
  bumper.position.set(0, 0.62, 2.14);
  bodyWrap.add(bumper);

  // Rear spare tire
  const spare = buildWheel(0.38, 0.24, '#a1a1aa');
  spare.rotation.y = Math.PI / 2;
  spare.position.set(0, 1.12, -2.22);
  spare.userData.animRole = '';
  bodyWrap.add(spare);

  // Headlights
  [-0.68, 0.68].forEach((x) => {
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 16), lightMat);
    hl.rotation.x = Math.PI / 2;
    hl.position.set(x, 0.96, 2.08);
    bodyWrap.add(hl);
  });

  // Wheels
  const wR = 0.44;
  [
    [-0.96, 1.32],
    [0.96, 1.32],
    [-0.96, -1.32],
    [0.96, -1.32],
  ].forEach(([x, z]) => {
    const w = buildWheel(wR, 0.3, '#cbd5e1');
    w.position.set(x, wR, z);
    root.add(w);
  });

  return root;
}

function buildCargoTruck(cfg: StudioSceneObject, isSoftwareGl: boolean): THREE.Group {
  const root = new THREE.Group();
  const bodyWrap = new THREE.Group();
  bodyWrap.userData.animRole = 'body';
  root.add(bodyWrap);

  const cabMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(cfg.primaryColor),
    roughness: Math.max(0.2, cfg.roughness * 0.6),
    metalness: Math.min(0.85, cfg.metalness),
    clearcoat: 0.7,
  });
  const cargoMat = new THREE.MeshStandardMaterial({
    color: 0xe4e4e7,
    roughness: 0.56,
    metalness: 0.28,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(cfg.secondaryColor),
    roughness: 0.8,
    metalness: 0.4,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.08,
    transparent: true,
    opacity: isSoftwareGl ? 0.55 : 0.8,
  });

  // Chassis frame
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.28, 6.0), frameMat);
  chassis.position.set(0, 0.62, 0);
  chassis.castShadow = true;
  bodyWrap.add(chassis);

  // Cab
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.9, 1.68), cabMat);
  cab.position.set(0, 1.68, 2.15);
  cab.castShadow = true;
  bodyWrap.add(cab);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.72, 0.08), glassMat);
  windshield.position.set(0, 1.96, 3.0);
  bodyWrap.add(windshield);

  // Cargo box
  const cargo = new THREE.Mesh(new THREE.BoxGeometry(2.28, 2.38, 4.15), cargoMat);
  cargo.position.set(0, 1.94, -0.92);
  cargo.castShadow = true;
  cargo.receiveShadow = true;
  bodyWrap.add(cargo);

  // Rib accents along cargo box
  for (let i = 0; i < 4; i++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(2.34, 2.36, 0.08), frameMat);
    rib.position.set(0, 1.94, -2.55 + i * 1.1);
    bodyWrap.add(rib);
  }

  // Wheels (6-wheel dual rear axle)
  const wR = 0.46;
  const coords: Array<[number, number]> = [
    [-1.06, 2.1],
    [1.06, 2.1],
    [-1.06, -0.95],
    [1.06, -0.95],
    [-1.06, -2.1],
    [1.06, -2.1],
  ];
  coords.forEach(([x, z]) => {
    const w = buildWheel(wR, 0.3, '#d4d4d8');
    w.position.set(x, wR, z);
    root.add(w);
  });

  return root;
}

function buildCharacter(cfg: StudioSceneObject): THREE.Group {
  const root = new THREE.Group();
  const isMech = cfg.presetId === 'mech_scout';
  const isTactical = cfg.presetId === 'tactical_unit';

  const suitMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(cfg.primaryColor),
    roughness: isMech ? 0.32 : 0.68,
    metalness: isMech ? 0.72 : 0.14,
  });
  const accentMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(cfg.secondaryColor),
    roughness: 0.25,
    metalness: 0.6,
    clearcoat: 0.8,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(cfg.secondaryColor),
    emissive: new THREE.Color(cfg.secondaryColor),
    emissiveIntensity: Math.max(0.35, cfg.emissiveIntensity * 2),
    roughness: 0.1,
    metalness: 0.4,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.85,
    metalness: 0.2,
  });

  const scaleH = isMech ? 1.24 : 1;

  // Pelvis / hips
  const pelvis = new THREE.Mesh(
    new THREE.BoxGeometry(0.46 * scaleH, 0.18 * scaleH, 0.28 * scaleH),
    darkMat,
  );
  pelvis.position.set(0, 0.94 * scaleH, 0);
  pelvis.castShadow = true;
  root.add(pelvis);

  // Legs (pivoted at hips)
  [-0.14 * scaleH, 0.14 * scaleH].forEach((x, idx) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(x, 0.9 * scaleH, 0);
    legPivot.userData.animRole = idx === 0 ? 'leftLeg' : 'rightLeg';

    const thigh = new THREE.Mesh(
      new THREE.BoxGeometry(0.18 * scaleH, 0.78 * scaleH, 0.2 * scaleH),
      suitMat,
    );
    thigh.position.set(0, -0.39 * scaleH, 0);
    thigh.castShadow = true;
    legPivot.add(thigh);

    const boot = new THREE.Mesh(
      new THREE.BoxGeometry(0.2 * scaleH, 0.16 * scaleH, 0.3 * scaleH),
      darkMat,
    );
    boot.position.set(0, -0.82 * scaleH, 0.04 * scaleH);
    boot.castShadow = true;
    legPivot.add(boot);

    root.add(legPivot);
  });

  // Torso group
  const torsoWrap = new THREE.Group();
  torsoWrap.position.set(0, 1.02 * scaleH, 0);
  torsoWrap.userData.animRole = 'body';
  root.add(torsoWrap);

  const torso = new THREE.Mesh(
    new THREE.BoxGeometry((isMech ? 0.88 : 0.58) * scaleH, 0.62 * scaleH, (isMech ? 0.56 : 0.32) * scaleH),
    suitMat,
  );
  torso.position.set(0, 0.31 * scaleH, 0);
  torso.castShadow = true;
  torsoWrap.add(torso);

  // Chest plate / vest detail
  const plate = new THREE.Mesh(
    new THREE.BoxGeometry((isMech ? 0.64 : 0.44) * scaleH, 0.36 * scaleH, (isMech ? 0.6 : 0.36) * scaleH),
    accentMat,
  );
  plate.position.set(0, 0.36 * scaleH, 0.02);
  torsoWrap.add(plate);

  // Backpack / utility module
  const pack = new THREE.Mesh(
    new THREE.BoxGeometry(0.38 * scaleH, 0.44 * scaleH, 0.2 * scaleH),
    darkMat,
  );
  pack.position.set(0, 0.36 * scaleH, -0.24 * scaleH);
  pack.castShadow = true;
  torsoWrap.add(pack);

  // Arms (pivoted at shoulders)
  [-1, 1].forEach((side) => {
    const armPivot = new THREE.Group();
    const shoulderX = side * (isMech ? 0.58 : 0.4) * scaleH;
    armPivot.position.set(shoulderX, 0.54 * scaleH, 0);
    armPivot.userData.animRole = side < 0 ? 'leftArm' : 'rightArm';

    if (isTactical || isMech) {
      const pauldron = new THREE.Mesh(
        new THREE.BoxGeometry(0.24 * scaleH, 0.2 * scaleH, 0.26 * scaleH),
        accentMat,
      );
      pauldron.position.set(0, 0.02, 0);
      pauldron.castShadow = true;
      armPivot.add(pauldron);
    }

    const arm = new THREE.Mesh(
      new THREE.BoxGeometry(0.16 * scaleH, 0.62 * scaleH, 0.17 * scaleH),
      suitMat,
    );
    arm.position.set(0, -0.3 * scaleH, 0);
    arm.castShadow = true;
    armPivot.add(arm);

    const hand = new THREE.Mesh(
      new THREE.BoxGeometry(0.15 * scaleH, 0.15 * scaleH, 0.16 * scaleH),
      darkMat,
    );
    hand.position.set(0, -0.66 * scaleH, 0);
    armPivot.add(hand);

    torsoWrap.add(armPivot);
  });

  // Head / Helmet
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.68 * scaleH, 0);
  headPivot.userData.animRole = 'head';

  const head = new THREE.Mesh(
    new THREE.BoxGeometry((isMech ? 0.42 : 0.34) * scaleH, 0.34 * scaleH, (isMech ? 0.4 : 0.34) * scaleH),
    suitMat,
  );
  head.position.set(0, 0.17 * scaleH, 0);
  head.castShadow = true;
  headPivot.add(head);

  const visor = new THREE.Mesh(
    new THREE.BoxGeometry((isMech ? 0.36 : 0.28) * scaleH, 0.11 * scaleH, 0.08 * scaleH),
    visorMat,
  );
  visor.position.set(0, 0.19 * scaleH, (isMech ? 0.2 : 0.16) * scaleH);
  headPivot.add(visor);

  torsoWrap.add(headPivot);

  return root;
}

function buildInterior(cfg: StudioSceneObject, maxAnisotropy: number): THREE.Group {
  const root = new THREE.Group();
  const isShowroom = cfg.presetId === 'showroom_bay';

  const floorTex = createGridTileTexture(
    isShowroom ? '#1f2937' : '#e4e4e7',
    isShowroom ? '#94a3b8' : '#71717a',
    maxAnisotropy,
  );
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: isShowroom ? 0.22 : 0.62,
    metalness: isShowroom ? 0.35 : 0.08,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(cfg.primaryColor),
    roughness: 0.78,
    metalness: 0.08,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.45,
    metalness: 0.55,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(cfg.secondaryColor),
    emissive: new THREE.Color(cfg.secondaryColor),
    emissiveIntensity: Math.max(0.4, cfg.emissiveIntensity * 2),
    roughness: 0.2,
  });

  if (isShowroom) {
    const stageGroup = new THREE.Group();
    stageGroup.userData.animRole = 'body';

    const platform = new THREE.Mesh(
      new THREE.CylinderGeometry(3.4, 3.6, 0.24, 48),
      floorMat,
    );
    platform.position.set(0, 0.12, 0);
    platform.receiveShadow = true;
    stageGroup.add(platform);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(3.42, 0.045, 12, 64),
      glowMat,
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, 0.24, 0);
    stageGroup.add(ring);

    root.add(stageGroup);

    // Backdrop arch behind turntable
    const arch = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.6, 0.26), wallMat);
    arch.position.set(0, 1.8, -4.4);
    arch.receiveShadow = true;
    root.add(arch);

    [-3.1, 3.1].forEach((x) => {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.8, 0.36), trimMat);
      col.position.set(x, 1.9, -4.25);
      col.castShadow = true;
      root.add(col);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.1, 0.06), glowMat);
      strip.position.set(x, 1.85, -4.04);
      root.add(strip);
    });
  } else {
    // Modern Loft Garage floor + rear wall + side wing + workbench
    const floor = new THREE.Mesh(new THREE.BoxGeometry(10, 0.16, 8), floorMat);
    floor.position.set(0, -0.08, 0);
    floor.receiveShadow = true;
    root.add(floor);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(10, 4.2, 0.24), wallMat);
    backWall.position.set(0, 2.1, -3.9);
    backWall.receiveShadow = true;
    root.add(backWall);

    // Ceiling beam + linear light
    const beam = new THREE.Mesh(new THREE.BoxGeometry(10, 0.22, 0.4), trimMat);
    beam.position.set(0, 4.1, -3.8);
    root.add(beam);

    const lightBar = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.08, 0.18), glowMat);
    lightBar.position.set(0, 3.7, -3.72);
    root.add(lightBar);

    // Side structural pillars
    [-4.6, 0, 4.6].forEach((x) => {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 4.1, 0.34), trimMat);
      pillar.position.set(x, 2.05, -3.76);
      pillar.castShadow = true;
      root.add(pillar);
    });

    // Workbench against rear wall
    const benchTop = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.1, 0.8),
      new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.72, metalness: 0.05 }),
    );
    benchTop.position.set(-2.9, 0.92, -3.3);
    benchTop.castShadow = true;
    benchTop.receiveShadow = true;
    root.add(benchTop);

    [-4.05, -1.75].forEach((lx) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.9, 0.68), trimMat);
      leg.position.set(lx, 0.45, -3.3);
      leg.castShadow = true;
      root.add(leg);
    });

    // Cabinet stack right side
    const cabinet = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.5, 0.7), trimMat);
    cabinet.position.set(3.4, 0.75, -3.35);
    cabinet.castShadow = true;
    root.add(cabinet);
  }

  return root;
}

function buildProp(cfg: StudioSceneObject): THREE.Group {
  const root = new THREE.Group();

  if (cfg.presetId === 'street_lamp') {
    const poleMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(cfg.primaryColor),
      roughness: 0.42,
      metalness: 0.75,
    });
    const bulbMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(cfg.secondaryColor),
      emissive: new THREE.Color(cfg.secondaryColor),
      emissiveIntensity: Math.max(0.5, cfg.emissiveIntensity * 2.5),
      roughness: 0.18,
    });

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 0.35, 16), poleMat);
    base.position.set(0, 0.175, 0);
    base.castShadow = true;
    root.add(base);

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.1, 3.8, 12), poleMat);
    pole.position.set(0, 2.2, 0);
    pole.castShadow = true;
    root.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.08, 0.1), poleMat);
    arm.position.set(0.45, 4.08, 0);
    arm.castShadow = true;
    root.add(arm);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.26), poleMat);
    head.position.set(0.92, 4.0, 0);
    root.add(head);

    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.06, 0.18), bulbMat);
    bulb.position.set(0.92, 3.93, 0);
    bulb.userData.animRole = 'beacon';
    root.add(bulb);
  } else if (cfg.presetId === 'cargo_crate') {
    const woodMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(cfg.primaryColor),
      roughness: 0.85,
      metalness: 0.05,
    });
    const braceMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(cfg.secondaryColor),
      roughness: 0.52,
      metalness: 0.55,
    });

    const makeCrate = (s: number) => {
      const g = new THREE.Group();
      const box = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), woodMat);
      box.castShadow = true;
      box.receiveShadow = true;
      g.add(box);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(s + 0.04, 0.08, s + 0.04), braceMat);
      frame.position.set(0, s / 2 - 0.04, 0);
      g.add(frame);
      const frame2 = frame.clone();
      frame2.position.set(0, -s / 2 + 0.04, 0);
      g.add(frame2);
      return g;
    };

    const c1 = makeCrate(0.9);
    c1.position.set(-0.35, 0.45, 0);
    root.add(c1);
    const c2 = makeCrate(0.75);
    c2.position.set(0.55, 0.375, 0.18);
    c2.rotation.y = 0.25;
    root.add(c2);
    const c3 = makeCrate(0.65);
    c3.position.set(-0.3, 1.225, -0.05);
    c3.rotation.y = -0.3;
    root.add(c3);
  } else {
    // Stylized Pine
    const trunkMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(cfg.secondaryColor),
      roughness: 0.92,
      metalness: 0.02,
    });
    const foliageMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(cfg.primaryColor),
      roughness: 0.78,
      metalness: 0.04,
    });

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 1.1, 10), trunkMat);
    trunk.position.set(0, 0.55, 0);
    trunk.castShadow = true;
    root.add(trunk);

    [
      [1.25, 1.45, 1.5],
      [0.98, 1.3, 2.25],
      [0.68, 1.1, 2.95],
    ].forEach(([r, h, y]) => {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 9), foliageMat);
      cone.position.set(0, y, 0);
      cone.castShadow = true;
      cone.receiveShadow = true;
      root.add(cone);
    });
  }

  return root;
}

export function buildProceduralAsset(
  cfg: StudioSceneObject,
  options: { isSoftwareGl: boolean; maxAnisotropy: number },
): THREE.Group {
  let group: THREE.Group;
  switch (cfg.presetId) {
    case 'sports_coupe':
      group = buildSportsCoupe(cfg, options.isSoftwareGl);
      break;
    case 'city_bus':
      group = buildCityBus(cfg, options.isSoftwareGl);
      break;
    case 'offroad_suv':
      group = buildOffroadSuv(cfg, options.isSoftwareGl);
      break;
    case 'armored_truck':
      group = buildCargoTruck(cfg, options.isSoftwareGl);
      break;
    case 'street_racer':
    case 'tactical_unit':
    case 'mech_scout':
      group = buildCharacter(cfg);
      break;
    case 'loft_garage':
    case 'showroom_bay':
      group = buildInterior(cfg, options.maxAnisotropy);
      break;
    default:
      group = buildProp(cfg);
      break;
  }

  group.name = cfg.id;
  group.userData.sceneObjectId = cfg.id;
  group.traverse((child) => {
    child.userData.sceneObjectId = cfg.id;
  });

  group.position.set(cfg.position[0], cfg.position[1], cfg.position[2]);
  group.rotation.set(
    THREE.MathUtils.degToRad(cfg.rotation[0]),
    THREE.MathUtils.degToRad(cfg.rotation[1]),
    THREE.MathUtils.degToRad(cfg.rotation[2]),
  );
  group.scale.setScalar(cfg.scale);
  group.visible = cfg.visible;
  return group;
}

export function disposeGroup(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry?.dispose();
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      mats.forEach((m) => {
        if (m) {
          if ('map' in m && m.map instanceof THREE.Texture) {
            m.map.dispose();
          }
          m.dispose();
        }
      });
    }
  });
}

export function createInitialSceneObjects(): StudioSceneObject[] {
  return [
    {
      id: 'obj-garage-1',
      name: 'Showroom Garage',
      category: 'interior',
      presetId: 'loft_garage',
      position: [0, 0, -0.4],
      rotation: [0, 0, 0],
      scale: 1,
      primaryColor: '#f4f4f5',
      secondaryColor: '#2563eb',
      roughness: 0.5,
      metalness: 0.15,
      emissiveIntensity: 0.7,
      animation: 'none',
      animationSpeed: 1,
      animationAmplitude: 1,
      visible: true,
    },
    {
      id: 'obj-coupe-1',
      name: 'Apex Coupe GT',
      category: 'vehicle',
      presetId: 'sports_coupe',
      position: [-0.3, 0, 0.2],
      rotation: [0, 28, 0],
      scale: 1,
      primaryColor: '#1d4ed8',
      secondaryColor: '#18181b',
      roughness: 0.22,
      metalness: 0.82,
      emissiveIntensity: 0.8,
      animation: 'drive',
      animationSpeed: 1,
      animationAmplitude: 0.6,
      visible: true,
    },
    {
      id: 'obj-racer-1',
      name: 'Street Racer',
      category: 'character',
      presetId: 'street_racer',
      position: [2.1, 0, 0.85],
      rotation: [0, -32, 0],
      scale: 1,
      primaryColor: '#18181b',
      secondaryColor: '#2563eb',
      roughness: 0.55,
      metalness: 0.25,
      emissiveIntensity: 0.7,
      animation: 'wave',
      animationSpeed: 1,
      animationAmplitude: 1,
      visible: true,
    },
  ];
}
