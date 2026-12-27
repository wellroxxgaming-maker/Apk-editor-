import React from 'react';
import {
  ArrowRight,
  Box,
  FileCode2,
  FolderArchive,
  Gamepad2,
  Globe,
  Hammer,
  Layers,
  Terminal,
} from 'lucide-react';
import { WorkspaceTab } from '../types/workspace';

interface GuideWorkspaceProps {
  onNavigate: (tab: WorkspaceTab) => void;
}

interface GuideSection {
  id: string;
  icon: React.ReactNode;
  titleEn: string;
  titleMl: string;
  targetTab: WorkspaceTab;
  actionLabel: string;
  points: Array<{ heading: string; detail: string }>;
  note?: string;
}

const GUIDE_SECTIONS: GuideSection[] = [
  {
    id: 'files-extract',
    icon: <FolderArchive className="h-4 w-4 text-blue-600 dark:text-blue-400" />,
    titleEn: '1. Import & Full Extract (APK / assets)',
    titleMl: 'APK ഇംപോർട്ട് & ഫുൾ എക്സ്ട്രാക്ട്',
    targetTab: 'files',
    actionLabel: 'Open Files',
    points: [
      {
        heading: 'Open any .apk file',
        detail:
          'മുകളിലെ Import APK ബട്ടൺ വഴി എത്ര വലിയ .apk ഫയലും തുറക്കാം. സ്ട്രീമിംഗ് റീഡർ ഉപയോഗിക്കുന്നതുകൊണ്ട് ഫോണിന്റെ RAM നിറയാതെ തന്നെ ഫയലുകൾ ലിസ്റ്റ് ചെയ്യും.',
      },
      {
        heading: 'Folder Browser & Extract All Folders',
        detail:
          'Files ടാബിൽ Folders / All ടോഗിളും ബ്രെഡ്‌ക്രംബ്സും ഉപയോഗിച്ച് assets/, res/, lib/ പോലുള്ള യഥാർത്ഥ ഫോൾഡറുകൾ തുറന്നു കാണാം. Extract All Folders അമർത്തുമ്പോൾ ഓരോ ഫയലും ചിതറാതെ Internal Storage / Download / ApkForge / <Game>_extracted / <exact/folders>/ ആയി പ്രത്യേക ഫോൾഡറുകളിലായി ഓട്ടോമാറ്റിക്കായി സേവ് ആകും.',
      },
      {
        heading: 'Texture Photos Gallery & APK Structure Map',
        detail:
          'Files ടാബിലെ Texture Photos അമർത്തിയാൽ ഗെയിമിലെ എല്ലാ ചിത്രങ്ങളും (PNG/JPG/WebP) ഫോട്ടോ തമ്പ്‌നെയിലുകളായി കാണാനും Scan Unity Bundles വഴി ബണ്ടിലുകളിലെ ഫോട്ടോകൾ എടുക്കാനും കഴിയും. APK Map വഴി ഗെയിമിന്റെ മുഴുവൻ ഫോൾഡർ ഘടനയും കാണാം.',
      },
      {
        heading: 'Save Direct to Downloads/ApkForge or Choose Folder',
        detail:
          'പുതിയ Android APK-യിൽ Downloads ബട്ടൺ അമർത്തുമ്പോൾ ഫയലുകളും Extract All .zip-ഉം Build ചെയ്ത .apk-യും നേരിട്ട് ഫോണിന്റെ Internal Storage / Download / ApkForge ഫോൾഡറിലേക്ക് സേവ് ആകും. മറ്റൊരു ഫോൾഡർ തിരഞ്ഞെടുക്കാൻ Choose Folder ഉപയോഗിക്കുക. (Settings-ൽ ഫോൾഡർ പേരും Next-Step Guide Bar ഓൺ/ഓഫ് ചെയ്യാം.)',
      },
      {
        heading: 'File Replace on Xiaomi / MIUI',
        detail:
          'Replace Manifest, Replace Texture തുടങ്ങിയ എല്ലാ റീപ്ലേസ് ബട്ടണുകളും ഏത് ഫയൽ മാനേജറിലും ഫയൽ കാണുന്ന വിധം ക്രമീകരിച്ചിട്ടുണ്ട്. ഫയൽ സൈസ് & റിസൾട്ട് സന്ദേശം തത്സമയം കാണിക്കും.',
      },
    ],
    note: 'Honest limit: Compiled C# / Java / IL2CPP machine code (.so, .dex) cannot be converted back to clean editable source code inside a browser. Extract All gives you every resource, config, texture, audio, bundle, and raw binary file.',
  },
  {
    id: 'manifest-arsc',
    icon: <FileCode2 className="h-4 w-4 text-blue-600 dark:text-blue-400" />,
    titleEn: '2. AndroidManifest.xml & resources.arsc',
    titleMl: 'മനിഫെസ്റ്റ് എഡിറ്റ്, എക്സ്പോർട്ട് & ഇൻ-പ്ലേസ് റീപ്ലേസ്',
    targetTab: 'files',
    actionLabel: 'Open Manifest',
    points: [
      {
        heading: 'One-tap Manifest & Replace Manifest',
        detail:
          'Files ടാബിന്റെ മുകളിലുള്ള Manifest ബട്ടൺ വഴി AndroidManifest.xml തുറക്കാം; Replace Manifest അമർത്തി ഫോണിന്റെ Internal Storage-ൽ നിന്നുള്ള ഫയൽ അവിടെത്തന്നെ പകരമായി ഇടാം.',
      },
      {
        heading: 'Binary String Pool Editor & Structure Scan',
        detail:
          'Strings ടാബിൽ ആപ്പിന്റെ പേരും പെർമിഷൻ സ്ട്രിംഗുകളും മാറ്റാം. Structure ടാബിൽ ബൈനറി / യൂണിറ്റി ഫയലുകളുടെ അകത്തുള്ള എംബഡഡ് ഫോട്ടോകളും അസറ്റ് പാത്തുകളും പരിശോധിക്കാം.',
      },
    ],
  },
  {
    id: 'hex-editor',
    icon: <Terminal className="h-4 w-4 text-blue-600 dark:text-blue-400" />,
    titleEn: '3. Hex Editor (Search, Jump & Patch)',
    titleMl: 'ഹെക്സ് എഡിറ്റർ ഉപയോഗിക്കുന്ന വിധം',
    targetTab: 'files',
    actionLabel: 'Open Files',
    points: [
      {
        heading: 'Find ASCII or Hex bytes',
        detail:
          'Find ബോക്സിൽ സാധാരണ ടെക്സ്റ്റ് (ഉദാ: UnityFS) അല്ലെങ്കിൽ Hex സീക്വൻസ് (ഉദാ: 50 4B 03 04) ടൈപ്പ് ചെയ്ത് Find അമർത്തിയാൽ നേരെ ആ ഓഫ്‌സെറ്റിലേക്ക് പോകും.',
      },
      {
        heading: 'Go to exact Offset',
        detail:
          'Offset ബോക്സിൽ 0x100 പോലുള്ള വിലാസം നൽകി Go അമർത്താം. ഏതെങ്കിലും ബൈറ്റിൽ ടാപ്പ് ചെയ്താൽ Hex, Dec, ASCII വിവരങ്ങൾ മുകളിൽ കാണിക്കും.',
      },
      {
        heading: 'Apply patches',
        detail:
          'വലിയ ഫയലുകൾ പൂർണ്ണമായി എഡിറ്റ് ചെയ്യാൻ Load Full File to Edit Hex അമർത്തുക. ബൈറ്റ് മാറ്റിയ ശേഷം Set → Apply Byte(s) ക്ലിക്ക് ചെയ്യുക.',
      },
    ],
  },
  {
    id: 'studio-3d',
    icon: <Box className="h-4 w-4 text-blue-600 dark:text-blue-400" />,
    titleEn: '4. 3D Studio — Ground Bases, Euro Trucks & Trailers',
    titleMl: '3D സ്റ്റുഡിയോ: ബേസ്, ട്രക്ക്, ട്രെയിലർ & കൺട്രോളുകൾ',
    targetTab: 'studio3d',
    actionLabel: 'Open 3D Studio',
    points: [
      {
        heading: 'From APK Assets (Models, Truck Skins, Trees & Unity Data)',
        detail:
          '3D Studio-യിലെ From APK ടാബിൽ നിങ്ങൾ ഇംപോർട്ട് ചെയ്ത ഗെയിം APK-യിലെ യഥാർത്ഥ .glb/.gltf/.obj മോഡലുകളും PNG/JPG/WebP സ്കിനുകളും Unity ബണ്ടിലുകളും കാണാം. ഏത് സ്കിനും തിരഞ്ഞെടുത്ത 3D ട്രക്കിൽ നേരിട്ട് അപ്ലൈ ചെയ്യാനും Replace ചെയ്യാനും കഴിയും.',
      },
      {
        heading: 'Sleeping Areas & Lie Down Character Pose',
        detail:
          'Sleep Bed ബട്ടൺ വഴി റെസ്റ്റ് ബെഡ് വെക്കാം; Lie Driver on Bed അമർത്തുമ്പോൾ ഡ്രൈവർ ബെഡിൽ തിരശ്ചീനമായി കിടന്നുറങ്ങുന്ന ആനിമേഷൻ പ്ലേ ആകും (Animate ടാബിൽ Sit / Sleep ഉണ്ട്).',
      },
      {
        heading: 'Cabin Screen, Audio Upload & Controls Auto-Connect',
        detail:
          'Cabin & Controls ടാബിൽ Map / YouTube / Split Screen തിരഞ്ഞെടുക്കാം, ഫോണിൽ നിന്ന് MP3/WAV ഓഡിയോ അപ്‌ലോഡ് ചെയ്യാം, Enter / Bind & Connect അമർത്തി W/A/S/D അല്ലെങ്കിൽ Touch Drive ബട്ടണുകൾ വഴി വണ്ടി ഓടിക്കാം.',
      },
      {
        heading: 'Truck Enter / Exit Door & Breathing Animations',
        detail:
          'Enter Truck / Exit Truck ബട്ടണുകൾ അമർത്തിയാൽ ഡ്രൈവർ ചവിട്ടുപടി കയറി വാതിൽ തുറന്ന് സീറ്റിലിരുന്ന് വാതിലടയ്ക്കും. Animate ടാബിൽ Breath Idle, Enter Truck, Exit Truck എന്നിവയുണ്ട്.',
      },
      {
        heading: 'Cargo Load, Weight & Auto-Sync to APK',
        detail:
          'ട്രെയിലറിലേക്ക് Empty / Pallets / Pipes / Container / Fuel Tank ലോഡുകളും ഭാരവും (0–44t) റൂട്ടും തിരഞ്ഞെടുക്കാം. 3D സീനിലെ എല്ലാ മാറ്റങ്ങളും ഓട്ടോമാറ്റിക്കായി world_layout.json, deliveries.json, vehicles.json എന്നീ ഫയലുകളായി APK Build ക്യൂവിലേക്ക് ചേർക്കും.',
      },
    ],
  },
  {
    id: 'webview-dashboard',
    icon: <Globe className="h-4 w-4 text-blue-600 dark:text-blue-400" />,
    titleEn: '5. Split-Screen WebView (Map + YouTube Cabin Dashboard)',
    titleMl: 'ട്രക്ക് ഡാഷ്‌ബോർഡ്: മാപ്പും യൂട്യൂബും ഒരേ സ്ക്രീനിൽ',
    targetTab: 'assets',
    actionLabel: 'Open Templates',
    points: [
      {
        heading: 'Ready HTML dashboard template',
        detail:
          'Templates ടാബിൽ നിന്ന് Cabin Split-Screen WebView (Map + YouTube) തിരഞ്ഞെടുത്ത് Add to APK ക്ലിക്ക് ചെയ്യുക. ഇത് assets/webview/truck_dashboard.html എന്ന ഫയലായി APK-യിൽ ചേർക്കും.',
      },
      {
        heading: 'Split / Map / YouTube modes',
        detail:
          'OpenStreetMap മാപ്പും YouTube എംബഡും ഒരേ സമയം കാണിക്കാനും ഒറ്റ ക്ലിക്കിൽ മാപ്പോ യൂട്യൂബോ ഫുൾ സ്ക്രീനാക്കാനും കഴിയുന്ന ലേഔട്ടാണിത്.',
      },
    ],
    note: 'Honest limit: Closed compiled games like Truckers of Europe do not automatically open a new WebView HTML file placed in assets/. Showing an interactive WebView overlay inside a third-party Unity game requires modifying the original Android source code (or native plugin) and ensuring INTERNET permission is enabled.',
  },
  {
    id: 'play-games',
    icon: <Gamepad2 className="h-4 w-4 text-blue-600 dark:text-blue-400" />,
    titleEn: '6. Google Play Games Sign-In Setup',
    titleMl: 'Google Play Games ലോഗിൻ സെറ്റപ്പ്',
    targetTab: 'assets',
    actionLabel: 'Open Templates',
    points: [
      {
        heading: 'Config template included',
        detail:
          'Templates → Google Play Games Config വഴി assets/config/play_games_config.json APK-യിൽ ചേർക്കാം. അതിൽ നിങ്ങളുടെ Play Console APP_ID, packageName, achievements, leaderboards ID-കൾ ക്രമീകരിക്കാം.',
      },
      {
        heading: 'Required AndroidManifest meta-data',
        detail:
          'സ്വന്തം ഗെയിം ബിൽഡ് ചെയ്യുമ്പോൾ AndroidManifest.xml-ൽ <meta-data android:name="com.google.android.gms.games.APP_ID" android:value="@string/game_services_project_id" /> ഉണ്ടായിരിക്കണം.',
      },
    ],
    note: 'Important: Google Play Games verifies the APK signing certificate SHA-1 on Google servers. If you re-sign a third-party APK with your own keystore, the original developer Play Games sign-in will stop working unless you register your package name and SHA-1 in your own Google Play Console project.',
  },
  {
    id: 'graphics-build',
    icon: <Layers className="h-4 w-4 text-blue-600 dark:text-blue-400" />,
    titleEn: '7. New Graphics, Maps, Rebuild & Signing',
    titleMl: 'ഗ്രാഫിക്സ്, മാപ്പുകൾ, APK റീബിൽഡ് & സൈനിംഗ്',
    targetTab: 'build',
    actionLabel: 'Open Build',
    points: [
      {
        heading: 'Add HD graphics & map bases',
        detail:
          'Templates ടാബിലെ HD Map & Weather Graphics, Highway Road Base & Map, Truck Logistics Yard Base എന്നിവ ഒറ്റ ടാപ്പിൽ APK-യിൽ ചേർക്കാം. Textures എഡിറ്റ് ചെയ്യാൻ Files-ൽ ഏത് PNG/JPG-യും തുറക്കുക.',
      },
      {
        heading: 'Aligned APK Rebuild',
        detail:
          'Build ടാബിൽ പോയി Rebuild APK അമർത്തുക. ഇത് resources.arsc-ന് 4-byte അലൈൻമെന്റും .so ഫയലുകൾക്ക് 4096-byte അലൈൻമെന്റും നൽകി Central Directory പരിശോധിച്ച ശേഷമേ .apk ഡൗൺലോഡ് ചെയ്യൂ.',
      },
      {
        heading: 'Sign before installing on Android',
        detail:
          'ബ്രൗസറിൽ നിന്ന് കിട്ടുന്ന APK അൺസൈൻഡ് ആയിരിക്കും. ഫോണിൽ ഇൻസ്റ്റാൾ ചെയ്യുന്നതിന് Build ടാബിൽ കാണിക്കുന്ന keytool, zipalign, apksigner കമാൻഡുകൾ ഉപയോഗിച്ച് നിങ്ങളുടെ കീസ്റ്റോർ കൊണ്ട് സൈൻ ചെയ്യണം.',
      },
    ],
  },
];

export const GuideWorkspace: React.FC<GuideWorkspaceProps> = ({ onNavigate }) => {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-white dark:bg-neutral-950">
      <div className="mx-auto max-w-5xl px-5 py-8 md:py-10">
        <div className="border-b border-neutral-200 pb-6 dark:border-neutral-800">
          <h1 className="text-2xl font-bold tracking-tight text-neutral-950 dark:text-white md:text-3xl">
            ApkForge User Guide
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
            മൊബൈൽ Landscape-ലും കമ്പ്യൂട്ടറിലും APK എഡിറ്റ് ചെയ്യുന്നതിനും, Full Extract, Manifest / Hex patching, 3D Truck &amp; Base Building, WebView Dashboard, Google Play Games കോൺഫിഗ്, ഗ്രാഫിക്സ് ആഡ് ചെയ്ത് റീബിൽഡ് ചെയ്യുന്നതിനുമുള്ള പൂർണ്ണ മാർഗ്ഗനിർദ്ദേശം.
          </p>

          <div className="mt-5 flex flex-wrap gap-2">
            {(
              [
                { tab: 'files', label: 'Files & Manifest' },
                { tab: 'studio3d', label: '3D Studio' },
                { tab: 'assets', label: 'Templates' },
                { tab: 'build', label: 'Build & Sign' },
              ] as const
            ).map((btn) => (
              <button
                key={btn.tab}
                type="button"
                onClick={() => onNavigate(btn.tab)}
                className="inline-flex items-center gap-1.5 rounded-md border border-neutral-200 bg-neutral-50 px-3 py-1.5 text-xs font-medium text-neutral-800 hover:border-blue-500 hover:text-blue-600 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200 whitespace-nowrap"
              >
                {btn.label}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ))}
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-5">
          {GUIDE_SECTIONS.map((sec) => (
            <section
              key={sec.id}
              className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-neutral-900/40"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-neutral-100 pb-3.5 dark:border-neutral-800">
                <div className="flex items-start gap-2.5">
                  <div className="mt-0.5 shrink-0">{sec.icon}</div>
                  <div>
                    <h2 className="text-base font-semibold text-neutral-950 dark:text-white">
                      {sec.titleEn}
                    </h2>
                    <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                      {sec.titleMl}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigate(sec.targetTab)}
                  className="inline-flex items-center gap-1 rounded-md border border-neutral-200 px-3 py-1.5 text-xs font-medium text-neutral-800 hover:border-blue-500 hover:text-blue-600 dark:border-neutral-700 dark:text-neutral-200 whitespace-nowrap"
                >
                  {sec.actionLabel}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                {sec.points.map((pt) => (
                  <div key={pt.heading}>
                    <h3 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                      {pt.heading}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
                      {pt.detail}
                    </p>
                  </div>
                ))}
              </div>

              {sec.note && (
                <div className="mt-4 rounded-lg border border-neutral-200 bg-neutral-50 px-3.5 py-2.5 text-xs leading-relaxed text-neutral-600 dark:border-neutral-800 dark:bg-neutral-950 dark:text-neutral-400">
                  {sec.note}
                </div>
              )}
            </section>
          ))}
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-neutral-50 px-5 py-4 text-xs text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900/50 dark:text-neutral-400">
          <div className="flex items-center gap-2">
            <Hammer className="h-4 w-4 text-neutral-500" />
            <span>
              GitHub Actions workflow (.github/workflows/build.yml) produces ApkForge.apk inside Artifacts → ApkForge-Android-APK.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
