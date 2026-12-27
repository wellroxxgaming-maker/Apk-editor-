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
  // Vehicles (Trucks first for Truck Sim modding)
  {
    id: 'euro_truck',
    label: 'Euro Semi Truck',
    category: 'vehicle',
    defaultPrimary: '#1d4ed8',
    defaultSecondary: '#18181b',
    defaultScale: 1,
    defaultAnim: 'drive',
    description: 'Cab-over European heavy semi truck with high roof spoiler, chrome grille, twin stacks, and 6 wheels.',
  },
  {
    id: 'cargo_trailer',
    label: 'Box Cargo Trailer',
    category: 'vehicle',
    defaultPrimary: '#f4f4f5',
    defaultSecondary: '#334155',
    defaultScale: 1,
    defaultAnim: 'drive',
    description: 'Long tandem-axle European box trailer with side underrun guards, rear doors, and landing gear.',
  },
  {
    id: 'sports_coupe',
    label: 'Sports Coupe',
    category: 'vehicle',
    defaultPrimary: '#dc2626',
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
    description: 'Rigid cab-over transport truck with ribbed cargo bay and dual rear axles.',
  },
  // Characters
  {
    id: 'street_racer',
    label: 'Truck Driver',
    category: 'character',
    defaultPrimary: '#18181b',
    defaultSecondary: '#2563eb',
    defaultScale: 1,
    defaultAnim: 'wave',
    description: 'Articulated humanoid driver rig with visor cap, hinged limbs, and grounded boots.',
  },
  {
    id: 'tactical_unit',
    label: 'Depot Worker',
    category: 'character',
    defaultPrimary: '#f59e0b',
    defaultSecondary: '#18181b',
    defaultScale: 1,
    defaultAnim: 'idle',
    description: 'High-visibility ground crew character with vest, headset, and hinged arms.',
  },
  {
    id: 'mech_scout',
    label: 'Mech Unit',
    category: 'character',
    defaultPrimary: '#e4e4e7',
    defaultSecondary: '#2563eb',
    defaultScale: 1,
    defaultAnim: 'walk',
    description: 'Heavy industrial biped with cockpit chest, sensor eye, and hydraulic legs.',
  },
  // Interiors / Ground Bases
  {
    id: 'highway_base',
    label: 'Highway Road Base',
    category: 'interior',
    defaultPrimary: '#3f3f46',
    defaultSecondary: '#facc15',
    defaultScale: 1,
    defaultAnim: 'none',
    description: 'Wide multi-lane asphalt highway base with dashed center lines, shoulders, and guardrails.',
  },
  {
    id: 'asphalt_yard',
    label: 'Truck Yard Base',
    category: 'interior',
    defaultPrimary: '#52525b',
    defaultSecondary: '#e4e4e7',
    defaultScale: 1,
    defaultAnim: 'none',
    description: 'Flat logistics depot ground base with painted parking bays for multiple trucks and trailers.',
  },
  {
    id: 'loft_garage',
    label: 'Truck Service Garage',
    category: 'interior',
    defaultPrimary: '#f4f4f5',
    defaultSecondary: '#2563eb',
    defaultScale: 1,
    defaultAnim: 'none',
    description: 'Architectural bay with tiled floor, back wall framing, workbench, light strips, and pillars.',
  },
  {
    id: 'showroom_bay',
    label: 'Showroom Turntable',
    category: 'interior',
    defaultPrimary: '#18181b',
    defaultSecondary: '#f59e0b',
    defaultScale: 1,
    defaultAnim: 'turntable',
    description: 'Circular raised display stage with recessed rim lighting and backdrop arch.',
  },
  // Props
  {
    id: 'fuel_station',
    label: 'Fuel Pump Canopy',
    category: 'prop',
    defaultPrimary: '#2563eb',
    defaultSecondary: '#f8fafc',
    defaultScale: 1,
    defaultAnim: 'none',
    description: 'Highway truck stop fuel island with steel canopy, pillars, and twin diesel dispensers.',
  },
  {
    id: 'street_lamp',
    label: 'Highway Lamp',
    category: 'prop',
    defaultPrimary: '#27272a',
    defaultSecondary: '#fef08a',
    defaultScale: 1,
    defaultAnim: 'pulse',
    description: 'Tapered steel pole with cantilevered luminaire arm and warm emitter.',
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
    label: 'Highway Pine',
    category: 'prop',
    defaultPrimary: '#166534',
    defaultSecondary: '#78350f',
    defaultScale: 1,
    defaultAnim: 'idle',
    description: 'Multi-tiered tapered conifer canopy with textured trunk base.',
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

function createRoadTexture(asphaltHex: string, stripeHex: string, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = asphaltHex;
  ctx.fillRect(0, 0, 512, 512);

  // Fine asphalt grit
  for (let i = 0; i < 4200; i++) {
    const x = (i * 83) % 512;
    const y = (i * 151) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Outer edge white lines
  ctx.fillStyle = '#f4f4f5';
  ctx.fillRect(28, 0, 12, 512);
  ctx.fillRect(472, 0, 12, 512);

  // Center dashed line
  ctx.fillStyle = stripeHex;
  for (let y = 16; y < 512; y += 96) {
    ctx.fillRect(249, y, 14, 52);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  return tex;
}

function createYardTexture(baseHex: string, lineHex: string, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 3600; i++) {
    const x = (i * 67) % 512;
    const y = (i * 113) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.07)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Painted truck parking bays
  ctx.strokeStyle = lineHex;
  ctx.lineWidth = 6;
  ctx.globalAlpha = 0.72;
  for (let x = 64; x <= 448; x += 128) {
    ctx.beginPath();
    ctx.moveTo(x, 30);
    ctx.lineTo(x, 220);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, 292);
    ctx.lineTo(x, 482);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(64, 30);
  ctx.lineTo(448, 30);
  ctx.moveTo(64, 482);
  ctx.lineTo(448, 482);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  return tex;
}

function buildWheel(radius: number, width: number, rimColor: string): THREE.Group {
  const wheel = new THREE.Group();
  wheel.userData.animRole = 'wheel';

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.9,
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

  const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.6, radius * 0.6, width + 0.02, 16), rimMat);
  rim.rotation.z = Math.PI / 2;
  wheel.add(rim);

  const spokeGeo = new THREE.BoxGeometry(width + 0.035, radius * 1.1, 0.045);
  for (let i = 0; i < 3; i++) {
    const spoke = new THREE.Mesh(spokeGeo, hubMat);
    spoke.rotation.x = (i * Math.PI) / 3;
    wheel.add(spoke);
  }
  return wheel;
}

function buildEuroTruck(cfg: StudioSceneObject, isSoftwareGl: boolean): THREE.Group {
  const root = new THREE.Group();
  const bodyWrap = new THREE.Group();
  bodyWrap.userData.animRole = 'body';
  root.add(bodyWrap);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(cfg.primaryColor),
    roughness: Math.max(0.1, cfg.roughness * 0.48),
    metalness: Math.min(0.92, Math.max(0.35, cfg.metalness)),
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(cfg.secondaryColor),
    roughness: 0.72,
    metalness: 0.25,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe4e4e7,
    roughness: 0.16,
    metalness: 0.94,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.06,
    metalness: 0.1,
    transparent: true,
    opacity: isSoftwareGl ? 0.56 : 0.78,
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfefce8,
    emissive: 0xfef08a,
    emissiveIntensity: Math.max(0.35, cfg.emissiveIntensity * 2.2),
  });
  const amberMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: Math.max(0.3, cfg.emissiveIntensity * 1.8),
  });

  // Heavy steel chassis rails
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.28, 5.4), trimMat);
  chassis.position.set(0, 0.68, -0.2);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  bodyWrap.add(chassis);

  // Fuel tanks along both sides
  [-0.95, 0.95].forEach((x) => {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.35, 16), chromeMat);
    tank.rotation.x = Math.PI / 2;
    tank.position.set(x, 0.66, -0.35);
    tank.castShadow = true;
    bodyWrap.add(tank);
  });

  // Fifth-wheel hitch plate
  const hitch = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.5, 0.12, 20), trimMat);
  hitch.position.set(0, 0.88, -1.55);
  bodyWrap.add(hitch);

  // Tall Euro Cab-Over Cabin
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.38, 2.15, 2.25), paintMat);
  cab.position.set(0, 1.98, 1.35);
  cab.castShadow = true;
  cab.receiveShadow = true;
  bodyWrap.add(cab);

  // Aerodynamic roof wind deflector
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.55, 1.35), paintMat);
  spoiler.position.set(0, 3.22, 0.98);
  spoiler.rotation.x = 0.24;
  spoiler.castShadow = true;
  bodyWrap.add(spoiler);

  // Sun visor strip over windshield
  const visor = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.18, 0.24), trimMat);
  visor.position.set(0, 2.74, 2.5);
  bodyWrap.add(visor);

  // Roof marker LEDs
  [-0.75, -0.25, 0.25, 0.75].forEach((x) => {
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.08), amberMat);
    led.position.set(x, 3.06, 2.48);
    bodyWrap.add(led);
  });

  // Wide panoramic windshield + side windows
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.92, 0.08), glassMat);
  windshield.position.set(0, 2.22, 2.48);
  bodyWrap.add(windshield);
  [-1.2, 1.2].forEach((x) => {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.78, 1.15), glassMat);
    win.position.set(x, 2.22, 1.72);
    bodyWrap.add(win);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.52, 0.12), trimMat);
    mirror.position.set(x * 1.14, 2.16, 2.38);
    bodyWrap.add(mirror);
  });

  // Iconic ribbed chrome front grille
  const grilleBg = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.78, 0.08), trimMat);
  grilleBg.position.set(0, 1.28, 2.48);
  bodyWrap.add(grilleBg);
  for (let i = 0; i < 4; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.065, 0.11), chromeMat);
    slat.position.set(0, 1.02 + i * 0.18, 2.49);
    bodyWrap.add(slat);
  }

  // Bumper & Headlights
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.36, 0.3), trimMat);
  bumper.position.set(0, 0.74, 2.44);
  bumper.castShadow = true;
  bodyWrap.add(bumper);
  [-0.88, 0.88].forEach((x) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.08), headMat);
    hl.position.set(x, 0.76, 2.58);
    bodyWrap.add(hl);
  });

  // Twin vertical chrome exhaust stacks behind cab
  [-1.08, 1.08].forEach((x) => {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 2.35, 12), chromeMat);
    pipe.position.set(x, 2.05, 0.12);
    pipe.castShadow = true;
    bodyWrap.add(pipe);
  });

  // Six heavy wheels (1 steer axle + 2 drive axles)
  const wR = 0.48;
  const coords: Array<[number, number]> = [
    [-1.12, 1.56],
    [1.12, 1.56],
    [-1.12, -1.05],
    [1.12, -1.05],
    [-1.12, -2.2],
    [1.12, -2.2],
  ];
  coords.forEach(([x, z]) => {
    const w = buildWheel(wR, 0.32, '#d4d4d8');
    w.position.set(x, wR, z);
    root.add(w);
  });

  return root;
}

function buildCargoTrailer(cfg: StudioSceneObject): THREE.Group {
  const root = new THREE.Group();
  const bodyWrap = new THREE.Group();
  bodyWrap.userData.animRole = 'body';
  root.add(bodyWrap);

  const boxMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(cfg.primaryColor),
    roughness: Math.max(0.28, cfg.roughness * 0.75),
    metalness: Math.min(0.65, cfg.metalness * 0.6),
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(cfg.secondaryColor),
    roughness: 0.68,
    metalness: 0.38,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xef4444,
    emissiveIntensity: Math.max(0.3, cfg.emissiveIntensity * 1.8),
  });

  // Trailer body
  const box = new THREE.Mesh(new THREE.BoxGeometry(2.42, 2.55, 7.6), boxMat);
  box.position.set(0, 2.28, 0);
  box.castShadow = true;
  box.receiveShadow = true;
  bodyWrap.add(box);

  // Corner vertical frame strips
  [-1.22, 1.22].forEach((x) => {
    [-3.75, 0, 3.75].forEach((z) => {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.58, 0.1), frameMat);
      strip.position.set(x, 2.28, z);
      bodyWrap.add(strip);
    });
  });

  // Chassis beam + side underrun guards
  const frame = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.24, 7.3), frameMat);
  frame.position.set(0, 0.9, 0);
  bodyWrap.add(frame);

  [-1.18, 1.18].forEach((x) => {
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 3.1), frameMat);
    guard.position.set(x, 0.65, 0.4);
    bodyWrap.add(guard);
  });

  // Landing gear legs
  [-0.78, 0.78].forEach((x) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.92, 0.14), frameMat);
    leg.position.set(x, 0.46, 2.35);
    leg.castShadow = true;
    bodyWrap.add(leg);
  });

  // Rear taillights
  [-0.86, 0.86].forEach((x) => {
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.08), tailMat);
    tl.position.set(x, 0.96, -3.82);
    bodyWrap.add(tl);
  });

  // Tandem rear axles
  const wR = 0.46;
  [
    [-1.12, -1.65],
    [1.12, -1.65],
    [-1.12, -2.8],
    [1.12, -2.8],
  ].forEach(([x, z]) => {
    const w = buildWheel(wR, 0.3, '#d4d4d8');
    w.position.set(x, wR, z);
    root.add(w);
  });

  return root;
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

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.5, 2.05), glassMat);
  cabin.position.set(0, 1.13, -0.18);
  cabin.castShadow = true;
  bodyWrap.add(cabin);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.09, 1.38), paintMat);
  roof.position.set(0, 1.39, -0.22);
  bodyWrap.add(roof);

  const skirt = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.14, 4.35), trimMat);
  skirt.position.set(0, 0.32, 0);
  bodyWrap.add(skirt);

  const wingDeck = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.06, 0.34), trimMat);
  wingDeck.position.set(0, 1.24, -1.96);
  bodyWrap.add(wingDeck);
  [-0.55, 0.55].forEach((x) => {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, 0.14), trimMat);
    pylon.position.set(x, 1.07, -1.92);
    bodyWrap.add(pylon);
  });

  [-0.62, 0.62].forEach((x) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.08), headLightMat);
    hl.position.set(x, 0.68, 2.16);
    bodyWrap.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.1, 0.08), tailLightMat);
    tl.position.set(x, 0.78, -2.14);
    bodyWrap.add(tl);
  });

  const wR = 0.36;
  [
    [-0.92, 1.34],
    [0.92, 1.34],
    [-0.92, -1.32],
    [0.92, -1.32],
  ].forEach(([x, z]) => {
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

  const body = new THREE.Mesh(new THREE.BoxGeometry(2.35, 2.25, 6.2), paintMat);
  body.position.set(0, 1.62, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  bodyWrap.add(body);

  const skirt = new THREE.Mesh(new THREE.BoxGeometry(2.39, 0.58, 6.26), trimMat);
  skirt.position.set(0, 0.72, 0);
  bodyWrap.add(skirt);

  const windows = new THREE.Mesh(new THREE.BoxGeometry(2.39, 0.86, 5.75), glassMat);
  windows.position.set(0, 1.98, 0.12);
  bodyWrap.add(windows);

  [-1.2, 1.2].forEach((z) => {
    const pod = new THREE.Mesh(
      new THREE.BoxGeometry(1.18, 0.24, 1.15),
      new THREE.MeshStandardMaterial({ color: 0xf4f4f5, roughness: 0.48, metalness: 0.1 }),
    );
    pod.position.set(0, 2.86, z);
    bodyWrap.add(pod);
  });

  const wR = 0.48;
  [
    [-1.12, 1.95],
    [1.12, 1.95],
    [-1.12, -1.75],
    [1.12, -1.75],
  ].forEach(([x, z]) => {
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

  const lower = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.78, 4.15), paintMat);
  lower.position.set(0, 0.88, 0);
  lower.castShadow = true;
  lower.receiveShadow = true;
  bodyWrap.add(lower);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.72, 2.55), paintMat);
  cabin.position.set(0, 1.56, -0.42);
  cabin.castShadow = true;
  bodyWrap.add(cabin);

  const windows = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.5, 2.38), glassMat);
  windows.position.set(0, 1.56, -0.42);
  bodyWrap.add(windows);

  const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.24, 0.28), trimMat);
  bumper.position.set(0, 0.62, 2.14);
  bodyWrap.add(bumper);

  const spare = buildWheel(0.38, 0.24, '#a1a1aa');
  spare.rotation.y = Math.PI / 2;
  spare.position.set(0, 1.12, -2.22);
  spare.userData.animRole = '';
  bodyWrap.add(spare);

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

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.28, 6.0), frameMat);
  chassis.position.set(0, 0.62, 0);
  bodyWrap.add(chassis);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.9, 1.68), cabMat);
  cab.position.set(0, 1.68, 2.15);
  cab.castShadow = true;
  bodyWrap.add(cab);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.72, 0.08), glassMat);
  windshield.position.set(0, 1.96, 3.0);
  bodyWrap.add(windshield);

  const cargo = new THREE.Mesh(new THREE.BoxGeometry(2.28, 2.38, 4.15), cargoMat);
  cargo.position.set(0, 1.94, -0.92);
  cargo.castShadow = true;
  cargo.receiveShadow = true;
  bodyWrap.add(cargo);

  const wR = 0.46;
  [
    [-1.06, 2.1],
    [1.06, 2.1],
    [-1.06, -0.95],
    [1.06, -0.95],
    [-1.06, -2.1],
    [1.06, -2.1],
  ].forEach(([x, z]) => {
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

  const pelvis = new THREE.Mesh(
    new THREE.BoxGeometry(0.46 * scaleH, 0.18 * scaleH, 0.28 * scaleH),
    darkMat,
  );
  pelvis.position.set(0, 0.94 * scaleH, 0);
  root.add(pelvis);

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
    legPivot.add(boot);
    root.add(legPivot);
  });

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

  const plate = new THREE.Mesh(
    new THREE.BoxGeometry((isMech ? 0.64 : 0.44) * scaleH, 0.36 * scaleH, (isMech ? 0.6 : 0.36) * scaleH),
    accentMat,
  );
  plate.position.set(0, 0.36 * scaleH, 0.02);
  torsoWrap.add(plate);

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
      armPivot.add(pauldron);
    }

    const arm = new THREE.Mesh(
      new THREE.BoxGeometry(0.16 * scaleH, 0.62 * scaleH, 0.17 * scaleH),
      suitMat,
    );
    arm.position.set(0, -0.3 * scaleH, 0);
    arm.castShadow = true;
    armPivot.add(arm);

    torsoWrap.add(armPivot);
  });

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

  if (cfg.presetId === 'highway_base') {
    const roadTex = createRoadTexture(cfg.primaryColor, cfg.secondaryColor, maxAnisotropy);
    const roadMat = new THREE.MeshStandardMaterial({
      map: roadTex,
      roughness: 0.88,
      metalness: 0.05,
    });
    const slab = new THREE.Mesh(new THREE.BoxGeometry(11, 0.18, 24), roadMat);
    slab.position.set(0, -0.09, 0);
    slab.receiveShadow = true;
    root.add(slab);

    // Concrete shoulder guardrails
    const railMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, roughness: 0.75, metalness: 0.15 });
    [-5.35, 5.35].forEach((x) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.65, 24), railMat);
      rail.position.set(x, 0.32, 0);
      rail.castShadow = true;
      rail.receiveShadow = true;
      root.add(rail);
    });
    return root;
  }

  if (cfg.presetId === 'asphalt_yard') {
    const yardTex = createYardTexture(cfg.primaryColor, cfg.secondaryColor, maxAnisotropy);
    const yardMat = new THREE.MeshStandardMaterial({
      map: yardTex,
      roughness: 0.85,
      metalness: 0.06,
    });
    const slab = new THREE.Mesh(new THREE.BoxGeometry(18, 0.2, 18), yardMat);
    slab.position.set(0, -0.1, 0);
    slab.receiveShadow = true;
    root.add(slab);
    return root;
  }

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
    const platform = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.4, 0.24, 48), floorMat);
    platform.position.set(0, 0.12, 0);
    platform.receiveShadow = true;
    stageGroup.add(platform);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(4.22, 0.05, 12, 64), glowMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, 0.24, 0);
    stageGroup.add(ring);
    root.add(stageGroup);

    const arch = new THREE.Mesh(new THREE.BoxGeometry(8.6, 3.8, 0.26), wallMat);
    arch.position.set(0, 1.9, -4.8);
    root.add(arch);
  } else {
    const floor = new THREE.Mesh(new THREE.BoxGeometry(12, 0.16, 10), floorMat);
    floor.position.set(0, -0.08, 0);
    floor.receiveShadow = true;
    root.add(floor);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(12, 4.4, 0.24), wallMat);
    backWall.position.set(0, 2.2, -4.9);
    backWall.receiveShadow = true;
    root.add(backWall);

    const lightBar = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.08, 0.18), glowMat);
    lightBar.position.set(0, 3.85, -4.72);
    root.add(lightBar);

    [-5.4, 0, 5.4].forEach((x) => {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 4.3, 0.34), trimMat);
      pillar.position.set(x, 2.15, -4.76);
      pillar.castShadow = true;
      root.add(pillar);
    });
  }

  return root;
}

function buildProp(cfg: StudioSceneObject): THREE.Group {
  const root = new THREE.Group();

  if (cfg.presetId === 'fuel_station') {
    const canopyMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(cfg.primaryColor),
      roughness: 0.35,
      metalness: 0.45,
    });
    const whiteMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(cfg.secondaryColor),
      roughness: 0.5,
      metalness: 0.15,
    });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.7, metalness: 0.3 });

    // Island curb
    const island = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.22, 6.4), whiteMat);
    island.position.set(0, 0.11, 0);
    island.receiveShadow = true;
    root.add(island);

    // Steel columns
    [-2.4, 2.4].forEach((z) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 4.2, 16), whiteMat);
      col.position.set(0, 2.1, z);
      col.castShadow = true;
      root.add(col);
    });

    // Overhead canopy fascia
    const roof = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.52, 8.2), canopyMat);
    roof.position.set(0, 4.35, 0);
    roof.castShadow = true;
    root.add(roof);

    // Diesel pumps
    [-0.95, 0.95].forEach((z) => {
      const pump = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.45, 0.65), whiteMat);
      pump.position.set(0, 0.92, z);
      pump.castShadow = true;
      root.add(pump);
      const screen = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.34, 0.68), darkMat);
      screen.position.set(0, 1.25, z);
      root.add(screen);
    });
    return root;
  }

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
    root.add(base);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.1, 3.8, 12), poleMat);
    pole.position.set(0, 2.2, 0);
    pole.castShadow = true;
    root.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.08, 0.1), poleMat);
    arm.position.set(0.45, 4.08, 0);
    root.add(arm);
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
    case 'euro_truck':
      group = buildEuroTruck(cfg, options.isSoftwareGl);
      break;
    case 'cargo_trailer':
      group = buildCargoTrailer(cfg);
      break;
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
    case 'highway_base':
    case 'asphalt_yard':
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
      id: 'obj-yard-1',
      name: 'Truck Yard Base',
      category: 'interior',
      presetId: 'asphalt_yard',
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: 1,
      primaryColor: '#52525b',
      secondaryColor: '#e4e4e7',
      roughness: 0.85,
      metalness: 0.06,
      emissiveIntensity: 0.4,
      animation: 'none',
      animationSpeed: 1,
      animationAmplitude: 1,
      visible: true,
    },
    {
      id: 'obj-euro-1',
      name: 'Euro Semi Truck',
      category: 'vehicle',
      presetId: 'euro_truck',
      position: [0, 0, 3.2],
      rotation: [0, 0, 0],
      scale: 1,
      primaryColor: '#1d4ed8',
      secondaryColor: '#18181b',
      roughness: 0.25,
      metalness: 0.78,
      emissiveIntensity: 0.9,
      animation: 'drive',
      animationSpeed: 1,
      animationAmplitude: 0.6,
      visible: true,
    },
    {
      id: 'obj-trailer-1',
      name: 'Box Cargo Trailer',
      category: 'vehicle',
      presetId: 'cargo_trailer',
      position: [0, 0, -2.5],
      rotation: [0, 0, 0],
      scale: 1,
      primaryColor: '#f4f4f5',
      secondaryColor: '#334155',
      roughness: 0.42,
      metalness: 0.28,
      emissiveIntensity: 0.8,
      animation: 'drive',
      animationSpeed: 1,
      animationAmplitude: 0.6,
      visible: true,
    },
    {
      id: 'obj-driver-1',
      name: 'Truck Driver',
      category: 'character',
      presetId: 'street_racer',
      position: [2.8, 0, 3.6],
      rotation: [0, -35, 0],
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
