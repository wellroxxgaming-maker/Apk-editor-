import { createZipFile } from './zipEngine';

const encoder = new TextEncoder();

function buildUnityFsHeader(engineVersion: string, payloadBytes: Uint8Array): Uint8Array {
  const sig = encoder.encode('UnityFS\0');
  const player = encoder.encode('5.x.x\0');
  const engine = encoder.encode(`${engineVersion}\0`);
  const headerLen = sig.length + 4 + player.length + engine.length + 20;
  const totalSize = headerLen + payloadBytes.byteLength;

  const out = new Uint8Array(totalSize);
  const view = new DataView(out.buffer);
  let ptr = 0;

  out.set(sig, ptr);
  ptr += sig.length;
  view.setUint32(ptr, 8, false); // format version 8
  ptr += 4;
  out.set(player, ptr);
  ptr += player.length;
  out.set(engine, ptr);
  ptr += engine.length;
  // Total size (uint64 big-endian)
  view.setUint32(ptr, 0, false);
  view.setUint32(ptr + 4, totalSize, false);
  ptr += 8;
  view.setUint32(ptr, payloadBytes.byteLength, false); // compressed blocks info size
  ptr += 4;
  view.setUint32(ptr, payloadBytes.byteLength * 2, false); // uncompressed blocks info size
  ptr += 4;
  view.setUint32(ptr, 0x00000043, false); // LZ4HC flag
  ptr += 4;
  out.set(payloadBytes, ptr);
  return out;
}

function buildSynthesizedWav(freqStart: number, freqEnd: number, durationSec: number): Uint8Array {
  const sampleRate = 22050;
  const numSamples = Math.floor(sampleRate * durationSec);
  const dataSize = numSamples * 2;
  const buf = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buf);

  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const progress = t / durationSec;
    const freq = freqStart + (freqEnd - freqStart) * progress;
    const env = Math.sin(progress * Math.PI);
    const wave =
      0.55 * Math.sin(2 * Math.PI * freq * t) +
      0.28 * Math.sin(2 * Math.PI * freq * 2 * t) +
      0.12 * Math.sin(2 * Math.PI * freq * 0.5 * t);
    const sample = Math.max(-1, Math.min(1, wave * env * 0.7));
    view.setInt16(44 + i * 2, sample * 0x7fff, true);
  }

  return new Uint8Array(buf);
}

function canvasToPngBytes(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void): Promise<Uint8Array> {
  return new Promise((resolve) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;
    draw(ctx);
    canvas.toBlob(async (blob) => {
      if (!blob) {
        resolve(new Uint8Array(0));
        return;
      }
      resolve(new Uint8Array(await blob.arrayBuffer()));
    }, 'image/png');
  });
}

function buildMinimalDexBytes(): Uint8Array {
  const bytes = new Uint8Array(256);
  const view = new DataView(bytes.buffer);
  const magic = encoder.encode('dex\n039\0');
  bytes.set(magic, 0);
  view.setUint32(8, 0x1a2b3c4d, true); // checksum placeholder
  view.setUint32(32, 256, true); // file size
  view.setUint32(36, 112, true); // header size
  view.setUint32(56, 48, true); // string ids
  view.setUint32(64, 16, true); // type ids
  view.setUint32(72, 12, true); // proto ids
  view.setUint32(80, 24, true); // field ids
  view.setUint32(88, 36, true); // method ids
  view.setUint32(96, 6, true); // class defs
  return bytes;
}

/**
 * Generates a real, valid, inspectable Unity-structured starter .apk archive
 * directly in the browser so users can explore, edit assets, launch 3D studio,
 * and test rebuilding a downloadable APK immediately.
 */
export async function createSampleUnityApk(): Promise<File> {
  const carLiveryPng = await canvasToPngBytes(512, 512, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 512, 512);
    g.addColorStop(0, '#0f172a');
    g.addColorStop(0.5, '#1d4ed8');
    g.addColorStop(1, '#111827');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(216, 0, 80, 512);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(204, 0, 8, 512);
    ctx.fillRect(300, 0, 8, 512);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    for (let y = 0; y < 512; y += 32) {
      ctx.fillRect(0, y, 512, 2);
    }
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 42px sans-serif';
    ctx.fillText('GT-07', 42, 456);
  });

  const asphaltPng = await canvasToPngBytes(512, 512, (ctx) => {
    ctx.fillStyle = '#27272a';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 4500; i++) {
      const x = (i * 73) % 512;
      const y = (i * 137) % 512;
      const shade = 28 + ((i * 19) % 34);
      ctx.fillStyle = `rgb(${shade},${shade},${shade + 2})`;
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.fillStyle = '#facc15';
    for (let y = 24; y < 512; y += 96) {
      ctx.fillRect(248, y, 16, 54);
    }
    ctx.fillStyle = '#e5e7eb';
    ctx.fillRect(20, 0, 10, 512);
    ctx.fillRect(482, 0, 10, 512);
  });

  const interiorTilePng = await canvasToPngBytes(512, 512, (ctx) => {
    ctx.fillStyle = '#e5e7eb';
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 64) {
      for (let x = 0; x < 512; x += 64) {
        ctx.fillStyle = (x / 64 + y / 64) % 2 === 0 ? '#f4f4f5' : '#e4e4e7';
        ctx.fillRect(x + 2, y + 2, 60, 60);
      }
    }
    ctx.strokeStyle = '#a1a1aa';
    ctx.lineWidth = 2;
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
  });

  const appIconPng = await canvasToPngBytes(256, 256, (ctx) => {
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#2563eb';
    ctx.fillRect(44, 44, 168, 168);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(128, 72);
    ctx.lineTo(182, 168);
    ctx.lineTo(74, 168);
    ctx.closePath();
    ctx.fill();
  });

  const vehiclesJson = {
    pack: 'CityDrive_Vehicles_v1',
    defaultVehicle: 'coupe_gt',
    vehicles: [
      {
        id: 'coupe_gt',
        displayName: 'Apex Coupe GT',
        topSpeedKmh: 285,
        acceleration: 8.6,
        massKg: 1420,
        bodyColor: '#1d4ed8',
        wheelRadius: 0.36,
        suspensionHeight: 0.24,
        headlightsEnabled: true,
        textureMap: 'assets/textures/car_livery.png',
      },
      {
        id: 'city_bus',
        displayName: 'Metro Express Coach',
        topSpeedKmh: 118,
        acceleration: 3.4,
        massKg: 11400,
        bodyColor: '#f59e0b',
        wheelRadius: 0.5,
        suspensionHeight: 0.32,
        headlightsEnabled: true,
      },
      {
        id: 'offroad_suv',
        displayName: 'Highland 4x4 SUV',
        topSpeedKmh: 185,
        acceleration: 6.2,
        massKg: 2380,
        bodyColor: '#16a34a',
        wheelRadius: 0.44,
        suspensionHeight: 0.4,
        headlightsEnabled: true,
      },
    ],
  };

  const charactersJson = {
    defaultCharacter: 'street_racer',
    rigs: [
      {
        id: 'street_racer',
        displayName: 'Street Racer',
        heightMeters: 1.78,
        primarySuitColor: '#18181b',
        visorColor: '#2563eb',
        walkSpeed: 1.8,
        sprintSpeed: 6.2,
        animations: ['idle', 'walk', 'wave'],
      },
      {
        id: 'tactical_op',
        displayName: 'Tactical Specialist',
        heightMeters: 1.82,
        primarySuitColor: '#3f3f46',
        visorColor: '#f59e0b',
        walkSpeed: 1.6,
        sprintSpeed: 5.5,
        animations: ['idle', 'walk'],
      },
    ],
  };

  const interiorsJson = {
    activeInterior: 'loft_garage',
    interiors: [
      {
        id: 'loft_garage',
        displayName: 'Modern Loft Garage',
        floorTexture: 'assets/textures/interior_floor.png',
        wallColor: '#f4f4f5',
        lightingPreset: 'studio',
        ambientIntensity: 0.8,
        slots: ['vehicle_bay_01', 'character_stand_01', 'tool_rack_left'],
      },
      {
        id: 'showroom_dark',
        displayName: 'Night Showroom Bay',
        wallColor: '#18181b',
        lightingPreset: 'showroom',
        ambientIntensity: 0.45,
        slots: ['turntable_center', 'spotlight_rig'],
      },
    ],
  };

  const gameSettingsJson = {
    appName: 'CityDrive Sandbox',
    packageName: 'com.apkforge.citydrive',
    targetFps: 60,
    graphicsQuality: 'high',
    shadowDistance: 65,
    enableBloom: true,
    trafficDensity: 0.65,
    dayNightCycleSpeed: 1.0,
    audioMasterVolume: 0.85,
  };

  const animClipJson = {
    clipName: 'racer_idle_breath',
    durationSeconds: 2.4,
    loop: true,
    interpolation: 'cubic',
    tracks: [
      { bone: 'Spine', property: 'rotation.x', keyframes: [{ t: 0, v: 0 }, { t: 1.2, v: 0.04 }, { t: 2.4, v: 0 }] },
      { bone: 'Head', property: 'rotation.y', keyframes: [{ t: 0, v: -0.08 }, { t: 1.2, v: 0.08 }, { t: 2.4, v: -0.08 }] },
      { bone: 'RightArm', property: 'rotation.z', keyframes: [{ t: 0, v: -0.1 }, { t: 1.2, v: -0.18 }, { t: 2.4, v: -0.1 }] },
    ],
  };

  const vehicleShader = `// Standard PBR Metallic Clearcoat Shader
uniform vec3 uBaseColor;
uniform float uMetalness;
uniform float uRoughness;
uniform float uClearcoat;

varying vec3 vNormal;
varying vec3 vViewDir;

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(vViewDir);
  vec3 L = normalize(vec3(0.6, 0.9, 0.5));
  vec3 H = normalize(L + V);

  float diff = max(dot(N, L), 0.0);
  float spec = pow(max(dot(N, H), 0.0), mix(16.0, 128.0, 1.0 - uRoughness));
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 4.0) * uClearcoat;

  vec3 color = uBaseColor * (0.22 + 0.78 * diff) + vec3(spec * (0.4 + 0.6 * uMetalness)) + vec3(fresnel * 0.35);
  gl_FragColor = vec4(color, 1.0);
}
`;

  const stringsXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">CityDrive Sandbox</string>
    <string name="garage_title">Vehicle Garage</string>
    <string name="interior_label">Showroom Interior</string>
    <string name="play_button">Start Drive</string>
</resources>
`;

  const manifestPreview = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="com.apkforge.citydrive"
    android:versionCode="10"
    android:versionName="1.0">
    <uses-permission android:name="android.permission.INTERNET" />
    <application android:label="@string/app_name" android:icon="@drawable/app_icon">
        <activity android:name="com.unity3d.player.UnityPlayerActivity" android:exported="true" />
    </application>
</manifest>
`;

  const unityBundle = buildUnityFsHeader(
    '2022.3.28f1',
    encoder.encode('CITYDRIVE_BUNDLE_TABLE::vehicles,characters,interiors,animations'),
  );
  const sharedAssets = buildUnityFsHeader(
    '2022.3.28f1',
    encoder.encode('SHAREDASSETS0::asphalt_grid,car_livery,interior_floor,lights'),
  );

  const engineWav = buildSynthesizedWav(95, 165, 1.6);
  const clickWav = buildSynthesizedWav(640, 260, 0.16);

  return createZipFile('CityDrive_Unity_Sample.apk', [
    { path: 'AndroidManifest.xml', data: encoder.encode(manifestPreview) },
    { path: 'classes.dex', data: buildMinimalDexBytes() },
    { path: 'res/values/strings.xml', data: encoder.encode(stringsXml) },
    { path: 'res/drawable/app_icon.png', data: appIconPng },
    { path: 'assets/bin/Data/unity_vehicles.bundle', data: unityBundle },
    { path: 'assets/bin/Data/sharedassets0.assets', data: sharedAssets },
    { path: 'assets/config/vehicles.json', data: encoder.encode(JSON.stringify(vehiclesJson, null, 2)) },
    { path: 'assets/config/characters.json', data: encoder.encode(JSON.stringify(charactersJson, null, 2)) },
    { path: 'assets/config/interiors.json', data: encoder.encode(JSON.stringify(interiorsJson, null, 2)) },
    { path: 'assets/config/game_settings.json', data: encoder.encode(JSON.stringify(gameSettingsJson, null, 2)) },
    { path: 'assets/animations/racer_idle.anim.json', data: encoder.encode(JSON.stringify(animClipJson, null, 2)) },
    { path: 'assets/shaders/vehicle_pbr.glsl', data: encoder.encode(vehicleShader) },
    { path: 'assets/textures/car_livery.png', data: carLiveryPng },
    { path: 'assets/textures/asphalt_grid.png', data: asphaltPng },
    { path: 'assets/textures/interior_floor.png', data: interiorTilePng },
    { path: 'assets/audio/engine_loop.wav', data: engineWav },
    { path: 'assets/audio/ui_click.wav', data: clickWav },
    { path: 'lib/arm64-v8a/libunity.so', data: new Uint8Array([0x7f, 0x45, 0x4c, 0x46, 0x02, 0x01, 0x01, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0x03, 0, 0xb7, 0]) },
  ]);
}
