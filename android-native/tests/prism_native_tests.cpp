#include "PrismCameraAdapter.hpp"
#include "PrismNativeBridge.hpp"
#include "PrismRuntimeDetector.hpp"
#include "PrismZoomController.hpp"

#include <cmath>
#include <cstdlib>
#include <iostream>
#include <limits>
#include <string>

namespace {

int g_passed = 0;
int g_failed = 0;

void expect(bool cond, const std::string& name, const std::string& detail = "") {
    if (cond) {
        ++g_passed;
        std::cout << "[PASS] " << name << "\n";
    } else {
        ++g_failed;
        std::cerr << "[FAIL] " << name;
        if (!detail.empty()) std::cerr << " — " << detail;
        std::cerr << "\n";
    }
}

bool nearEq(double a, double b, double eps = 0.02) {
    return std::fabs(a - b) <= eps;
}

class MockVerifiedCameraAdapter final : public prism::PrismCameraAdapter {
public:
    explicit MockVerifiedCameraAdapter(bool allowSens) : allowSens_(allowSens) {}

    const char* backendId() const override { return "mock-verified-test"; }
    bool isHookAvailable() const override { return true; }
    bool supportsSensitivityScaling() const override { return allowSens_; }

    prism::CameraStatus applyFov(double targetFovDegrees,
                                 double sensitivityMultiplier,
                                 bool& outSensitivityApplied) override {
        lastAppliedFov = targetFovDegrees;
        lastSensitivity = sensitivityMultiplier;
        applyCount++;
        outSensitivityApplied = allowSens_;
        return prism::CameraStatus::Ok;
    }

    prism::CameraStatus restoreBaseFov(double baseFovDegrees) override {
        lastAppliedFov = baseFovDegrees;
        lastSensitivity = 1.0;
        restoreCount++;
        return prism::CameraStatus::Ok;
    }

    double lastAppliedFov = 75.0;
    double lastSensitivity = 1.0;
    int applyCount = 0;
    int restoreCount = 0;

private:
    bool allowSens_;
};

void testProjectiveFovMath() {
    expect(nearEq(prism::PrismZoomController::computeProjectiveFov(75.0, 2.0), 41.98, 0.05),
           "FOV at 2x matches projective formula (41.98 deg)",
           "got " + std::to_string(prism::PrismZoomController::computeProjectiveFov(75.0, 2.0)));
    expect(nearEq(prism::PrismZoomController::computeProjectiveFov(75.0, 10.0), 8.78, 0.05),
           "FOV at 10x matches projective formula (8.78 deg)",
           "got " + std::to_string(prism::PrismZoomController::computeProjectiveFov(75.0, 10.0)));
    expect(nearEq(prism::PrismZoomController::computeProjectiveFov(75.0, 50.0), 1.76, 0.05),
           "FOV at 50x matches projective formula (1.76 deg)",
           "got " + std::to_string(prism::PrismZoomController::computeProjectiveFov(75.0, 50.0)));

    expect(!prism::PrismZoomController::isValidZoomLevel(1.5), "Reject zoom below 2.0x");
    expect(!prism::PrismZoomController::isValidZoomLevel(50.1), "Reject zoom above 50.0x");
    expect(!prism::PrismZoomController::isValidZoomLevel(std::numeric_limits<double>::quiet_NaN()),
           "Reject NaN zoom level");
    expect(!prism::PrismZoomController::isValidZoomLevel(std::numeric_limits<double>::infinity()),
           "Reject Infinity zoom level");
}

void testMissingCameraAdapterFailsClosed() {
    prism::NullCameraAdapter nullAdapter;
    prism::PrismZoomController ctrl(nullAdapter);
    ctrl.setZoomLevel(10.0);

    const auto enableStatus = ctrl.enable();
    expect(enableStatus == prism::CameraStatus::NoFovHook,
           "NullCameraAdapter returns NO_FOV_HOOK on enable()");
    expect(!ctrl.state().backendActive,
           "backendActive stays false without verified camera backend");
    expect(nearEq(ctrl.state().currentFov, 75.0),
           "currentFov stays at baseFov without verified camera backend");
    expect(!ctrl.state().sensitivityApplied,
           "sensitivityApplied stays false without verified camera backend");

    const auto stepStatus = ctrl.step(16.0);
    expect(stepStatus == prism::CameraStatus::NoFovHook,
           "step() returns NO_FOV_HOOK when backend is absent");
}

void testHoldAndToggleStateTransitions() {
    MockVerifiedCameraAdapter mock(true);
    prism::PrismZoomController ctrl(mock);
    ctrl.setZoomLevel(10.0);

    // Hold mode: press enables, release disables
    ctrl.setMode(prism::ZoomMode::Hold);
    expect(ctrl.onPress() == prism::CameraStatus::Ok && ctrl.state().requestedActive,
           "Hold mode press enables zoom");
    expect(ctrl.onRelease() == prism::CameraStatus::Ok && !ctrl.state().requestedActive,
           "Hold mode release disables zoom");

    // Toggle mode: first press enables, release stays on, second press disables
    ctrl.setMode(prism::ZoomMode::Toggle);
    ctrl.onPress();
    expect(ctrl.state().requestedActive, "Toggle mode first press enables zoom");
    ctrl.onRelease();
    expect(ctrl.state().requestedActive, "Toggle mode release keeps zoom active");
    ctrl.onPress();
    expect(!ctrl.state().requestedActive, "Toggle mode second press disables zoom");

    // Switching back from active Toggle to Hold disables cleanly
    ctrl.onPress();
    expect(ctrl.state().requestedActive, "Toggle re-enabled before mode switch");
    ctrl.setMode(prism::ZoomMode::Hold);
    expect(!ctrl.state().requestedActive, "Switching to Hold while active disables zoom");
}

void testSmoothTransitionsAndSensitivity() {
    MockVerifiedCameraAdapter mockNoSens(false);
    prism::PrismZoomController ctrlNoSens(mockNoSens);
    ctrlNoSens.setZoomLevel(10.0);
    ctrlNoSens.setTransitionMs(180);
    ctrlNoSens.setSensitivityScale(0.5);
    ctrlNoSens.enable();

    ctrlNoSens.step(32.0);
    expect(ctrlNoSens.state().currentFov < 75.0 && ctrlNoSens.state().currentFov > 8.78,
           "Smooth transition moves partway toward 10x FOV");
    expect(!ctrlNoSens.state().sensitivityApplied,
           "Sensitivity NOT applied when backend lacks sensitivity support");
    expect(nearEq(mockNoSens.lastSensitivity, 1.0, 0.001),
           "Backend receives 1.0x sensitivity when scaling unsupported");

    ctrlNoSens.step(1000.0);
    expect(nearEq(ctrlNoSens.state().currentFov, 8.78, 0.05),
           "Smooth transition converges to target 8.78 deg FOV");

    MockVerifiedCameraAdapter mockWithSens(true);
    prism::PrismZoomController ctrlWithSens(mockWithSens);
    ctrlWithSens.setZoomLevel(10.0);
    ctrlWithSens.setSensitivityScale(0.5);
    ctrlWithSens.enable();
    ctrlWithSens.step(1000.0);
    expect(ctrlWithSens.state().sensitivityApplied,
           "Sensitivity applied when backend explicitly supports it");
    const double expectedSens = prism::PrismZoomController::computeProportionalSensitivity(
        1.0, 75.0, 10.0, 0.5);
    expect(nearEq(mockWithSens.lastSensitivity, expectedSens, 0.005),
           "Proportional sensitivity matches expected ratio");
}

void testRuntimeDetectorFailClosed() {
    prism::PrismRuntimeDetector detector;

    prism::RuntimeProbeInput officialFallback;
    officialFallback.abi = "arm64-v8a";
    officialFallback.targetPackage = "com.mojang.minecraftpe";
    officialFallback.bedrockVersion = "1.21.60";
    officialFallback.separateInstanceVerified = false;
    officialFallback.officialFallbackAttempted = true;
    const auto r1 = detector.evaluate(officialFallback);
    expect(!r1.allowNativeInitialization &&
               r1.compatibility == prism::RuntimeCompatibility::InstanceNotIsolated,
           "Runtime detector rejects official Minecraft fallback");

    prism::RuntimeProbeInput wrongAbi;
    wrongAbi.abi = "armeabi-v7a";
    wrongAbi.targetPackage = "com.mojang.minecraftpe";
    wrongAbi.bedrockVersion = "1.21.60";
    wrongAbi.separateInstanceVerified = true;
    const auto r2 = detector.evaluate(wrongAbi);
    expect(!r2.allowNativeInitialization &&
               r2.compatibility == prism::RuntimeCompatibility::UnsupportedAbi,
           "Runtime detector rejects non-ARM64 ABI");

    prism::RuntimeProbeInput noBackend;
    noBackend.abi = "arm64-v8a";
    noBackend.targetPackage = "com.mojang.minecraftpe";
    noBackend.bedrockVersion = "1.21.60";
    noBackend.separateInstanceVerified = true;
    noBackend.externalBackendPresent = false;
    const auto r3 = detector.evaluate(noBackend);
    expect(!r3.allowNativeInitialization &&
               r3.compatibility == prism::RuntimeCompatibility::NoVerifiedBackend,
           "Runtime detector fails closed when no backend is present");

    prism::RuntimeProbeInput unknownBuild;
    unknownBuild.abi = "arm64-v8a";
    unknownBuild.targetPackage = "com.mojang.minecraftpe";
    unknownBuild.bedrockVersion = "1.99.99";
    unknownBuild.separateInstanceVerified = true;
    unknownBuild.externalBackendPresent = true;
    unknownBuild.backendIdentifier = "unverified-plugin";
    const auto r4 = detector.evaluate(unknownBuild);
    expect(!r4.allowNativeInitialization &&
               r4.compatibility == prism::RuntimeCompatibility::UnsupportedBedrockBuild,
           "Runtime detector fails closed on unsupported Bedrock build");
}

void testIpcCommandsAndValidation() {
    prism::PrismNativeBridge bridge;

    const auto statusRes = bridge.handleCommandJson(
        R"({"protocol":"prism-zoom-ipc-v1","command":"ZOOM_GET_STATUS"})");
    expect(statusRes.ok && statusRes.cameraStatus == prism::CameraStatus::NoFovHook,
           "ZOOM_GET_STATUS succeeds and reports NO_FOV_HOOK");

    const auto setLevelOk = bridge.handleCommandJson(
        R"({"protocol":"prism-zoom-ipc-v1","command":"ZOOM_SET_LEVEL","zoomLevel":25.0})");
    expect(setLevelOk.ok && nearEq(setLevelOk.state.zoomLevel, 25.0, 0.05),
           "ZOOM_SET_LEVEL accepts 25.0x");

    const auto setLevelBad = bridge.handleCommandJson(
        R"({"protocol":"prism-zoom-ipc-v1","command":"ZOOM_SET_LEVEL","zoomLevel":99.0})");
    expect(!setLevelBad.ok && setLevelBad.errorCode == "INVALID_ZOOM_LEVEL",
           "ZOOM_SET_LEVEL rejects 99.0x");

    const auto setLevelGarbage = bridge.handleCommandJson(
        R"({"protocol":"prism-zoom-ipc-v1","command":"ZOOM_SET_LEVEL","zoomLevel":10abc})");
    expect(!setLevelGarbage.ok && setLevelGarbage.errorCode == "INVALID_ZOOM_LEVEL",
           "ZOOM_SET_LEVEL rejects malformed numeric token 10abc");

    const auto setModeOk = bridge.handleCommandJson(
        R"({"protocol":"prism-zoom-ipc-v1","command":"ZOOM_SET_MODE","mode":"toggle"})");
    expect(setModeOk.ok && setModeOk.state.mode == prism::ZoomMode::Toggle,
           "ZOOM_SET_MODE accepts toggle");

    const auto setModeBad = bridge.handleCommandJson(
        R"({"protocol":"prism-zoom-ipc-v1","command":"ZOOM_SET_MODE","mode":"turbo"})");
    expect(!setModeBad.ok && setModeBad.errorCode == "INVALID_ZOOM_MODE",
           "ZOOM_SET_MODE rejects invalid mode");

    const auto enableNoHook = bridge.handleCommandJson(
        R"({"protocol":"prism-zoom-ipc-v1","command":"ZOOM_ENABLE","zoomLevel":10.0})");
    expect(!enableNoHook.ok && enableNoHook.cameraStatus == prism::CameraStatus::NoFovHook,
           "ZOOM_ENABLE fails closed with NO_FOV_HOOK when no backend is present");

    const auto disableNoHook = bridge.handleCommandJson(
        R"({"protocol":"prism-zoom-ipc-v1","command":"ZOOM_DISABLE"})");
    expect(!disableNoHook.ok && disableNoHook.cameraStatus == prism::CameraStatus::NoFovHook,
           "ZOOM_DISABLE clears request and honestly reports NO_FOV_HOOK");

    const auto badJson = bridge.handleCommandJson("not-json");
    expect(!badJson.ok && badJson.errorCode == "MALFORMED_JSON",
           "Malformed JSON rejected safely");

    const auto unknownCmd = bridge.handleCommandJson(
        R"({"protocol":"prism-zoom-ipc-v1","command":"ZOOM_INJECT_MEMORY"})");
    expect(!unknownCmd.ok && unknownCmd.errorCode == "UNKNOWN_COMMAND",
           "Unknown command rejected safely");

    const auto badProto = bridge.handleCommandJson(
        R"({"protocol":"fake-v99","command":"ZOOM_GET_STATUS"})");
    expect(!badProto.ok && badProto.errorCode == "UNSUPPORTED_PROTOCOL",
           "Unsupported protocol rejected safely");

    // Verify pure C ABI exports match native bridge contract
    const char* abi = prism_native_get_abi();
    expect(abi != nullptr && std::string(abi).size() > 0, "C ABI prism_native_get_abi works");

    char buf[2048];
    const int n = prism_native_execute_command(
        R"({"protocol":"prism-zoom-ipc-v1","command":"ZOOM_GET_STATUS"})",
        buf,
        static_cast<int>(sizeof(buf)));
    expect(n > 0 && std::string(buf).find("NO_FOV_HOOK") != std::string::npos,
           "C ABI prism_native_execute_command returns structured NO_FOV_HOOK JSON");
}

}  // namespace

int main() {
    testProjectiveFovMath();
    testMissingCameraAdapterFailsClosed();
    testHoldAndToggleStateTransitions();
    testSmoothTransitionsAndSensitivity();
    testRuntimeDetectorFailClosed();
    testIpcCommandsAndValidation();

    std::cout << "\nPRISM native tests: " << g_passed << " passed, " << g_failed << " failed.\n";
    return g_failed == 0 ? EXIT_SUCCESS : EXIT_FAILURE;
}
