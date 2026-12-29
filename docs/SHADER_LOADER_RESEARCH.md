# PRISM CLIENT — Android RenderDragon Shader Loader Feasibility & Design Research

**Document type:** Research & architecture design only (no runtime hooks, native injection, or game modifications implemented)  
**Target device:** OnePlus CPH2467 (OnePlus Nord CE 3 Lite 5G — Qualcomm Snapdragon 695 5G / SM6375, Kryo 660 octa-core `arm64-v8a`, Adreno 619 GPU, 8 GB LPDDR4X RAM, Android 13 / OxygenOS 13.1, upgradable) ([Wikipedia: OnePlus Nord CE 3 Lite 5G](https://en.wikipedia.org/wiki/OnePlus_Nord_CE_3_Lite_5G), [OnePlus IN Specs](https://www.oneplus.in/nord-ce-3-lite-5g/specs))  
**Target application:** Legitimate user-installed Minecraft: Bedrock Edition (`com.mojang.minecraftpe`, `arm64-v8a`)  
**Policy guardrails:** No Flarial or GPL/AGPL code copying; no license-check bypass; no bundling of Mojang assets; unconfirmed internals, version ceilings, or device-specific runtime details are explicitly marked `UNVERIFIED`.

---

## Target Device Baseline: OnePlus CPH2467 (`arm64-v8a`)

| Property | Value / Constraint | Source / Status |
| :--- | :--- | :--- |
| Model / Market Name | OnePlus `CPH2467` / Nord CE 3 Lite 5G | [Wikipedia](https://en.wikipedia.org/wiki/OnePlus_Nord_CE_3_Lite_5G) |
| CPU Architecture & SoC | `arm64-v8a`, Qualcomm Snapdragon 695 5G (SM6375, 2× Kryo 660 Gold + 6× Kryo 660 Silver) | [Wikipedia](https://en.wikipedia.org/wiki/OnePlus_Nord_CE_3_Lite_5G) |
| GPU | Qualcomm Adreno 619 | [OnePlus IN Specs](https://www.oneplus.in/nord-ce-3-lite-5g/specs) |
| RAM | 8 GB LPDDR4X | [OnePlus IN Specs](https://www.oneplus.in/nord-ce-3-lite-5g/specs) |
| OS & Sandbox | Ships Android 13 (OxygenOS 13.1); standard non-root UID app sandbox; OTA upgrades to Android 14+ enforce read-only permissions on dynamically loaded DEX/JAR/APK code (`targetSdk >= 34`) | [Wikipedia](https://en.wikipedia.org/wiki/OnePlus_Nord_CE_3_Lite_5G), [Android Developers: Safer dynamic code loading](https://developer.android.com/about/versions/14/behavior-changes-14#safer-dynamic-code-loading) |
| Exact on-device OS build, Adreno Vulkan/GLES driver revision, & installed Minecraft version | `UNVERIFIED` (requires `adb shell getprop` and inspecting installed `com.mojang.minecraftpe` on the physical CPH2467 unit) | `UNVERIFIED` |

---

## 1. How RenderDragon Loads Material Files on Android

1. **RenderDragon replaced legacy text shaders with precompiled binary material containers:**  
   Mojang's RenderDragon engine uses compiled `.material.bin` files rather than loose GLSL text files inside vanilla resource packs ([`ddf8196/MaterialBinLoader` README](https://github.com/ddf8196/MaterialBinLoader), [`ddf8196/MaterialBinTool` README](https://github.com/ddf8196/MaterialBinTool)).
2. **Container format built around `bgfx` and `shaderc`:**  
   RenderDragon materials wrap `bgfx` shader pipelines and precompiled bytecode generated via `bgfx`'s `shaderc` toolchain ([`bgfx` Tools documentation](https://bkaradzic.github.io/bgfx/tools.html), [`ddf8196/MaterialBinTool` README](https://github.com/ddf8196/MaterialBinTool)). On Android, custom shader toolchains compile `.sc` shader sources + `varying.def.sc` layouts targeting Embedded System Shader Language (`essl`) for OpenGL ES ([`ddf8196/MaterialBinTool` README](https://github.com/ddf8196/MaterialBinTool)).  
   *Note (`UNVERIFIED`):* Whether the exact Bedrock build installed on the user's CPH2467 executes a given pass strictly via ESSL/GLES or also packages Vulkan/SPIR-V shaders inside Android `.material.bin` files is `UNVERIFIED` until unpacked from the APK on the target phone.
3. **Storage inside the Android APK (`assets/renderer/materials/`):**  
   Stock `.material.bin` binaries are packaged inside the Android application assets under `assets/renderer/materials/*.material.bin` rather than loaded from user-writable folders ([`ddf8196/MaterialBinLoader` README](https://github.com/ddf8196/MaterialBinLoader), [`mcbegamerxx954/mtbinloader2` README](https://github.com/mcbegamerxx954/mtbinloader2)).
4. **Asset lookup via Android NDK `AAssetManager` and Bedrock `AppPlatform` / `ResourcePackManager`:**  
   At runtime, `libminecraftpe.so` opens packaged assets through Bedrock's platform file abstraction (`AppPlatform` / `AppPlatform_android`) backed by Android's `AAssetManager`, and resolves pack assets through internal resource-management pipelines (`ResourcePackManager`) ([Android NDK `AAssetManager`](https://developer.android.com/ndk/reference/group/asset), [`mcbegamerxx954/mtbinloader2` README](https://github.com/mcbegamerxx954/mtbinloader2), [`ddf8196/MaterialBinLoader` README](https://github.com/ddf8196/MaterialBinLoader)).  
   *Note (`UNVERIFIED`):* Exact mangled C++ symbol names, vtable slots, and byte signatures inside the user's specific Bedrock version are stripped/version-dependent and remain `UNVERIFIED` (and are intentionally not probed here).
5. **Why vanilla Android resource packs cannot override arbitrary `.material.bin` shaders:**  
   Unlike pre-RenderDragon Bedrock, vanilla RenderDragon on Android ignores or blocks arbitrary third-party `.material.bin` shader overrides dropped into external resource packs; third-party shader packs only work when a native loader intercepts asset reads or resource pack lookup inside the process ([`bambosan/MaterialBinLoader-Apk` README](https://github.com/bambosan/MaterialBinLoader-Apk), [`mcbegamerxx954/mtbinloader2` README](https://github.com/mcbegamerxx954/mtbinloader2)).
6. **Official Microsoft-supported PBR path (Vibrant Visuals) uses JSON/textures, not `.material.bin`:**  
   Mojang's official data-driven visual pipeline ("Vibrant Visuals" / Deferred lighting) uses `*.texture_set.json` PBR maps (MERS: Metallic, Emissive, Roughness, Subsurface Scattering) and `"capabilities": ["pbr"]` with `min_engine_version: [1, 21, 120]` in `manifest.json` — it does not expose custom `.material.bin` shader compilation ([Microsoft Learn: PBR Texture Sets](https://learn.microsoft.com/en-us/minecraft/creator/documents/textures/pbr), [Microsoft Learn: Vibrant Visuals](https://learn.microsoft.com/en-us/minecraft/creator/documents/vibrantvisuals/vibrantvisuals)).

---

## 2. Comparison of Open-Source Material Loaders (and Related Tools)

| Project & Repository | License | Supported Game Versions | How It Enters the Game Process | Works Without Root? | Notes for PRISM |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`ddf8196/MaterialBinLoader`**<br>https://github.com/ddf8196/MaterialBinLoader | **GPL-3.0** | Tracked 1.20.x–1.21.x; **exact latest version ceiling `UNVERIFIED`** | Native C/C++ hook (`AAssetManager` / `AppPlatform` file-read redirection) injected via `patchelf` (`DT_NEEDED` into `libminecraftpe.so`) or Frida | **Mixed:** APK repackaging (`patchelf` + re-sign) works non-root; runtime Frida/ptrace into official APK requires root or debuggable package | **Cannot copy code** (GPL-3.0). |
| **`bambosan/MaterialBinLoader-Apk`**<br>https://github.com/bambosan/MaterialBinLoader-Apk | **GPL-3.0** | Android `arm64-v8a` Bedrock 1.20.80+ / 1.21.x; **exact upper bound `UNVERIFIED`** | Separate wrapper/launcher APK that loads the user-installed official Bedrock APK classes + `libmaterialbinloader.so` inside its own Android UID via `DexClassLoader` / `System.load` | **Yes** (requires legitimate official Minecraft installed alongside) | **Cannot copy code** (GPL-3.0). Same ecosystem as MB Loader. |
| **`mcbegamerxx954/mtbinloader2`**<br>https://github.com/mcbegamerxx954/mtbinloader2 | **MIT** | Tracks Bedrock 1.21.x & newer 26.x releases (`arm64-v8a`, `armeabi-v7a`); **exact version on CPH2467 `UNVERIFIED`** | Compiled as a standalone Rust shared library (`libmtbinloader2.so`) loaded by an existing launcher/preloader (e.g. LeviLauncher or MB Loader); hooks asset/resource readers & attempts shader auto-fix across version bumps | **Yes**, when loaded inside a non-root host launcher | **Permissive license (MIT).** Runtime library only (needs a host launcher/preloader). |
| **`LiteLDev/LeviLauncher-Android`**<br>https://github.com/LiteLDev/LeviLauncher-Android | **Apache-2.0**<br>*(preloader submodule license `UNVERIFIED` until inspected)* | Multiple isolated Bedrock versions imported from official APKs; **exact max version `UNVERIFIED`** | Non-root Android launcher that imports a legitimate installed Bedrock APK into per-profile app storage and loads `libminecraftpe.so` + user `.so` mods (including `mtbinloader2`) in its own process | **Yes** (explicitly checks legitimate Minecraft installation) | **Permissive license (Apache-2.0)** host launcher architecture. |
| **`ddf8196/BetterRenderDragon`**<br>https://github.com/ddf8196/BetterRenderDragon | **AGPL-3.0** | Windows desktop Bedrock 1.20.30+; **not an Android APK loader** | Windows DLL injection / RenderDragon runtime hooks | N/A (Windows desktop tool) | **Forbidden to copy** (AGPL-3.0) and wrong OS target. |
| **`ddf8196/MaterialBinTool`** *(offline tool, not a runtime loader)*<br>https://github.com/ddf8196/MaterialBinTool | **MIT** | Targets Bedrock `.material.bin` versions via `shaderc` CLI flags; **exact latest flag `UNVERIFIED`** | Offline CLI unpacker/repacker (not loaded into the game process) | **Yes** (desktop/CLI build tool) | **Permissive (MIT)** tool for unpacking/packing `.material.bin` during shader authoring. |

*Summary of process entry on non-root Android (`arm64-v8a`):* Standard Android SELinux and app-UID isolation prevent PRISM's own process from attaching to or patching `com.mojang.minecraftpe` at runtime. Therefore, **non-root** `.material.bin` injection always relies on executing `libminecraftpe.so` + the loader `.so` inside a **host app's own UID** (or an APK re-signed with user keys, which conflicts with Play Store updates/signatures).

---

## 3. Recommended Route for PRISM

### Decision: **Build / ship a modular loader integration for an existing permissive launcher (`LiteLDev/LeviLauncher-Android`), NOT a custom full launcher and NOT a GPL fork**

| Criterion | Route A: Mod / Integration targeting existing permissive launcher (`LeviLauncher-Android` + MIT `mtbinloader2` or clean MIT `.so`) | Route B: Build our own standalone split-APK launcher in PRISM |
| :--- | :--- | :--- |
| **Licensing Compliance** | **Clean.** `LeviLauncher-Android` is `Apache-2.0` and `mtbinloader2` is `MIT`. Zero `GPL-3.0` (`MaterialBinLoader-Apk`, `MaterialBinLoader`) or `AGPL-3.0` (`BetterRenderDragon`) code touches PRISM. | Risk of re-implementing complex launcher glue from scratch; tempted maintainers often hit GPL-3.0 examples (`MaterialBinLoader-Apk`) which are forbidden here. |
| **Android 13/14+ Compatibility (CPH2467)** | `LeviLauncher-Android` already solves split-APK discovery, native ABI extraction, and isolated profile storage for non-root devices. *(Still check Android 14+ read-only DCL compliance on target SDK `>= 34`.)* | PRISM would have to build and test split-APK DEX loading, Play Asset Delivery handling, Xbox Live / MSA intent callbacks, Android 14+ read-only DEX rules, and SELinux edge cases on OxygenOS. |
| **Engineering Scope** | Keeps PRISM's core codebase clean (`com.prismclient.bedrock` stays a companion UI, pack/config builder, and verified C++20 ABI foundation) while shader loading is handled cleanly inside a user-selected isolated launcher environment. | High ongoing maintenance burden across every Minecraft Java/native update and OxygenOS OEM quirk. |
| **License Check Integrity** | `LeviLauncher-Android` verifies a legitimate Google Play Minecraft install. Does not strip Play licensing or redistribute Mojang `.so`/assets. | Must independently implement and maintain compliant base-APK validation without bypassing Play checks. |

**Why not option B right now:** Right now PRISM already has a clean companion + resource/behavior-pack builder + honest overlay + C++20 native foundation (`libprism_loader.so`). Trying to turn PRISM itself into an all-in-one APK virtualizer before proving single-material loading in an existing `Apache-2.0` host mixes two hard problems (Android APK virtualization + version-fragile RenderDragon native hooks).

**Recommended concrete architecture:**
1. Keep PRISM's current Android APK (`com.prismclient.bedrock`) **free of unverified hooks and GPL/AGPL code** (preserving `NO_FOV_HOOK` / honest workspace behavior).
2. For custom `.material.bin` shaders on the OnePlus CPH2467, target **LeviLauncher-Android (`Apache-2.0`)** as the non-root isolated host process and either:
   - Let the user load MIT-licensed `libmtbinloader2.so` as a native module inside a dedicated LeviLauncher profile, **or**
   - Build a minimal, clean-room MIT/Apache-2.0 `libprism_shader_poc.so` that plugs into LeviLauncher's native mod loader interface and writes diagnostics + overrides a single material safely.
3. PRISM can export valid `.mcpack` shader/config bundles and check compatibility metadata without claiming to execute the hook itself unless running inside a verified backend.

---

## 4. Everything That Depends on the Minecraft Bedrock Version

Any future shader loader (or `libprism_shader_poc.so`) has **seven** version-coupled break points whenever Mojang ships a patch:

1. **Android APK & Split Packaging Layout**  
   Whether `com.mojang.minecraftpe` uses base APK + split APKs (`split_config.arm64_v8a.apk`, asset packs) and where `libminecraftpe.so`, `libc++_shared.so`, and `assets/renderer/materials/` are stored.
2. **`.material.bin` Container Header & Format Version**  
   Binary magic/version header and metadata schema inside `.material.bin` change periodically between Bedrock minor releases ([`ddf8196/MaterialBinTool`](https://github.com/ddf8196/MaterialBinTool), [`mcbegamerxx954/mtbinloader2`](https://github.com/mcbegamerxx954/mtbinloader2)). Mismatched `.material.bin` versions crash RenderDragon at material compile/load time or fail silently.
3. **Embedded `bgfx` / `shaderc` Bytecode & Reflection Table**  
   Uniform buffer layouts, sampler register slots, attribute semantics (`a_position`, `a_texcoord0`, etc.), and `shaderc` version tags expected by the bundled `bgfx` runtime in `libminecraftpe.so` ([`bgfx` Tools](https://bkaradzic.github.io/bgfx/tools.html), [`ddf8196/MaterialBinTool`](https://github.com/ddf8196/MaterialBinTool)).
4. **RenderDragon Pass Names, `FlagModes`, and Material Definitions**  
   Material file names (e.g., `RenderChunk.material.bin` — exact list varies by version and is `UNVERIFIED` without inspecting the APK), permutation flags, and new Vibrant Visuals / Deferred lighting passes (`min_engine_version` schema changes such as `1.21.120` in [Microsoft Learn](https://learn.microsoft.com/en-us/minecraft/creator/documents/vibrantvisuals/vibrantvisuals)).
5. **Stripped C++ Hook Targets & Byte Signatures inside `libminecraftpe.so`**  
   Release builds strip debug symbols; loaders rely on architecture-specific ARM64 instruction byte patterns or vtable layouts for `ResourcePackManager`, `AppPlatform` / `AppPlatform_android`, or `AAssetManager` wrappers ([`mcbegamerxx954/mtbinloader2`](https://github.com/mcbegamerxx954/mtbinloader2), [`ddf8196/MaterialBinLoader`](https://github.com/ddf8196/MaterialBinLoader)). **Any minor Bedrock recompile can invalidate offsets/signatures.**
6. **Shader Uniforms & Varyings Expected by C++ Renderer Code**  
   Even if the hook triggers, C++ renderer passes pass specific uniforms (`u_viewProj`, fog/light parameters, etc. — exact current names `UNVERIFIED`); adding/renaming a uniform in a Bedrock update breaks older shader `.sc` sources until recompiled against fresh unpacked materials.
7. **Android Java Wrapper / Activity / Auth Glue (`classes*.dex`)**  
   If using a launcher host, Mojang updates to `MainActivity`, Play Billing/Licensing checks, Xbox Live MSA auth redirects, or Android `targetSdk` behavior (`Android 14+` read-only DCL rules) require updating the launcher's Java shim layer ([`LiteLDev/LeviLauncher-Android`](https://github.com/LiteLDev/LeviLauncher-Android), [Android Developers](https://developer.android.com/about/versions/14/behavior-changes-14#safer-dynamic-code-loading)).

---

## 5. Smallest Proof of Concept (PoC) Plan

**Goal:** Prove non-root `.material.bin` discovery and **one visibly verifiable material override** on the user's **OnePlus CPH2467 (`arm64-v8a`)** inside an isolated profile using permissive open-source tooling (`LeviLauncher-Android` + `mtbinloader2` + `MaterialBinTool`), **without** modifying official `com.mojang.minecraftpe`, without writing custom hooks inside the PRISM repository yet, and without bypassing Play licensing.

*Status: **NOT RUN** (design proposal only).*

### Prerequisites
- Legitimate Google Play Minecraft Bedrock (`arm64-v8a`) already installed on the OnePlus CPH2467.
- Desktop PC with `adb`, Java/Android APK inspection tools (`unzip`), and `MaterialBinTool` (`MIT`) to unpack/repack a single stock `.material.bin` extracted from the phone's own APK.
- Prebuilt releases of **`LiteLDev/LeviLauncher-Android` (`Apache-2.0`)** and **`mcbegamerxx954/mtbinloader2` (`MIT`, `arm64-v8a` `.so`)** downloaded from their official GitHub releases.

### Step-by-Step Execution
1. **Verify device baseline & extract stock materials (read-only):**
   - Run `adb shell getprop ro.product.model` (confirm `CPH2467`), `adb shell getprop ro.product.cpu.abi` (confirm `arm64-v8a`), and `adb shell dumpsys package com.mojang.minecraftpe | grep versionName` to record exact on-device OS + Bedrock version.
   - Use `adb shell pm path com.mojang.minecraftpe` and `adb pull` to copy the legitimate APK/asset split to a local temp folder; extract one stock terrain material from `assets/renderer/materials/` (e.g. `RenderChunk.material.bin` if present in that version).
2. **Validate `.material.bin` unpacking & repackaging with `MaterialBinTool`:**
   - Unpack that exact vanilla `.material.bin` on the desktop using `MaterialBinTool` (matching the Android ESSL profile).
   - Make a trivial, unmistakable visual change in the fragment shader pass (for example, a subtle magenta or cyan diagnostic tint factor on terrain output) and repack into `RenderChunk.material.bin`.
   - Pack that single `RenderChunk.material.bin` inside a minimal `.mcpack` resource pack (`renderer/materials/RenderChunk.material.bin`).
3. **Prepare isolated LeviLauncher profile on CPH2467:**
   - Install `LeviLauncher-Android` on the CPH2467 (different package ID — leaves `com.mojang.minecraftpe` untouched).
   - Import the local copy of the official Minecraft APK into a dedicated `prism-shader-poc` profile inside LeviLauncher.
   - Attach `libmtbinloader2.so` (`arm64-v8a`, MIT) to that profile's mod list and import + activate the single-material `.mcpack`.
4. **Launch and inspect:**
   - Boot the `prism-shader-poc` profile on CPH2467, load a flat offline creative test world inside LeviLauncher's isolated storage, and capture `adb logcat` + screenshot.

### Pass / Fail Criteria
- **PASS:**
  1. LeviLauncher launches Minecraft in its isolated profile without touching `com.mojang.minecraftpe` worlds or `options.txt`.
  2. `logcat` shows `libmtbinloader2.so` loaded cleanly (`arm64-v8a`, no `dlopen`/`SIGSEGV` crash on Adreno 619 / OxygenOS).
  3. Terrain inside the offline test world visibly shows the trivial diagnostic tint from the modified `RenderChunk.material.bin` (proving end-to-end override of RenderDragon's asset pipeline on CPH2467).
  4. Official Google Play `com.mojang.minecraftpe`, launched separately afterward, still shows completely un-tinted vanilla rendering and unchanged worlds.
- **FAIL (stop & diagnose before writing any PRISM code):**
  - `MaterialBinTool` fails to unpack or repack the CPH2467 APK's `.material.bin` header (means that Bedrock build uses an unsupported/newer `.material.bin` format).
  - `LeviLauncher-Android` fails to start on CPH2467 OxygenOS / Android 14+ (e.g., DCL read-only exception or split-APK import failure).
  - `libmtbinloader2.so` fails signature scan for the installed Bedrock version or crashes on Adreno 619 when compiling the repacked ESSL shader.
  - Terrain remains completely vanilla despite the `.mcpack` being active (hook did not intercept `ResourcePackManager` / `AAssetManager`).

### Rollback Plan
1. Deactivate or delete the test `.mcpack` and `prism-shader-poc` profile inside LeviLauncher.
2. Uninstall `LeviLauncher-Android` (`adb uninstall ...`) if no longer needed.
3. Delete temporary pulled APK/unpacked files on the desktop host.
4. Official `com.mojang.minecraftpe` requires zero cleanup because it was never patched, resigned, or pointed to shared world storage.
