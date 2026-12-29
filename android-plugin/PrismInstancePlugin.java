package com.prismclient.bedrock;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.CrossProfileApps;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.ShortcutInfo;
import android.content.pm.ShortcutManager;
import android.graphics.drawable.Icon;
import android.net.Uri;
import android.os.Build;
import android.os.UserHandle;
import android.os.UserManager;
import android.provider.Settings;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.util.List;

/**
 * Modular MB Loader-style Android environment & instance bridge for PRISM CLIENT.
 * Inspects the legitimate user-installed Minecraft Bedrock ARM64 base safely,
 * manages PRISM's own workspace storage folder (not used by Minecraft), pins direct
 * launch shortcuts, and checks honestly for any bundled native C++ loader library.
 *
 * Never modifies, replaces, or writes inside com.mojang.minecraftpe.
 */
@CapacitorPlugin(name = "PrismInstance")
public class PrismInstancePlugin extends Plugin {
    private static final String MINECRAFT_PACKAGE = "com.mojang.minecraftpe";
    private static final String NATIVE_LOADER_LIB = "libprism_loader.so";

    private String detectOemCloneHint() {
        String m = (Build.MANUFACTURER == null ? "" : Build.MANUFACTURER).toLowerCase();
        if (m.contains("samsung")) return "Samsung Dual Messenger / Secure Folder";
        if (m.contains("xiaomi") || m.contains("redmi") || m.contains("poco")) return "Xiaomi Dual Apps";
        if (m.contains("oneplus") || m.contains("oppo") || m.contains("realme")) return "Parallel Apps / App Cloner";
        if (m.contains("huawei") || m.contains("honor")) return "App Twin";
        return null;
    }

    private boolean deviceSupportsArm64() {
        if (Build.SUPPORTED_ABIS == null) return false;
        for (String abi : Build.SUPPORTED_ABIS) {
            if ("arm64-v8a".equalsIgnoreCase(abi)) return true;
        }
        return false;
    }

    @PluginMethod
    public void probeEnvironment(PluginCall call) {
        Context ctx = getContext();
        PackageManager pm = ctx.getPackageManager();
        JSObject ret = new JSObject();

        boolean installed = false;
        String versionName = null;
        long versionCode = 0;
        boolean isSplitApk = false;
        int splitCount = 0;
        boolean baseHasArm64Split = false;
        String sourceDir = null;

        try {
            PackageInfo info = pm.getPackageInfo(MINECRAFT_PACKAGE, 0);
            ApplicationInfo appInfo = pm.getApplicationInfo(MINECRAFT_PACKAGE, 0);
            installed = true;
            versionName = info.versionName;
            versionCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? info.getLongVersionCode()
                : info.versionCode;
            sourceDir = appInfo.sourceDir;

            if (appInfo.splitSourceDirs != null && appInfo.splitSourceDirs.length > 0) {
                isSplitApk = true;
                splitCount = appInfo.splitSourceDirs.length;
                for (String split : appInfo.splitSourceDirs) {
                    if (split != null && split.toLowerCase().contains("arm64")) {
                        baseHasArm64Split = true;
                        break;
                    }
                }
            }
            if (!baseHasArm64Split && appInfo.nativeLibraryDir != null) {
                baseHasArm64Split = appInfo.nativeLibraryDir.toLowerCase().contains("arm64");
            }
        } catch (PackageManager.NameNotFoundException ignored) {
            installed = false;
        }

        int profileCount = 1;
        try {
            UserManager um = (UserManager) ctx.getSystemService(Context.USER_SERVICE);
            if (um != null) {
                List<UserHandle> profiles = um.getUserProfiles();
                if (profiles != null && !profiles.isEmpty()) {
                    profileCount = profiles.size();
                }
            }
        } catch (Exception ignored) {
            profileCount = 1;
        }

        boolean hasCrossProfileTarget = false;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            try {
                CrossProfileApps cpa = ctx.getSystemService(CrossProfileApps.class);
                if (cpa != null) {
                    List<UserHandle> targets = cpa.getTargetUserProfiles();
                    hasCrossProfileTarget = targets != null && !targets.isEmpty();
                }
            } catch (Exception ignored) {
                hasCrossProfileTarget = false;
            }
        }

        // Check honestly whether a compiled native ARM64 host loader library is bundled & loadable
        String ownNativeDir = ctx.getApplicationInfo().nativeLibraryDir;
        boolean nativeLoaderFileExists = false;
        if (ownNativeDir != null) {
            File loaderFile = new File(ownNativeDir, NATIVE_LOADER_LIB);
            nativeLoaderFileExists = loaderFile.exists();
        }
        boolean nativeLoaderLoaded = PrismNativeLoader.isLibraryLoaded();
        boolean nativeLoaderPresent = nativeLoaderFileExists || nativeLoaderLoaded;
        String nativeLoaderAbi = nativeLoaderLoaded ? PrismNativeLoader.safeGetAbi() : null;
        String nativeCameraStatus = "NO_FOV_HOOK";
        String nativeRuntimeCompat = "NO_VERIFIED_BACKEND";
        if (nativeLoaderLoaded) {
            try {
                String primaryAbi = (Build.SUPPORTED_ABIS != null && Build.SUPPORTED_ABIS.length > 0)
                    ? Build.SUPPORTED_ABIS[0]
                    : "";
                String statusRaw = PrismNativeLoader.safeSetRuntimeContext(
                    MINECRAFT_PACKAGE,
                    primaryAbi,
                    versionName != null ? versionName : "",
                    versionCode,
                    false, // Never claim single-profile storage is verified Minecraft isolation
                    false
                );
                org.json.JSONObject statusObj = new org.json.JSONObject(statusRaw);
                nativeCameraStatus = statusObj.optString("cameraStatus", "NO_FOV_HOOK");
                nativeRuntimeCompat = statusObj.optString("runtimeCompatibility", "NO_VERIFIED_BACKEND");
            } catch (Exception ignored) {
                nativeCameraStatus = "NO_FOV_HOOK";
                nativeRuntimeCompat = "UNKNOWN";
            }
        }

        // PRISM's own workspace folder inside app-external storage (NOT read/written by Minecraft)
        File prismBase = new File(ctx.getExternalFilesDir(null), "prism_instances");
        if (!prismBase.exists()) {
            prismBase.mkdirs();
        }

        String isolationKind = "official_only";
        if (hasCrossProfileTarget) {
            isolationKind = "work_profile_launchable";
        } else if (profileCount > 1) {
            isolationKind = "secondary_profile_detected";
        } else if (nativeLoaderPresent && "VERIFIED".equals(nativeRuntimeCompat)) {
            isolationKind = "native_loader_ready";
        }

        JSArray abis = new JSArray();
        if (Build.SUPPORTED_ABIS != null) {
            for (String abi : Build.SUPPORTED_ABIS) {
                abis.put(abi);
            }
        }

        ret.put("platform", "android-native");
        ret.put("androidSdk", Build.VERSION.SDK_INT);
        ret.put("manufacturer", Build.MANUFACTURER != null ? Build.MANUFACTURER : "Android");
        ret.put("deviceArm64", deviceSupportsArm64());
        ret.put("supportedAbis", abis);
        ret.put("officialMinecraftInstalled", installed);
        ret.put("officialMinecraftVersion", versionName);
        ret.put("officialMinecraftVersionCode", versionCode);
        ret.put("baseHasArm64Split", baseHasArm64Split);
        ret.put("isSplitApk", isSplitApk);
        ret.put("splitCount", splitCount);
        ret.put("baseSourceDetected", sourceDir != null);
        ret.put("nativeLoaderPresent", nativeLoaderPresent);
        ret.put("nativeLoaderLoaded", nativeLoaderLoaded);
        ret.put("nativeLoaderAbi", nativeLoaderAbi);
        ret.put("nativeCameraStatus", nativeCameraStatus);
        ret.put("nativeRuntimeCompatibility", nativeRuntimeCompat);
        ret.put("prismDataRoot", prismBase.getAbsolutePath());
        ret.put("userProfileCount", profileCount);
        ret.put("hasCrossProfileTarget", hasCrossProfileTarget);
        ret.put("oemCloneHint", detectOemCloneHint());
        ret.put("isolationKind", isolationKind);
        call.resolve(ret);
    }

    @PluginMethod
    public void initializeInstanceDirectory(PluginCall call) {
        String profileId = call.getString("profileId", "default");
        String safeId = profileId.replaceAll("[^a-zA-Z0-9_-]", "_");
        Context ctx = getContext();
        File root = new File(ctx.getExternalFilesDir(null), "prism_instances/" + safeId + "/games/com.mojang");
        String[] subdirs = new String[] {
            "minecraftpe",
            "minecraftWorlds",
            "resource_packs",
            "behavior_packs",
            "shader_packs",
            "screenshots",
            "backups"
        };
        boolean ok = root.mkdirs() || root.exists();
        for (String sub : subdirs) {
            File dir = new File(root, sub);
            if (!dir.exists()) {
                ok = dir.mkdirs() && ok;
            }
        }
        JSObject ret = new JSObject();
        ret.put("initialized", ok);
        ret.put("instancePath", root.getAbsolutePath());
        call.resolve(ret);
    }

    @PluginMethod
    public void createProfileShortcut(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            call.reject("Pinned home-screen shortcuts require Android 8.0 (API 26) or newer.");
            return;
        }
        String profileId = call.getString("profileId", "default");
        String profileName = call.getString("profileName", "PRISM Profile");
        Context ctx = getContext();
        ShortcutManager sm = ctx.getSystemService(ShortcutManager.class);
        if (sm == null || !sm.isRequestPinShortcutSupported()) {
            call.reject("This Android launcher does not support pinned shortcuts.");
            return;
        }
        Intent launchIntent = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName());
        if (launchIntent == null) {
            call.reject("Could not resolve PRISM launch activity for shortcut.");
            return;
        }
        launchIntent.setAction(Intent.ACTION_VIEW);
        launchIntent.putExtra("prism_profile_id", profileId);

        ShortcutInfo shortcut = new ShortcutInfo.Builder(ctx, "prism_" + profileId)
            .setShortLabel(("PRISM: " + profileName).substring(0, Math.min(25, ("PRISM: " + profileName).length())))
            .setLongLabel("Launch PRISM profile " + profileName)
            .setIcon(Icon.createWithResource(ctx, ctx.getApplicationInfo().icon))
            .setIntent(launchIntent)
            .build();

        Intent callback = sm.createShortcutResultIntent(shortcut);
        PendingIntent successCallback = PendingIntent.getBroadcast(
            ctx,
            0,
            callback,
            PendingIntent.FLAG_IMMUTABLE
        );
        boolean requested = sm.requestPinShortcut(shortcut, successCallback.getIntentSender());
        JSObject ret = new JSObject();
        ret.put("requested", requested);
        call.resolve(ret);
    }

    @PluginMethod
    public void launchOfficialMinecraft(PluginCall call) {
        Context ctx = getContext();
        Intent launch = ctx.getPackageManager().getLaunchIntentForPackage(MINECRAFT_PACKAGE);
        if (launch == null) {
            call.reject("Official Minecraft Bedrock (com.mojang.minecraftpe) is not installed on this profile.");
            return;
        }
        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        ctx.startActivity(launch);
        JSObject ret = new JSObject();
        ret.put("launched", true);
        ret.put("mode", "official");
        call.resolve(ret);
    }

    @PluginMethod
    public void launchInWorkProfile(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) {
            call.reject("Cross-profile launching requires Android 9 (API 28) or newer.");
            return;
        }
        Context ctx = getContext();
        CrossProfileApps cpa = ctx.getSystemService(CrossProfileApps.class);
        if (cpa == null || cpa.getTargetUserProfiles().isEmpty()) {
            call.reject("No accessible Work Profile or Private Space was found on this device.");
            return;
        }
        try {
            UserHandle target = cpa.getTargetUserProfiles().get(0);
            Intent main = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName());
            if (main != null && main.getComponent() != null) {
                cpa.startMainActivity(main.getComponent(), target);
                JSObject ret = new JSObject();
                ret.put("launched", true);
                ret.put("mode", "work_profile");
                call.resolve(ret);
                return;
            }
            call.reject("Could not resolve launchable activity for isolated profile.");
        } catch (Exception ex) {
            call.reject("Android denied cross-profile launch: " + ex.getMessage());
        }
    }

    @PluginMethod
    public void openIsolationSettings(PluginCall call) {
        Context ctx = getContext();
        Intent intent = new Intent(Settings.ACTION_SETTINGS);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        ctx.startActivity(intent);
        call.resolve();
    }

    @PluginMethod
    public void getOverlayStatus(PluginCall call) {
        Context ctx = getContext();
        boolean permitted = Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(ctx);
        JSObject ret = new JSObject();
        ret.put("permitted", permitted);
        ret.put("active", PrismOverlayService.isRunning);
        call.resolve(ret);
    }

    @PluginMethod
    public void requestOverlayPermission(PluginCall call) {
        Context ctx = getContext();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(ctx)) {
            Intent intent = new Intent(
                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:" + ctx.getPackageName())
            );
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
            JSObject ret = new JSObject();
            ret.put("openedSettings", true);
            ret.put("permitted", false);
            call.resolve(ret);
            return;
        }
        JSObject ret = new JSObject();
        ret.put("openedSettings", false);
        ret.put("permitted", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void startOverlay(PluginCall call) {
        Context ctx = getContext();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(ctx)) {
            call.reject("Grant Display over other apps permission first.");
            return;
        }
        Intent intent = new Intent(ctx, PrismOverlayService.class);
        intent.putExtra("showCrosshair", call.getBoolean("showCrosshair", true));
        intent.putExtra("showFps", call.getBoolean("showFps", true));
        intent.putExtra("showZoomButton", call.getBoolean("showZoomButton", true));
        intent.putExtra("zoomLevel", call.getFloat("zoomLevel", 4.0f));
        intent.putExtra("zoomTransitionMs", call.getInt("zoomTransitionMs", 180));
        intent.putExtra("zoomSensitivityScale", call.getFloat("zoomSensitivityScale", 0.8f));
        intent.putExtra("zoomMode", call.getString("zoomMode", "hold"));
        intent.putExtra("crosshairStyle", call.getString("crosshairStyle", "prism"));
        intent.putExtra("crosshairColor", call.getString("crosshairColor", "#00d4ff"));
        intent.putExtra("crosshairSize", call.getInt("crosshairSize", 16));
        intent.putExtra("crosshairGap", call.getInt("crosshairGap", 3));
        intent.putExtra("crosshairThickness", call.getInt("crosshairThickness", 2));
        intent.putExtra("crosshairOpacity", call.getInt("crosshairOpacity", 92));
        intent.putExtra("centerDot", call.getBoolean("centerDot", true));

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            ctx.startForegroundService(intent);
        } else {
            ctx.startService(intent);
        }
        JSObject ret = new JSObject();
        ret.put("active", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void stopOverlay(PluginCall call) {
        Context ctx = getContext();
        ctx.stopService(new Intent(ctx, PrismOverlayService.class));
        JSObject ret = new JSObject();
        ret.put("active", false);
        call.resolve(ret);
    }

    @PluginMethod
    public void getNativeZoomStatus(PluginCall call) {
        try {
            String raw = PrismNativeLoader.safeGetStatusJson();
            org.json.JSONObject obj = new org.json.JSONObject(raw);
            JSObject ret = JSObject.fromJSONObject(obj);
            ret.put("libraryLoaded", PrismNativeLoader.isLibraryLoaded());
            ret.put("abi", PrismNativeLoader.safeGetAbi());
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject("Could not read native zoom status: " + ex.getMessage());
        }
    }

    @PluginMethod
    public void sendZoomCommand(PluginCall call) {
        String command = call.getString("command", "ZOOM_GET_STATUS");
        Double zoomLevel = call.hasOption("zoomLevel") ? call.getDouble("zoomLevel") : null;
        String mode = call.getString("mode", null);
        try {
            String raw = PrismNativeLoader.sendCommand(command, zoomLevel, mode);
            org.json.JSONObject obj = new org.json.JSONObject(raw);
            call.resolve(JSObject.fromJSONObject(obj));
        } catch (Exception ex) {
            call.reject("Native zoom command failed: " + ex.getMessage());
        }
    }
}
