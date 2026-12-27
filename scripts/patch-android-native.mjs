import fs from 'node:fs';
import path from 'node:path';

const manifestPath = path.join('android', 'app', 'src', 'main', 'AndroidManifest.xml');
if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, 'utf8');

  if (!manifest.includes('android:largeHeap=')) {
    manifest = manifest.replace(
      '<application',
      '<application\n        android:largeHeap="true"',
    );
  }
  if (!manifest.includes('android:requestLegacyExternalStorage=')) {
    manifest = manifest.replace(
      '<application',
      '<application\n        android:requestLegacyExternalStorage="true"',
    );
  }
  if (!manifest.includes('WRITE_EXTERNAL_STORAGE')) {
    manifest = manifest.replace(
      '</manifest>',
      '    <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="28" />\n' +
        '    <uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />\n' +
        '</manifest>',
    );
  }

  fs.writeFileSync(manifestPath, manifest, 'utf8');
  console.log('Patched AndroidManifest.xml with largeHeap and storage permissions.');
}

// Configure display cutout handling in styles.xml for Xiaomi / punch-hole devices
const stylesPath = path.join('android', 'app', 'src', 'main', 'res', 'values', 'styles.xml');
if (fs.existsSync(stylesPath)) {
  let styles = fs.readFileSync(stylesPath, 'utf8');
  if (!styles.includes('windowLayoutInDisplayCutoutMode')) {
    styles = styles.replace(
      '</style>',
      '        <item name="android:windowLayoutInDisplayCutoutMode">shortEdges</item>\n    </style>',
    );
    fs.writeFileSync(stylesPath, styles, 'utf8');
    console.log('Patched styles.xml with display cutout mode.');
  }
}

// Write native MainActivity.java with:
// 1. WindowInsets padding (fixes Xiaomi notch / status bar / gesture bar overlap on Android 15 edge-to-edge)
// 2. ApkForgeNative JS bridge writing directly to Internal Storage / Download/<subFolder>/<fileName> via MediaStore.Downloads
// 3. Interactive SAF ACTION_CREATE_DOCUMENT folder/file saver
const javaDir = path.join('android', 'app', 'src', 'main', 'java', 'com', 'apkforge', 'studio');
fs.mkdirSync(javaDir, { recursive: true });

const mainActivityJava = `package com.apkforge.studio;

import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.widget.Toast;

import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

import com.getcapacitor.BridgeActivity;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

public class MainActivity extends BridgeActivity {
    private static class SaveSession {
        OutputStream out;
        Uri mediaUri;
        File legacyFile;
        String displayName;
        String subFolder;
    }

    private final Map<String, SaveSession> sessions = new HashMap<>();
    private ActivityResultLauncher<Intent> createDocLauncher;
    private String pendingDocSaveId;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        createDocLauncher = registerForActivityResult(
            new ActivityResultContracts.StartActivityForResult(),
            result -> {
                if (pendingDocSaveId == null) return;
                String id = pendingDocSaveId;
                pendingDocSaveId = null;
                if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
                    Uri uri = result.getData().getData();
                    if (uri != null) {
                        try {
                            OutputStream out = getContentResolver().openOutputStream(uri);
                            SaveSession s = new SaveSession();
                            s.out = out;
                            s.mediaUri = uri;
                            s.displayName = uri.getLastPathSegment();
                            s.subFolder = "Selected Folder";
                            sessions.put(id, s);
                            notifyPickerReady(id, true, uri.toString());
                            return;
                        } catch (Exception e) {
                            notifyPickerReady(id, false, e.getMessage());
                            return;
                        }
                    }
                }
                notifyPickerReady(id, false, "Cancelled");
            }
        );

        super.onCreate(savedInstanceState);

        // Fix Xiaomi / Android 15 edge-to-edge notch, clock, battery, and navigation bar overlap
        View content = findViewById(android.R.id.content);
        if (content != null) {
            ViewCompat.setOnApplyWindowInsetsListener(content, (v, insets) -> {
                Insets bars = insets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                );
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsetsCompat.CONSUMED;
            });
            ViewCompat.requestApplyInsets(content);
        }

        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().addJavascriptInterface(new ApkForgeNativeBridge(), "ApkForgeNative");
        }
    }

    private void notifyPickerReady(String id, boolean ok, String info) {
        String safe = (info == null ? "" : info).replace("'", "");
        runOnUiThread(() -> {
            if (getBridge() != null && getBridge().getWebView() != null) {
                getBridge().getWebView().evaluateJavascript(
                    "window.__apkForgePickerCallback && window.__apkForgePickerCallback('" + id + "'," + ok + ",'" + safe + "');",
                    null
                );
            }
        });
    }

    private void showToast(String msg) {
        runOnUiThread(() -> Toast.makeText(this, msg, Toast.LENGTH_LONG).show());
    }

    private String sanitizeSegment(String seg, String fallback) {
        if (seg == null) return fallback;
        String clean = seg.trim().replaceAll("[^a-zA-Z0-9._-]", "_");
        if (clean.isEmpty() || ".".equals(clean) || "..".equals(clean)) return fallback;
        return clean;
    }

    private String sanitizeRelativeDir(String rawDir) {
        if (rawDir == null || rawDir.trim().isEmpty()) return "";
        String normalized = rawDir.replace('\\\\', '/');
        String[] parts = normalized.split("/");
        StringBuilder sb = new StringBuilder();
        for (String p : parts) {
            if (p == null || p.trim().isEmpty() || ".".equals(p.trim()) || "..".equals(p.trim())) {
                continue;
            }
            String safe = p.trim().replaceAll("[^a-zA-Z0-9._ -]", "_");
            if (safe.isEmpty()) continue;
            if (sb.length() > 0) sb.append("/");
            sb.append(safe);
        }
        return sb.toString();
    }

    public class ApkForgeNativeBridge {
        @JavascriptInterface
        public boolean isNative() {
            return true;
        }

        @JavascriptInterface
        public void showNativeToast(String message) {
            if (message != null && !message.isEmpty()) {
                showToast(message);
            }
        }

        @JavascriptInterface
        public String beginDownloadSave(String fileName, String mimeType, String subFolder) {
            try {
                String cleanName = sanitizeSegment(fileName, "apkforge_export.bin");
                String cleanFolder = sanitizeRelativeDir(subFolder);
                if (cleanFolder.isEmpty()) cleanFolder = "ApkForge";
                String safeMime = (mimeType == null || mimeType.isEmpty()) ? "application/octet-stream" : mimeType;

                return openDownloadSession(cleanFolder, cleanName, safeMime);
            } catch (Exception e) {
                return "ERR:" + e.getMessage();
            }
        }

        /**
         * Preserves full nested folder structure inside Download/<rootFolder>/<relativeEntryPath>.
         * Example: rootFolder = "ApkForge/MyGame_extracted", relativeEntryPath = "assets/bin/Data/sharedassets0.assets"
         * Writes directly to: Internal Storage/Download/ApkForge/MyGame_extracted/assets/bin/Data/sharedassets0.assets
         */
        @JavascriptInterface
        public String beginDownloadSaveAtPath(String relativeEntryPath, String mimeType, String rootFolder) {
            try {
                if (relativeEntryPath == null || relativeEntryPath.trim().isEmpty()) {
                    return "ERR:Empty path";
                }
                String norm = relativeEntryPath.replace('\\\\', '/');
                while (norm.startsWith("/")) norm = norm.substring(1);
                int lastSlash = norm.lastIndexOf('/');
                String rawDir = lastSlash >= 0 ? norm.substring(0, lastSlash) : "";
                String rawFile = lastSlash >= 0 ? norm.substring(lastSlash + 1) : norm;

                String safeRoot = sanitizeRelativeDir(rootFolder);
                if (safeRoot.isEmpty()) safeRoot = "ApkForge";
                String safeDir = sanitizeRelativeDir(rawDir);
                String fullRelFolder = safeDir.isEmpty() ? safeRoot : safeRoot + "/" + safeDir;
                String cleanName = sanitizeSegment(rawFile, "file.bin");
                String safeMime = (mimeType == null || mimeType.isEmpty()) ? "application/octet-stream" : mimeType;

                return openDownloadSession(fullRelFolder, cleanName, safeMime);
            } catch (Exception e) {
                return "ERR:" + e.getMessage();
            }
        }

        private String openDownloadSession(String fullRelFolder, String cleanName, String safeMime) throws Exception {
            String id = UUID.randomUUID().toString();
            SaveSession s = new SaveSession();
            s.displayName = cleanName;
            s.subFolder = fullRelFolder;

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentValues values = new ContentValues();
                values.put(MediaStore.Downloads.DISPLAY_NAME, cleanName);
                values.put(MediaStore.Downloads.MIME_TYPE, safeMime);
                values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/" + fullRelFolder);
                values.put(MediaStore.Downloads.IS_PENDING, 1);

                Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (uri == null) return "ERR:Could not create file in Downloads/" + fullRelFolder;
                s.mediaUri = uri;
                s.out = getContentResolver().openOutputStream(uri);
            } else {
                File dlDir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), fullRelFolder);
                if (!dlDir.exists()) dlDir.mkdirs();
                File target = new File(dlDir, cleanName);
                s.legacyFile = target;
                s.out = new FileOutputStream(target);
            }

            sessions.put(id, s);
            return id;
        }

        @JavascriptInterface
        public void requestCustomFolderSave(String id, String fileName, String mimeType) {
            pendingDocSaveId = id;
            runOnUiThread(() -> {
                try {
                    Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType((mimeType == null || mimeType.isEmpty()) ? "*/*" : mimeType);
                    intent.putExtra(Intent.EXTRA_TITLE, (fileName == null || fileName.isEmpty()) ? "apkforge_export.bin" : fileName);
                    createDocLauncher.launch(intent);
                } catch (Exception e) {
                    notifyPickerReady(id, false, e.getMessage());
                }
            });
        }

        @JavascriptInterface
        public boolean writeChunk(String id, String base64Data) {
            SaveSession s = sessions.get(id);
            if (s == null || s.out == null) return false;
            try {
                byte[] chunk = Base64.decode(base64Data, Base64.DEFAULT);
                s.out.write(chunk);
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public String finishSave(String id) {
            return finishSaveInternal(id, true);
        }

        @JavascriptInterface
        public String finishSaveQuiet(String id) {
            return finishSaveInternal(id, false);
        }

        private String finishSaveInternal(String id, boolean withToast) {
            SaveSession s = sessions.remove(id);
            if (s == null) return "ERR:Session missing";
            try {
                if (s.out != null) {
                    s.out.flush();
                    s.out.close();
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && s.mediaUri != null && "content".equals(s.mediaUri.getScheme())) {
                    try {
                        ContentValues done = new ContentValues();
                        done.put(MediaStore.Downloads.IS_PENDING, 0);
                        getContentResolver().update(s.mediaUri, done, null, null);
                    } catch (Exception ignored) {
                        // SAF URIs do not use IS_PENDING
                    }
                }
                if (s.legacyFile != null) {
                    MediaScannerConnection.scanFile(
                        MainActivity.this,
                        new String[]{ s.legacyFile.getAbsolutePath() },
                        null,
                        null
                    );
                }
                String loc = "Selected Folder".equals(s.subFolder)
                    ? "Saved to chosen folder"
                    : "Downloads/" + s.subFolder + "/" + s.displayName;
                if (withToast) {
                    showToast("Saved: " + loc);
                }
                return "OK:" + loc;
            } catch (Exception e) {
                return "ERR:" + e.getMessage();
            }
        }

        @JavascriptInterface
        public void cancelSave(String id) {
            SaveSession s = sessions.remove(id);
            if (s == null) return;
            try {
                if (s.out != null) s.out.close();
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && s.mediaUri != null) {
                    getContentResolver().delete(s.mediaUri, null, null);
                } else if (s.legacyFile != null && s.legacyFile.exists()) {
                    s.legacyFile.delete();
                }
            } catch (Exception ignored) {}
        }
    }
}
`;

fs.writeFileSync(path.join(javaDir, 'MainActivity.java'), mainActivityJava, 'utf8');
console.log('Wrote MainActivity.java with native Downloads/MediaStore saver & Xiaomi notch WindowInsets fix.');
