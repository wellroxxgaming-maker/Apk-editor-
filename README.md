# ApkForge — Android APK Editor & 3D Game Asset Studio

**ApkForge** is a clean, high-performance Android `.apk` editor and 3D game asset studio built with React, TypeScript, Tailwind CSS, and Three.js. It runs locally in your browser or as a compiled Android app (`ApkForge.apk`) built automatically by GitHub Actions.

---

## Description

ApkForge lets you import `.apk` files directly from disk—including large game packages—inspect their structure, edit real assets, build or customize 3D vehicles, characters, interiors, and animations, and rebuild an aligned `.apk` archive ready for Android signing.

### മലയാളം വിവരണം (Malayalam Summary)

വലിയ ഗെയിം `.apk` ഫയലുകളും സാധാരണ Android ആപ്പുകളും നേരിട്ട് ഇംപോർട്ട് ചെയ്ത് ഉള്ളിലെ ഫയലുകൾ പരിശോധിക്കാനും, `AndroidManifest.xml` / `resources.arsc` സ്ട്രിംഗുകൾ എഡിറ്റ് ചെയ്യാനും, ടെക്സ്ചറുകൾ/ഓഡിയോ/JSON/GLSL ഷെയ്ഡറുകൾ മാറ്റാനും, **3D Studio** വഴി വണ്ടികൾ, കഥാപാത്രങ്ങൾ, ഇന്റീരിയറുകൾ, അനിമേഷനുകൾ എന്നിവ നിർമ്മിച്ച് `.glb` മോഡലുകളായി APK-യിലേക്ക് ചേർക്കാനും, തുടർന്ന് 4-byte/4096-byte zipalign പാഡിംഗോടുകൂടി പുതിയ `.apk` ആയി റീബിൽഡ് ചെയ്യാനും കഴിയുന്ന ഒരു ആപ്ലിക്കേഷനാണ് **ApkForge**.

---

## Key Features

- **Streaming ZIP64 APK Reader**: Indexes large `.apk` archives directly from disk via `File.slice()` without loading the entire package into memory.
- **UnityFS & Binary Inspection**: Detects game engines (Unity, IL2CPP, Unreal, Godot, Flutter, React Native, Native Android), parses UnityFS AssetBundle headers, DEX bytecode headers, ELF `.so` metadata, and GLB headers.
- **Editable Android Binary XML (`AXML`) & `resources.arsc`**: Parses and rebuilds `ResStringPool` chunks (UTF-8 and UTF-16LE), recomputing string offsets, 4-byte alignment padding, and outer chunk sizes.
- **Interactive Hex Byte Editor**: Inspect and patch individual bytes inside binary files (`.assets`, `.bundle`, `.dex`, `.so`, etc.) directly into the rebuild queue.
- **Complete File Operations**: Create new JSON/XML/GLSL/animation files, add external files, replace, rename/move, duplicate, extract individual entries, and delete files.
- **Texture & Audio Editors**: HTML5 Canvas image editor (brightness, contrast, saturation, hue, flip/rotate, decal text stamp, replace) and audio waveform player/replacer.
- **3D Scene & Asset Studio (Three.js PBR)**: Import real `.glb`/`.gltf` models or assemble composite procedural vehicles, characters, interiors, and props. Adjust materials, lighting presets, transforms, and animations, then export `.glb` models, `.scene.json`, or baked PNG textures straight into your APK.
- **Aligned & Verified APK Rebuild**: Copies unchanged entries verbatim, applies 4-byte alignment for stored assets (`resources.arsc`, textures, audio) and 4096-byte page alignment for stored `.so` libraries, strips stale `META-INF` signatures, and verifies the rebuilt Central Directory.

---

## Automatic Android APK Build (GitHub Actions)

Every push to `main` or `master` (or manual run under **Actions → Build ApkForge Android APK → Run workflow**) runs `.github/workflows/build.yml`:

1. Sets up **Node.js 22** (no `package-lock.json` required) and **Temurin Java JDK 21**
2. Configures the pre-installed **Android SDK 35** (`platform-tools`, `platforms;android-35`, `build-tools;35.0.0`)
3. Runs `npm install --no-audit --no-fund --legacy-peer-deps`, TypeScript check (`npm run lint`), and `npm run build`
4. Packages `dist/` with **Capacitor 7** (`android:largeHeap="true"` enabled for large APK files)
5. Compiles `android/app/build/outputs/apk/debug/app-debug.apk` with Gradle and uploads it as **`ApkForge-Android-APK`** (`ApkForge.apk`)

### How to Download Your Built APK

1. Open your GitHub repository and click the **Actions** tab.
2. Select the latest green **Build ApkForge Android APK** run.
3. Scroll down to **Artifacts** and download **`ApkForge-Android-APK`**.
4. Extract the `.zip` to get **`ApkForge.apk`** and install it on Android.

---

## Suggested GitHub Repository Labels & Topics

- **Short Repository Description**: `Browser & Android APK editor with streaming ZIP64 reading, AXML/ARSC string editing, hex patching, texture/audio editors, and a Three.js 3D game asset studio.`
- **Topics**: `apk-editor`, `android`, `unity`, `threejs`, `capacitor`, `react`, `typescript`, `game-modding`, `github-actions`
- **Issue / Release Labels**: `apk-build`, `unity-assets`, `3d-studio`, `editor`, `bug`, `enhancement`

---

## Local Development

```bash
npm install
npm run dev
```

## Signing Rebuilt APKs for Android

Rebuilt APKs from the editor are aligned and unsigned. Sign with your own keystore before installing on an Android device:

```bash
keytool -genkey -v -keystore release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias app
zipalign -c -v 4 your-app-edited.apk
apksigner sign --ks release.jks --out signed.apk your-app-edited.apk
```
