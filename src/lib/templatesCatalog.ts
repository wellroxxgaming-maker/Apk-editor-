import { TemplateItem } from '../types/workspace';

const encoder = new TextEncoder();

function jsonPayload(path: string, obj: unknown, note: string) {
  return {
    path,
    data: encoder.encode(JSON.stringify(obj, null, 2)),
    mimeType: 'application/json',
    note,
  };
}

export const TEMPLATE_LIBRARY: TemplateItem[] = [
  {
    id: 'tpl-sports-coupe',
    title: 'Apex GT Coupe Pack',
    category: 'vehicle',
    summary: 'High-speed coupe physics, clearcoat paint material config, wheel suspension, and headlight rig.',
    targetPath: 'assets/config/vehicle_apex_gt.json',
    studioPreset: {
      category: 'vehicle',
      presetId: 'sports_coupe',
      primaryColor: '#1d4ed8',
      secondaryColor: '#18181b',
      animation: 'drive',
    },
    buildPayload: () =>
      jsonPayload(
        'assets/config/vehicle_apex_gt.json',
        {
          id: 'vehicle_apex_gt',
          type: 'sports_coupe',
          topSpeedKmh: 310,
          acceleration: 9.4,
          handling: 0.92,
          brakeForce: 1.4,
          massKg: 1360,
          paint: { color: '#1d4ed8', metalness: 0.85, roughness: 0.16, clearcoat: 1.0 },
          wheels: { radius: 0.36, suspensionTravel: 0.22, grip: 1.15 },
          lights: { headlights: true, taillights: true, beamIntensity: 2.0 },
        },
        'Added Apex GT Coupe vehicle configuration template',
      ),
  },
  {
    id: 'tpl-city-bus',
    title: 'Metro Coach Bus Rig',
    category: 'vehicle',
    summary: 'Multi-window passenger coach configuration with dual axles, roof AC pods, and route LED sign.',
    targetPath: 'assets/config/vehicle_metro_bus.json',
    studioPreset: {
      category: 'vehicle',
      presetId: 'city_bus',
      primaryColor: '#f59e0b',
      secondaryColor: '#1e293b',
      animation: 'drive',
    },
    buildPayload: () =>
      jsonPayload(
        'assets/config/vehicle_metro_bus.json',
        {
          id: 'vehicle_metro_bus',
          type: 'city_bus',
          topSpeedKmh: 112,
          acceleration: 3.1,
          handling: 0.64,
          passengerCapacity: 48,
          massKg: 11800,
          paint: { color: '#f59e0b', metalness: 0.4, roughness: 0.32 },
          doors: { frontDoorOpenAngle: 75, rearDoorOpenAngle: 75 },
        },
        'Added Metro Coach Bus vehicle setup',
      ),
  },
  {
    id: 'tpl-offroad-suv',
    title: 'Highland 4x4 SUV',
    category: 'vehicle',
    summary: 'All-terrain suspension template with high ground clearance, roof rack anchor, and spare tire slot.',
    targetPath: 'assets/config/vehicle_highland_suv.json',
    studioPreset: {
      category: 'vehicle',
      presetId: 'offroad_suv',
      primaryColor: '#15803d',
      secondaryColor: '#27272a',
      animation: 'drive',
    },
    buildPayload: () =>
      jsonPayload(
        'assets/config/vehicle_highland_suv.json',
        {
          id: 'vehicle_highland_suv',
          type: 'offroad_suv',
          drivetrain: '4WD',
          topSpeedKmh: 192,
          suspensionHeight: 0.42,
          wheelRadius: 0.44,
          massKg: 2350,
          paint: { color: '#15803d', metalness: 0.48, roughness: 0.34 },
        },
        'Added Highland 4x4 SUV vehicle config',
      ),
  },
  {
    id: 'tpl-racer-char',
    title: 'Street Racer Character',
    category: 'character',
    summary: 'Articulated humanoid character setup with helmet visor, idle/walk/wave clips, and sprint speeds.',
    targetPath: 'assets/config/character_racer.json',
    studioPreset: {
      category: 'character',
      presetId: 'street_racer',
      primaryColor: '#18181b',
      secondaryColor: '#2563eb',
      animation: 'walk',
    },
    buildPayload: () =>
      jsonPayload(
        'assets/config/character_racer.json',
        {
          id: 'character_racer',
          heightMeters: 1.78,
          skeleton: 'humanoid_v2',
          walkSpeed: 1.9,
          sprintSpeed: 6.4,
          suitColor: '#18181b',
          visorColor: '#2563eb',
          animations: ['idle', 'walk', 'wave', 'enter_vehicle'],
        },
        'Added Street Racer character rig config',
      ),
  },
  {
    id: 'tpl-mech-char',
    title: 'Heavy Mech Unit',
    category: 'character',
    summary: 'Armored biped rig descriptor with shoulder pods, sensor visor glow, and heavy footstep pacing.',
    targetPath: 'assets/config/character_mech.json',
    studioPreset: {
      category: 'character',
      presetId: 'mech_scout',
      primaryColor: '#e4e4e7',
      secondaryColor: '#2563eb',
      animation: 'wave',
    },
    buildPayload: () =>
      jsonPayload(
        'assets/config/character_mech.json',
        {
          id: 'character_mech',
          heightMeters: 2.25,
          armorRating: 95,
          walkSpeed: 1.35,
          primaryColor: '#e4e4e7',
          visorAccent: '#2563eb',
          attachments: ['shoulder_pod_left', 'shoulder_pod_right', 'reactor_pack'],
        },
        'Added Heavy Mech Unit character template',
      ),
  },
  {
    id: 'tpl-loft-interior',
    title: 'Modern Loft Garage',
    category: 'interior',
    summary: 'Clean tiled workshop interior with overhead linear lights, tool workbench, and vehicle showcase bay.',
    targetPath: 'assets/config/interior_loft_garage.json',
    studioPreset: {
      category: 'interior',
      presetId: 'loft_garage',
      primaryColor: '#f4f4f5',
      secondaryColor: '#2563eb',
      animation: 'none',
    },
    buildPayload: () =>
      jsonPayload(
        'assets/config/interior_loft_garage.json',
        {
          id: 'interior_loft_garage',
          dimensions: { width: 10, depth: 8, height: 4.2 },
          floorTileScale: 3,
          wallColor: '#f4f4f5',
          lightStripColor: '#2563eb',
          spawnSlots: [
            { name: 'main_vehicle', pos: [0, 0, 0.2], rotY: 25 },
            { name: 'driver_stand', pos: [2.1, 0, 0.9], rotY: -30 },
          ],
        },
        'Added Modern Loft Garage interior layout',
      ),
  },
  {
    id: 'tpl-showroom-interior',
    title: 'Night Showroom Stage',
    category: 'interior',
    summary: 'Dark architectural turntable stage with glowing perimeter ring and dual spotlight columns.',
    targetPath: 'assets/config/interior_showroom.json',
    studioPreset: {
      category: 'interior',
      presetId: 'showroom_bay',
      primaryColor: '#18181b',
      secondaryColor: '#f59e0b',
      animation: 'turntable',
    },
    buildPayload: () =>
      jsonPayload(
        'assets/config/interior_showroom.json',
        {
          id: 'interior_showroom',
          stageRadius: 3.4,
          turntableRpm: 4.5,
          wallColor: '#18181b',
          accentGlowColor: '#f59e0b',
          lightingPreset: 'showroom',
        },
        'Added Night Showroom Stage interior preset',
      ),
  },
  {
    id: 'tpl-anim-walk',
    title: 'Humanoid Walk Cycle',
    category: 'animation',
    summary: 'Looping 1.2s skeletal keyframe clip for alternating legs, counter-swing arms, and subtle torso bob.',
    targetPath: 'assets/animations/humanoid_walk.anim.json',
    buildPayload: () =>
      jsonPayload(
        'assets/animations/humanoid_walk.anim.json',
        {
          clipName: 'humanoid_walk',
          durationSeconds: 1.2,
          loop: true,
          interpolation: 'cubic',
          tracks: [
            { bone: 'LeftLeg', property: 'rotation.x', keyframes: [{ t: 0, v: 0.45 }, { t: 0.6, v: -0.45 }, { t: 1.2, v: 0.45 }] },
            { bone: 'RightLeg', property: 'rotation.x', keyframes: [{ t: 0, v: -0.45 }, { t: 0.6, v: 0.45 }, { t: 1.2, v: -0.45 }] },
            { bone: 'LeftArm', property: 'rotation.x', keyframes: [{ t: 0, v: -0.38 }, { t: 0.6, v: 0.38 }, { t: 1.2, v: -0.38 }] },
            { bone: 'RightArm', property: 'rotation.x', keyframes: [{ t: 0, v: 0.38 }, { t: 0.6, v: -0.38 }, { t: 1.2, v: 0.38 }] },
            { bone: 'Root', property: 'position.y', keyframes: [{ t: 0, v: 0 }, { t: 0.3, v: 0.05 }, { t: 0.6, v: 0 }, { t: 0.9, v: 0.05 }, { t: 1.2, v: 0 }] },
          ],
        },
        'Added Humanoid Walk Cycle keyframe clip',
      ),
  },
  {
    id: 'tpl-anim-turntable',
    title: 'Turntable 360 Showcase',
    category: 'animation',
    summary: 'Smooth linear 360-degree showcase rotation clip ideal for garages, vehicles, and hero props.',
    targetPath: 'assets/animations/turntable_360.anim.json',
    buildPayload: () =>
      jsonPayload(
        'assets/animations/turntable_360.anim.json',
        {
          clipName: 'turntable_360',
          durationSeconds: 8.0,
          loop: true,
          interpolation: 'linear',
          tracks: [
            { bone: 'Root', property: 'rotation.y', keyframes: [{ t: 0, v: 0 }, { t: 4.0, v: 3.14159 }, { t: 8.0, v: 6.28318 }] },
          ],
        },
        'Added Turntable 360 animation clip',
      ),
  },
  {
    id: 'tpl-shader-rim',
    title: 'Clearcoat Rim GLSL',
    category: 'shader',
    summary: 'Clean custom GLSL fragment shader with directional lighting, specular highlight, and Fresnel rim.',
    targetPath: 'assets/shaders/clearcoat_rim.glsl',
    buildPayload: () => ({
      path: 'assets/shaders/clearcoat_rim.glsl',
      mimeType: 'text/plain',
      note: 'Added Clearcoat Rim GLSL shader',
      data: encoder.encode(`uniform vec3 uColor;
uniform vec3 uRimColor;
uniform float uRimPower;
uniform float uGloss;

varying vec3 vNormal;
varying vec3 vViewDir;

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(vViewDir);
  vec3 L = normalize(vec3(0.5, 0.8, 0.6));
  vec3 H = normalize(L + V);

  float diff = max(dot(N, L), 0.0);
  float spec = pow(max(dot(N, H), 0.0), mix(12.0, 96.0, uGloss));
  float rim = pow(1.0 - max(dot(N, V), 0.0), uRimPower);

  vec3 col = uColor * (0.28 + 0.72 * diff) + vec3(spec * 0.65) + uRimColor * rim * 0.55;
  gl_FragColor = vec4(col, 1.0);
}
`),
    }),
  },
  {
    id: 'tpl-config-graphics',
    title: 'Ultra Graphics Preset',
    category: 'config',
    summary: 'High-fidelity render pipeline config with 60/120 FPS targets, crisp shadows, and tone mapping.',
    targetPath: 'assets/config/graphics_ultra.json',
    buildPayload: () =>
      jsonPayload(
        'assets/config/graphics_ultra.json',
        {
          preset: 'ultra',
          targetFps: 120,
          renderScale: 1.0,
          antiAliasing: 'MSAA_4X',
          shadowResolution: 2048,
          shadowDistance: 95,
          textureQuality: 'full',
          toneMapping: 'ACESFilmic',
          exposure: 1.1,
        },
        'Added Ultra Graphics config preset',
      ),
  },
  {
    id: 'tpl-config-traffic',
    title: 'City Traffic Profile',
    category: 'config',
    summary: 'Spawn density, AI lane speed, and vehicle pool weighting for open-world urban maps.',
    targetPath: 'assets/config/traffic_profile.json',
    buildPayload: () =>
      jsonPayload(
        'assets/config/traffic_profile.json',
        {
          density: 0.72,
          maxActiveVehicles: 42,
          pedestrianDensity: 0.55,
          speedLimitKmh: 60,
          poolWeights: {
            sports_coupe: 0.25,
            city_bus: 0.15,
            offroad_suv: 0.35,
            armored_truck: 0.25,
          },
        },
        'Added City Traffic spawn profile',
      ),
  },
];
