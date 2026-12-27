export type FileCategory =
  | 'texture'
  | 'audio'
  | 'text'
  | 'unity'
  | 'model'
  | 'code'
  | 'xml-bin'
  | 'binary';

export type WorkspaceTab = 'files' | 'studio3d' | 'assets' | 'build' | 'guide';

export interface ZipEntryMeta {
  path: string;
  fileName: string;
  directory: string;
  extension: string;
  category: FileCategory;
  compressionMethod: number; // 0 = stored, 8 = deflate
  crc32: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
  externalAttrs: number;
  generalPurposeFlag: number;
  modTime: number;
  modDate: number;
  extraField: Uint8Array;
  isDirectory: boolean;
  isEncrypted: boolean;
  isZip64: boolean;
}

export type PatchKind = 'modified' | 'added' | 'replaced' | 'deleted';

export interface FilePatch {
  path: string;
  kind: PatchKind;
  data?: Uint8Array;
  mimeType?: string;
  note?: string;
  updatedAt: number;
  originalSize?: number;
  newSize: number;
  category: FileCategory;
}

export interface DetectedEngineInfo {
  engine: string;
  indicators: string[];
  hasUnityBundles: boolean;
  hasIl2Cpp: boolean;
  hasManifest: boolean;
  hasSignatures: boolean;
  abis: string[];
}

export interface ParsedHeaderField {
  label: string;
  value: string;
}

export interface ParsedBinaryInfo {
  format: string;
  summary: string;
  fields: ParsedHeaderField[];
  stringsPreview?: string[];
  jsonPreview?: string;
}

export interface LoadedArchive {
  file: File;
  fileName: string;
  fileSize: number;
  entries: ZipEntryMeta[];
  entryMap: Map<string, ZipEntryMeta>;
  engineInfo: DetectedEngineInfo;
  zipComment: string;
  loadedAt: number;
  isSample?: boolean;
}

export type StudioAssetCategory = 'vehicle' | 'character' | 'interior' | 'prop';

export type AnimationPreset =
  | 'none'
  | 'turntable'
  | 'idle'
  | 'breath_idle'
  | 'drive'
  | 'walk'
  | 'pulse'
  | 'wave'
  | 'sit'
  | 'sleep'
  | 'enter_truck'
  | 'exit_truck';

export type LightingPreset = 'studio' | 'sunset' | 'showroom';

export type CabinScreenMode = 'map' | 'youtube' | 'split';

export type CargoLoadType = 'empty' | 'pallets' | 'steel_pipes' | 'container' | 'fuel_tank';

export interface CargoLoadConfig {
  cargoType: CargoLoadType;
  cargoWeightTons: number;
  deliveryRoute: string;
}

export interface VehicleCabinConfig {
  screenMode: CabinScreenMode;
  youtubeUrl: string;
  mapRegion: string;
  audioPreset: 'diesel_v8' | 'air_horn' | 'turbo_whine' | 'custom_audio';
  audioFilePath?: string;
  controlScheme: 'steering_pedals' | 'touch_arrows' | 'gamepad_wasd';
  customControlMap?: string;
}

export interface StudioSceneObject {
  id: string;
  name: string;
  category: StudioAssetCategory;
  presetId: string;
  position: [number, number, number];
  rotation: [number, number, number]; // degrees for UI ergonomics
  scale: number;
  primaryColor: string;
  secondaryColor: string;
  roughness: number;
  metalness: number;
  emissiveIntensity: number;
  animation: AnimationPreset;
  animationSpeed: number;
  animationAmplitude: number;
  visible: boolean;
  cabinConfig?: VehicleCabinConfig;
  cargoConfig?: CargoLoadConfig;
}

export interface TemplateItem {
  id: string;
  title: string;
  category: 'vehicle' | 'character' | 'interior' | 'animation' | 'shader' | 'config';
  summary: string;
  targetPath: string;
  studioPreset?: {
    category: StudioAssetCategory;
    presetId: string;
    primaryColor: string;
    secondaryColor: string;
    animation?: AnimationPreset;
  };
  buildPayload: () => {
    path: string;
    data: Uint8Array;
    mimeType: string;
    note: string;
  };
}
