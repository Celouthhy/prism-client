package com.prismclient.bedrock;

import android.util.Log;

import org.json.JSONObject;

/**
 * Safe JNI wrapper for PRISM's native ARM64 C++20 library (libprism_loader.so).
 *
 * Always fails closed: if libprism_loader.so cannot be loaded or no verified
 * camera FOV backend is attached, reports NO_FOV_HOOK rather than faking success.
 */
public final class PrismNativeLoader {
    private static final String TAG = "PrismNativeLoader";
    private static final String LIB_NAME = "prism_loader";
    public static final String PROTOCOL = "prism-zoom-ipc-v1";

    private static volatile boolean loadAttempted = false;
    private static volatile boolean libraryLoaded = false;
    private static volatile String lastLoadError = null;

    private PrismNativeLoader() {}

    public static synchronized boolean ensureLoaded() {
        if (!loadAttempted) {
            loadAttempted = true;
            try {
                System.loadLibrary(LIB_NAME);
                libraryLoaded = true;
                lastLoadError = null;
                Log.i(TAG, "Loaded native library " + LIB_NAME + " ABI=" + safeGetAbi());
            } catch (UnsatisfiedLinkError | SecurityException ex) {
                libraryLoaded = false;
                lastLoadError = ex.getMessage() != null ? ex.getMessage() : ex.getClass().getSimpleName();
                Log.w(TAG, "Could not load " + LIB_NAME + ": " + lastLoadError);
            }
        }
        return libraryLoaded;
    }

    public static boolean isLibraryLoaded() {
        return ensureLoaded();
    }

    public static String getLastLoadError() {
        return lastLoadError;
    }

    public static String safeGetAbi() {
        if (!ensureLoaded()) {
            return "not-loaded";
        }
        try {
            return nativeGetAbi();
        } catch (Throwable t) {
            return "error";
        }
    }

    public static String safeSetRuntimeContext(
        String targetPackage,
        String abi,
        String bedrockVersion,
        long versionCode,
        boolean separateInstanceVerified,
        boolean officialFallbackAttempted
    ) {
        if (!ensureLoaded()) {
            return buildFallbackResponse("ZOOM_GET_STATUS", "NATIVE_LIB_NOT_LOADED",
                "libprism_loader.so is not loaded in this build.");
        }
        try {
            return nativeSetRuntimeContext(
                targetPackage != null ? targetPackage : "",
                abi != null ? abi : "",
                bedrockVersion != null ? bedrockVersion : "",
                versionCode,
                separateInstanceVerified,
                officialFallbackAttempted
            );
        } catch (Throwable t) {
            return buildFallbackResponse("ZOOM_GET_STATUS", "JNI_ERROR",
                t.getMessage() != null ? t.getMessage() : "JNI call failed.");
        }
    }

    public static String safeExecuteCommand(String commandJson) {
        if (!ensureLoaded()) {
            return buildFallbackResponse("UNKNOWN", "NATIVE_LIB_NOT_LOADED",
                "libprism_loader.so is not loaded; failing closed (NO_FOV_HOOK).");
        }
        try {
            return nativeExecuteCommand(commandJson != null ? commandJson : "");
        } catch (Throwable t) {
            return buildFallbackResponse("UNKNOWN", "JNI_ERROR",
                t.getMessage() != null ? t.getMessage() : "JNI execution error.");
        }
    }

    public static String safeGetStatusJson() {
        if (!ensureLoaded()) {
            return buildFallbackResponse("ZOOM_GET_STATUS", "NATIVE_LIB_NOT_LOADED",
                "libprism_loader.so is not loaded in this build.");
        }
        try {
            return nativeGetStatusJson();
        } catch (Throwable t) {
            return buildFallbackResponse("ZOOM_GET_STATUS", "JNI_ERROR",
                t.getMessage() != null ? t.getMessage() : "JNI status error.");
        }
    }

    public static String sendCommand(String command, Double zoomLevel, String mode) {
        try {
            JSONObject obj = new JSONObject();
            obj.put("protocol", PROTOCOL);
            obj.put("command", command);
            if (zoomLevel != null) {
                obj.put("zoomLevel", zoomLevel);
            }
            if (mode != null) {
                obj.put("mode", mode);
            }
            return safeExecuteCommand(obj.toString());
        } catch (Exception ex) {
            return buildFallbackResponse(command, "COMMAND_BUILD_ERROR", ex.getMessage());
        }
    }

    private static String buildFallbackResponse(String command, String errorCode, String message) {
        try {
            JSONObject res = new JSONObject();
            res.put("protocol", PROTOCOL);
            res.put("ok", false);
            res.put("command", command != null ? command : "UNKNOWN");
            res.put("cameraStatus", "NO_FOV_HOOK");
            res.put("runtimeCompatibility", "NO_VERIFIED_BACKEND");
            res.put("instanceVerified", false);
            res.put("backendId", "none");
            res.put("zoomRequested", false);
            res.put("zoomActive", false);
            res.put("errorCode", errorCode != null ? errorCode : "NO_FOV_HOOK");
            res.put("message", message != null ? message : "No verified camera backend attached.");
            return res.toString();
        } catch (Exception ignored) {
            return "{\"protocol\":\"prism-zoom-ipc-v1\",\"ok\":false,\"cameraStatus\":\"NO_FOV_HOOK\"}";
        }
    }

    // Native JNI entry points implemented in android-native/src/PrismNativeBridge.cpp
    private static native String nativeGetAbi();
    private static native String nativeExecuteCommand(String commandJson);
    private static native String nativeGetStatusJson();
    private static native String nativeStepTransition(double deltaMs);
    private static native String nativeSetRuntimeContext(
        String targetPackage,
        String abi,
        String bedrockVersion,
        long versionCode,
        boolean separateInstanceVerified,
        boolean officialFallbackAttempted
    );
}
