# PRISM CLIENT — Bedrock Android Camera Integration Feasibility Report

**Date:** 2026-12-28
**Target platform:** Android `arm64-v8a` (`com.mojang.minecraftpe`)
**Current native status:** Foundation compiled & unit-tested; **no verified camera FOV backend attached (`NO_FOV_HOOK`)**.

---

## 1. Executive Summary

PRISM now contains a clean C++20 native foundation (`libprism_loader.so`), strict `prism_zoom_ipc` validation, exact projective FOV math (`2×–50×`), JNI integration, and honest Android overlay status reporting.

**Key blocker:** There is currently **no official, documented, client-side Android native API** from Mojang/Microsoft that lets a third-party app narrow Minecraft Bedrock's camera FOV on arbitrary public servers without a server-installed Behavior Pack. Accordingly, PRISM deliberately fails closed (`NO_FOV_HOOK`) and **does not claim PRISM Zoom is functional in-game**.

---

## 2. Evaluation of Integration Routes

| Route | Works on Public Servers (no server BP)? | Official / Documented? | Compatible with PRISM Constraints? | Verdict |
| :--- | :--- | :--- | :--- | :--- |
| **`@minecraft/server` `player.camera.setFov()`** | No (requires Behavior Pack on host/server) | Yes (Microsoft Learn) | Yes (already supported in PRISM's `.mcaddon` builder) | Valid for owned worlds/Realms/servers only |
| **`/camera <player> fov_set`** | No (requires cheats/operator + world access) | Yes (Microsoft Learn) | Yes | Valid for owned worlds/servers only |
| **`options.txt` `field_of_view` edit** | Only at launch (not real-time smooth zoom) | File-based, user-editable | Yes for static base FOV in isolated storage | Not viable for live Hold/Toggle zoom |
| **Android `SYSTEM_ALERT_WINDOW` magnification** | N/A | Yes | **Rejected** — violates anti-simulation requirement | Explicitly NOT used |
| **Official Android Native Camera SDK** | Does not exist | No such SDK published by Mojang/Microsoft | N/A | Unavailable |
| **In-process native hooking (`libminecraftpe.so` offsets)** | Technically used by some third-party loaders | **No** — relies on undocumented private symbols that break per release | Unverified symbols, potential anti-cheat / ToS / stability risk | **Blocked** — excluded until a documented/audited route exists |
| **Third-party loaders (e.g., MB Loader, MCPELauncher)** | Varies | Proprietary/closed or GPL-licensed | Cannot copy proprietary internals or GPL code without licensing review | **Excluded** |

---

## 3. Android Process Isolation & Separate-Instance Findings

- Standard Android UID sandboxing prevents PRISM (`com.prismclient.bedrock`) from reading or modifying the runtime memory or private app data of official `com.mojang.minecraftpe`.
- PRISM **never** silently launches official Minecraft as a substitute for an isolated instance, **never** modifies official Minecraft files or worlds, and **never** claims that PRISM's own app-external directory is Minecraft's active storage directory without runtime verification.
- `PrismRuntimeDetector` enforces these rules at the C++ layer and keeps `allowNativeInitialization = false` whenever:
  - `officialFallbackAttempted` is true,
  - `separateInstanceVerified` is false,
  - ABI is not `arm64-v8a`,
  - no verified camera backend is present, or
  - the Bedrock version + backend pair is not explicitly audited and allowlisted.

---

## 4. Legal & Licensing Compliance

- No Minecraft APKs, proprietary `.so` libraries, or Mojang assets are redistributed or bundled.
- No GPL-licensed code has been copied into PRISM.
- No undocumented anti-cheat evasion, root/exploit techniques, or unauthorized process injection are implemented.
- Version-specific camera integration is strictly isolated behind `PrismCameraAdapter`.

---

## 5. Architecture Ready for Future Backend Integration

If a legitimate, properly licensed, version-isolated camera backend becomes available in the future, integration requires **zero changes** to the UI, IPC protocol, or zoom math:

1. Implement a subclass of `prism::PrismCameraAdapter` in a separate versioned module outside `src/` core.
2. Return `true` from `isHookAvailable()` **only** when attached to the verified target camera instance.
3. Return `CameraStatus::Ok` from `applyFov()` / `restoreBaseFov()` **only** after the renderer confirms the FOV update.
4. Set `supportsSensitivityScaling()` honestly; `PrismZoomController` only applies proportional sensitivity when supported and confirmed.
5. Add the explicitly audited `(versionName, backendIdentifier)` pair to `PrismRuntimeDetector::isVerifiedBedrockBuild()`.
6. Verify in a real `arm64-v8a` Bedrock session that activating PRISM Zoom narrows the camera projection FOV around the exact center crosshair without a server Behavior Pack.

---

## 6. Definition of Completion

PRISM Zoom is **not complete or functional in-game** until an actual Android Bedrock session demonstrates live camera FOV narrowing confirmed by a verified `PrismCameraAdapter` backend.
