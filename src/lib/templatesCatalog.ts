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

const TRUCK_SPLIT_DASHBOARD_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Truck Cabin Split Dashboard</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; font-family: system-ui, sans-serif; }
  body { background: #0a0a0c; color: #fff; height: 100vh; display: flex; flex-direction: column; overflow: hidden; }
  header { height: 42px; display: flex; align-items: center; justify-content: space-between; padding: 0 12px; background: #141418; border-bottom: 1px solid #27272a; font-size: 13px; }
  .btns button { background: #27272a; color: #fff; border: 0; padding: 6px 10px; border-radius: 6px; margin-left: 6px; font-size: 12px; cursor: pointer; }
  .btns button.active { background: #2563eb; }
  main { flex: 1; display: grid; grid-template-columns: 1fr 1fr; gap: 6px; padding: 6px; min-height: 0; }
  main.map-only { grid-template-columns: 1fr; }
  main.map-only .media-pane { display: none; }
  main.media-only { grid-template-columns: 1fr; }
  main.media-only .map-pane { display: none; }
  .pane { border-radius: 10px; overflow: hidden; border: 1px solid #27272a; background: #111; display: flex; flex-direction: column; }
  .pane-bar { padding: 6px 10px; background: #18181b; display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 11px; color: #a1a1aa; }
  .pane-bar input { flex: 1; background: #09090b; color: #fff; border: 1px solid #27272a; border-radius: 4px; padding: 4px 8px; font-size: 11px; }
  iframe { width: 100%; flex: 1; border: 0; background: #000; }
</style>
</head>
<body>
  <header>
    <strong>Cabin Dashboard — Split Map &amp; Media</strong>
    <div class="btns">
      <button id="bSplit" class="active" onclick="setMode('split')">Split</button>
      <button id="bMap" onclick="setMode('map-only')">Map</button>
      <button id="bMedia" onclick="setMode('media-only')">YouTube</button>
    </div>
  </header>
  <main id="grid">
    <section class="pane map-pane">
      <div class="pane-bar">
        <span>GPS Map</span>
        <input id="mapQuery" placeholder="City or coordinates (e.g. Berlin)" />
        <button onclick="loadMap()" style="background:#2563eb;color:#fff;border:0;padding:4px 8px;border-radius:4px;">Go</button>
      </div>
      <iframe id="mapFrame" src="https://www.openstreetmap.org/export/embed.html?bbox=13.2,52.4,13.6,52.6&layer=mapnik" allowfullscreen></iframe>
    </section>
    <section class="pane media-pane">
      <div class="pane-bar">
        <span>Media</span>
        <input id="ytUrl" placeholder="Paste YouTube video ID or embed URL" />
        <button onclick="loadVideo()" style="background:#dc2626;color:#fff;border:0;padding:4px 8px;border-radius:4px;">Play</button>
      </div>
      <iframe id="ytFrame" src="https://www.youtube.com/embed/jfKfPfyJRdk?rel=0" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>
    </section>
  </main>
  <script>
    function setMode(m) {
      document.getElementById('grid').className = m === 'split' ? '' : m;
      document.getElementById('bSplit').className = m === 'split' ? 'active' : '';
      document.getElementById('bMap').className = m === 'map-only' ? 'active' : '';
      document.getElementById('bMedia').className = m === 'media-only' ? 'active' : '';
    }
    function loadVideo() {
      var raw = document.getElementById('ytUrl').value.trim();
      if (!raw) return;
      var id = raw;
      var match = raw.match(/(?:v=|youtu\\.be\\/|embed\\/)([A-Za-z0-9_-]{6,})/);
      if (match) id = match[1];
      document.getElementById('ytFrame').src = 'https://www.youtube.com/embed/' + encodeURIComponent(id) + '?autoplay=1&rel=0';
    }
    function loadMap() {
      var q = document.getElementById('mapQuery').value.trim();
      if (!q) return;
      document.getElementById('mapFrame').src = 'https://www.openstreetmap.org/search?query=' + encodeURIComponent(q);
    }
  </script>
</body>
</html>
`;

export const TEMPLATE_LIBRARY: TemplateItem[] = [
  {
    id: 'tpl-euro-truck',
    title: 'Euro Semi Truck Pack',
    category: 'vehicle',
    summary: 'Heavy European cab-over semi truck config with roof spoiler, 6-wheel torque, fuel tank, and clearcoat paint.',
    targetPath: 'assets/config/vehicle_euro_truck.json',
    studioPreset: {
      category: 'vehicle',
      presetId: 'euro_truck',
      primaryColor: '#1d4ed8',
      secondaryColor: '#18181b',
      animation: 'drive',
    },
    buildPayload: () =>
      jsonPayload(
        'assets/config/vehicle_euro_truck.json',
        {
          id: 'euro_semi_truck',
          type: 'cab_over_semi',
          horsepower: 540,
          torqueNm: 2650,
          maxSpeedKmh: 90,
          gearCount: 12,
          wheelRadius: 0.48,
          fuelTankLiters: 920,
          hasDashboardWebView: true,
          dashboardUrl: 'file:///android_asset/webview/truck_dashboard.html',
          paint: { color: '#1d4ed8', metalness: 0.78, roughness: 0.22 },
        },
        'Added Euro Semi Truck configuration',
      ),
  },
  {
    id: 'tpl-cargo-trailer',
    title: 'Box Cargo Trailer Pack',
    category: 'vehicle',
    summary: 'Tandem-axle European box trailer config with payload weight, hitch offset, and taillight rig.',
    targetPath: 'assets/config/trailer_box_cargo.json',
    studioPreset: {
      category: 'vehicle',
      presetId: 'cargo_trailer',
      primaryColor: '#f4f4f5',
      secondaryColor: '#334155',
      animation: 'drive',
    },
    buildPayload: () =>
      jsonPayload(
        'assets/config/trailer_box_cargo.json',
        {
          id: 'box_cargo_trailer',
          lengthMeters: 13.6,
          payloadTons: 24,
          axles: 2,
          wheelRadius: 0.46,
          hitchOffsetZ: 3.1,
          bodyColor: '#f4f4f5',
        },
        'Added Box Cargo Trailer configuration',
      ),
  },
  {
    id: 'tpl-webview-dashboard',
    title: 'Cabin Split-Screen WebView (Map + YouTube)',
    category: 'config',
    summary: 'Real working HTML5 split-screen touch dashboard displaying a live GPS map beside a YouTube media player.',
    targetPath: 'assets/webview/truck_dashboard.html',
    buildPayload: () => ({
      path: 'assets/webview/truck_dashboard.html',
      data: encoder.encode(TRUCK_SPLIT_DASHBOARD_HTML),
      mimeType: 'text/html',
      note: 'Added split-screen Map + YouTube cabin dashboard WebView',
    }),
  },
  {
    id: 'tpl-play-games',
    title: 'Google Play Games Config',
    category: 'config',
    summary: 'Official Play Games Services configuration template (APP_ID, sign-in flags, cloud save & leaderboard slots).',
    targetPath: 'assets/config/play_games_config.json',
    buildPayload: () =>
      jsonPayload(
        'assets/config/play_games_config.json',
        {
          enabled: true,
          appId: 'YOUR_12_DIGIT_PLAY_GAMES_APP_ID',
          packageName: 'com.yourstudio.yourgame',
          features: {
            autoSignInOnLaunch: true,
            cloudSaves: true,
            leaderboards: ['distance_driven_km', 'deliveries_completed'],
            achievements: ['first_delivery', 'highway_master'],
          },
          androidManifestMetaData: {
            name: 'com.google.android.gms.games.APP_ID',
            value: '@string/game_services_project_id',
          },
          setupNote:
            'Register your own signing keystore SHA-1 in Google Play Console before official Play Games login will work.',
        },
        'Added Google Play Games configuration template',
      ),
  },
  {
    id: 'tpl-highway-base',
    title: 'Highway Road Base & Map',
    category: 'interior',
    summary: 'Asphalt multi-lane highway slab with concrete guardrails and dashed lane stripes for truck scenes.',
    targetPath: 'assets/config/base_highway_road.json',
    studioPreset: {
      category: 'interior',
      presetId: 'highway_base',
      primaryColor: '#3f3f46',
      secondaryColor: '#facc15',
      animation: 'none',
    },
    buildPayload: () =>
      jsonPayload(
        'assets/config/base_highway_road.json',
        {
          id: 'highway_base',
          lanes: 2,
          widthMeters: 11,
          segmentLengthMeters: 24,
          guardrails: true,
          surfaceGrip: 0.96,
        },
        'Added Highway Road Base config',
      ),
  },
  {
    id: 'tpl-yard-base',
    title: 'Truck Logistics Yard Base',
    category: 'interior',
    summary: 'Wide flat depot ground base with painted parking bays to place multiple trucks and trailers.',
    targetPath: 'assets/config/base_truck_yard.json',
    studioPreset: {
      category: 'interior',
      presetId: 'asphalt_yard',
      primaryColor: '#52525b',
      secondaryColor: '#e4e4e7',
      animation: 'none',
    },
    buildPayload: () =>
      jsonPayload(
        'assets/config/base_truck_yard.json',
        {
          id: 'truck_yard_base',
          dimensions: { width: 18, depth: 18 },
          parkingBays: 6,
          allowMultipleTrucks: true,
        },
        'Added Truck Logistics Yard base layout',
      ),
  },
  {
    id: 'tpl-sports-coupe',
    title: 'Apex GT Coupe Pack',
    category: 'vehicle',
    summary: 'High-speed coupe physics, clearcoat paint material config, wheel suspension, and headlight rig.',
    targetPath: 'assets/config/vehicle_apex_gt.json',
    studioPreset: {
      category: 'vehicle',
      presetId: 'sports_coupe',
      primaryColor: '#dc2626',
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
          massKg: 1360,
          paint: { color: '#dc2626', metalness: 0.85, roughness: 0.16, clearcoat: 1.0 },
        },
        'Added Apex GT Coupe vehicle configuration template',
      ),
  },
  {
    id: 'tpl-city-bus',
    title: 'Metro Coach Bus Rig',
    category: 'vehicle',
    summary: 'Multi-window passenger coach configuration with dual axles, roof AC pods, and route sign.',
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
          passengerCapacity: 48,
          massKg: 11800,
        },
        'Added Metro Coach Bus vehicle setup',
      ),
  },
  {
    id: 'tpl-racer-char',
    title: 'Truck Driver Character',
    category: 'character',
    summary: 'Articulated humanoid driver rig setup with visor helmet, idle/walk/wave clips, and cabin anchor.',
    targetPath: 'assets/config/character_driver.json',
    studioPreset: {
      category: 'character',
      presetId: 'street_racer',
      primaryColor: '#18181b',
      secondaryColor: '#2563eb',
      animation: 'wave',
    },
    buildPayload: () =>
      jsonPayload(
        'assets/config/character_driver.json',
        {
          id: 'character_driver',
          heightMeters: 1.78,
          skeleton: 'humanoid_v2',
          walkSpeed: 1.9,
          animations: ['idle', 'walk', 'wave', 'drive_seat'],
        },
        'Added Truck Driver character rig config',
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
          ],
        },
        'Added Humanoid Walk Cycle keyframe clip',
      ),
  },
  {
    id: 'tpl-shader-rim',
    title: 'Clearcoat Truck Paint GLSL',
    category: 'shader',
    summary: 'Custom GLSL fragment shader with directional lighting, specular gloss, and Fresnel rim reflection.',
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
    title: 'HD Map & Weather Graphics',
    category: 'config',
    summary: 'Ultra render pipeline preset with 2048px shadows, volumetric fog, rain reflections, and 60/120 FPS targets.',
    targetPath: 'assets/config/map_graphics_hd.json',
    buildPayload: () =>
      jsonPayload(
        'assets/config/map_graphics_hd.json',
        {
          preset: 'ultra_hd',
          targetFps: 60,
          renderScale: 1.0,
          antiAliasing: 'MSAA_4X',
          shadowResolution: 2048,
          shadowDistance: 120,
          rainReflections: true,
          dynamicHeadlights: true,
          fogDensity: 0.008,
          toneMapping: 'ACESFilmic',
        },
        'Added HD Map & Weather Graphics config',
      ),
  },
];
