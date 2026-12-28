# PRISM CLIENT — Native ARM64 Build & Device Install Guide

This document covers building the native C++20 Android library (`libprism_loader.so` for `arm64-v8a`), running its automated unit tests, integrating it with Capacitor Android, and installing the APK on a device.

> **Important status note:** A compiled `libprism_loader.so` is the **native foundation only**. It deliberately ships with `NullCameraAdapter` and fails closed with `NO_FOV_HOOK` until a verified, legally licensed Bedrock camera backend is integrated and tested in a live Bedrock session.

---

## 1. Repository Layout

- `android-native/CMakeLists.txt` — C++20 CMake build producing `libprism_loader.so` (`arm64-v8a`, 16 KB page-aligned for Android 15+) and optional host unit tests (`-DPRISM_BUILD_TESTS=ON`).
- `android-native/Makefile` — Host test runner (`make -C android-native test`) requiring only `g++` (C++20) and `make`.
- `android-native/include/PrismTypes.hpp` — Shared types, enums, IPC protocol constants, and `NO_FOV_HOOK` status codes.
- `android-native/src/PrismCameraAdapter.hpp` — Isolated abstract camera interface + fail-closed `NullCameraAdapter`.
- `android-native/src/PrismRuntimeDetector.hpp` / `.cpp` — Fail-closed Bedrock runtime and separate-instance verifier.
- `android-native/src/PrismZoomController.hpp` / `.cpp` — 2×–50× projective FOV math, Hold/Toggle transitions, exponential smoothing, proportional sensitivity scaling.
- `android-native/src/PrismNativeBridge.hpp` / `.cpp` — Strict `prism_zoom_ipc` JSON validator, C ABI exports (`prism_native_*`), and Android JNI exports.
- `android-native/tests/prism_native_tests.cpp` — Automated C++20 unit test suite.
- `android-native/gradle/prism-native.gradle` — Reproducible Gradle `externalNativeBuild` block for `arm64-v8a`.
- `android-plugin/PrismNativeLoader.java` — Safe `System.loadLibrary("prism_loader")` JNI wrapper.
- `android-plugin/PrismInstancePlugin.java` — Capacitor plugin verifying JNI loading and exposing `getNativeZoomStatus` / `sendZoomCommand`.
- `android-plugin/PrismOverlayService.java` — Floating Zoom trigger showing zoom level, Hold/Toggle state, runtime compatibility, and actual camera status (`NO_FOV_HOOK` when no backend is present).

---

## 2. Run Host Native Unit Tests

```bash
make -C android-native test
```

Or with CMake:

```bash
cmake -S android-native -B android-native/build-tests -DPRISM_BUILD_TESTS=ON
cmake --build android-native/build-tests
ctest --test-dir android-native/build-tests --output-on-failure
```

Verified host results (GCC 12.2.0, `-std=c++20 -O2 -Wall -Wextra -Wpedantic -Werror`):
- `42 passed, 0 failed`
- Exact projective FOV verified: `2× = 41.98°`, `10× = 8.78°`, `50× = 1.76°` (at `75°` base FOV)
- `NO_FOV_HOOK` fail-closed verified for `NullCameraAdapter`, `ZOOM_ENABLE`, `ZOOM_DISABLE`, `step()`, and `C ABI`
- All malformed/out-of-range IPC commands rejected cleanly

---

## 3. Reproducible Build with Android Studio & NDK

### Prerequisites
- Node.js 22+
- JDK 21
- Android SDK Platform (API 34/35)
- Android NDK `27.2.12479018`
- CMake `3.22.1`

### Steps
```bash
npm install
npm run build
npm install --no-save @capacitor/core@7 @capacitor/cli@7 @capacitor/android@7
npx cap add android
npx cap sync android

# Copy Java plugins
mkdir -p android/app/src/main/java/com/prismclient/bedrock
cp android-plugin/*.java android/app/src/main/java/com/prismclient/bedrock/

# Copy native C++20 module
mkdir -p android/app/src/main/cpp/include android/app/src/main/cpp/src
cp android-native/CMakeLists.txt android/app/src/main/cpp/
cp -r android-native/include/* android/app/src/main/cpp/include/
cp -r android-native/src/* android/app/src/main/cpp/src/

# Append android-native/gradle/prism-native.gradle into android/app/build.gradle
cat android-native/gradle/prism-native.gradle >> android/app/build.gradle

# Build debug APK with arm64-v8a libprism_loader.so
cd android
./gradlew assembleDebug --no-daemon
```

You can then open `android/` in Android Studio to inspect C++ sources, run native builds, or deploy directly over USB.

---

## 4. Verify `libprism_loader.so` Inside the APK

```bash
unzip -l android/app/build/outputs/apk/debug/app-debug.apk | grep libprism_loader.so
readelf -h android/app/build/intermediates/merged_native_libs/debug/out/lib/arm64-v8a/libprism_loader.so
```

Expected:
- Entry path: `lib/arm64-v8a/libprism_loader.so`
- ELF class: `ELF64`
- Machine: `AArch64`

---

## 5. GitHub Actions CI Artifacts

Push changes to `main` or `master` (or trigger `workflow_dispatch`) to run `.github/workflows/build-apk.yml`, which builds and uploads:
1. `prism-client-debug-apk` (`app-debug.apk`)
2. `prism-loader-arm64-so` (`libprism_loader.so`, `elf-info.txt`, `exports.txt`)
3. `prism-native-test-results` (`native-test-results.txt`)

---

## 6. Device Installation Instructions

1. Enable **Developer options** and **USB debugging** on your `arm64-v8a` Android device (Android 8.0+ / API 26+).
2. Install the APK via `adb`:
   ```bash
   adb install -r app-debug.apk
   ```
3. Or transfer `app-debug.apk` to your phone and allow **Install unknown apps** for your file manager.
4. Open **PRISM CLIENT**, grant **Display over other apps** (`SYSTEM_ALERT_WINDOW`) to test the floating Zoom trigger, and inspect **logcat** to confirm JNI loading:
   ```bash
   adb logcat -s PrismNativeLoader PrismLoader
   ```
   Expected log line:
   ```
   Loaded native library prism_loader ABI=arm64-v8a
   ZOOM_ENABLE rejected: NO_FOV_HOOK
   ```
5. On the floating Zoom trigger over any app, verify it displays:
   - Current zoom level (e.g. `4.0x ZOOM`)
   - Activation mode (`HOLD · IDLE` or `TOGGLE · IDLE`)
   - Runtime status (`COMPAT: UNVERIFIED`)
   - Actual camera status (`NO_FOV_HOOK`, amber)
