#include "PrismZoomController.hpp"

#include <algorithm>
#include <cmath>

namespace prism {

namespace {
constexpr double kPi = 3.14159265358979323846;

double round2(double v) {
    return std::round(v * 100.0) / 100.0;
}

double round3(double v) {
    return std::round(v * 1000.0) / 1000.0;
}
}  // namespace

PrismZoomController::PrismZoomController(PrismCameraAdapter& adapter, const ZoomConfig& config)
    : adapter_(&adapter) {
    state_.baseFov = clampBaseFov(config.baseFov);
    state_.zoomLevel = clampZoomLevel(config.zoomLevel);
    state_.transitionMs = clampTransitionMs(config.transitionMs);
    state_.sensitivityScale = clampSensitivityScale(config.sensitivityScale);
    state_.mode = config.mode;
    state_.targetFov = state_.baseFov;
    state_.currentFov = state_.baseFov;
    state_.sensitivityMultiplier = 1.0;
    state_.sensitivityApplied = false;
    state_.requestedActive = false;
    state_.backendActive = false;
    state_.cameraStatus = adapter_->isHookAvailable() ? CameraStatus::Ok : CameraStatus::NoFovHook;
}

bool PrismZoomController::isValidZoomLevel(double value) {
    return std::isfinite(value) && value >= kMinZoomLevel && value <= kMaxZoomLevel;
}

double PrismZoomController::clampZoomLevel(double value) {
    if (!std::isfinite(value)) return kDefaultZoomLevel;
    const double clamped = std::clamp(value, kMinZoomLevel, kMaxZoomLevel);
    return std::round(clamped * 10.0) / 10.0;
}

double PrismZoomController::clampBaseFov(double value) {
    if (!std::isfinite(value)) return kDefaultBaseFov;
    return std::clamp(value, kMinBaseFov, kMaxBaseFov);
}

int32_t PrismZoomController::clampTransitionMs(int32_t value) {
    return std::clamp(value, kMinTransitionMs, kMaxTransitionMs);
}

double PrismZoomController::clampSensitivityScale(double value) {
    if (!std::isfinite(value)) return kDefaultSensitivityScale;
    return std::clamp(value, kMinSensitivityScale, kMaxSensitivityScale);
}

double PrismZoomController::computeProjectiveFov(double baseFovDegrees, double zoomLevel) {
    const double safeBase = clampBaseFov(baseFovDegrees);
    const double safeZoom = clampZoomLevel(zoomLevel);
    const double halfRad = (safeBase / 2.0) * kPi / 180.0;
    const double zoomedHalfRad = std::atan(std::tan(halfRad) / safeZoom);
    const double deg = zoomedHalfRad * 2.0 * 180.0 / kPi;
    return round2(deg);
}

double PrismZoomController::computeProportionalSensitivity(double baseSensitivity,
                                                           double baseFovDegrees,
                                                           double zoomLevel,
                                                           double userZoomScale) {
    if (!std::isfinite(baseSensitivity) || !std::isfinite(userZoomScale)) return 1.0;
    const double safeBaseSens = std::clamp(baseSensitivity, 0.05, 2.0);
    const double safeScale = clampSensitivityScale(userZoomScale);
    const double safeBaseFov = clampBaseFov(baseFovDegrees);
    const double zoomedFov = computeProjectiveFov(safeBaseFov, zoomLevel);
    const double ratio = zoomedFov / safeBaseFov;
    return round3(safeBaseSens * safeScale * ratio);
}

double PrismZoomController::stepSmoothFov(double currentFov,
                                          double targetFov,
                                          double deltaMs,
                                          int32_t transitionMs) {
    if (!std::isfinite(currentFov) || !std::isfinite(targetFov) || !std::isfinite(deltaMs)) {
        return targetFov;
    }
    if (transitionMs <= 0 || deltaMs >= static_cast<double>(transitionMs) * 3.0) {
        return targetFov;
    }
    const double safeDt = std::max(0.0, deltaMs);
    const double denom = static_cast<double>(std::max<int32_t>(40, transitionMs));
    const double alpha = 1.0 - std::exp((-safeDt * 4.5) / denom);
    const double next = currentFov + (targetFov - currentFov) * alpha;
    return std::fabs(next - targetFov) < 0.02 ? targetFov : round2(next);
}

void PrismZoomController::recomputeTargets() {
    if (state_.requestedActive) {
        state_.targetFov = computeProjectiveFov(state_.baseFov, state_.zoomLevel);
        state_.sensitivityMultiplier = computeProportionalSensitivity(
            1.0, state_.baseFov, state_.zoomLevel, state_.sensitivityScale);
    } else {
        state_.targetFov = state_.baseFov;
        state_.sensitivityMultiplier = 1.0;
    }
}

CameraStatus PrismZoomController::pushToBackend() {
    if (!adapter_ || !adapter_->isHookAvailable()) {
        // Fail closed: never claim camera zoom succeeded without a real backend.
        state_.backendActive = false;
        state_.sensitivityApplied = false;
        state_.currentFov = state_.baseFov;
        state_.cameraStatus = CameraStatus::NoFovHook;
        return CameraStatus::NoFovHook;
    }

    if (!state_.requestedActive && std::fabs(state_.currentFov - state_.baseFov) < 0.02) {
        const CameraStatus status = adapter_->restoreBaseFov(state_.baseFov);
        state_.cameraStatus = status;
        state_.backendActive = false;
        state_.sensitivityApplied = false;
        if (status == CameraStatus::Ok) {
            state_.currentFov = state_.baseFov;
        }
        return status;
    }

    const bool canScaleSens = state_.requestedActive && adapter_->supportsSensitivityScaling();
    const double requestedSens = canScaleSens ? state_.sensitivityMultiplier : 1.0;
    bool appliedSens = false;
    const CameraStatus status = adapter_->applyFov(state_.currentFov, requestedSens, appliedSens);
    state_.cameraStatus = status;

    if (status == CameraStatus::Ok) {
        state_.backendActive = state_.requestedActive;
        state_.sensitivityApplied = canScaleSens && appliedSens;
    } else {
        state_.backendActive = false;
        state_.sensitivityApplied = false;
    }
    return status;
}

bool PrismZoomController::setZoomLevel(double zoomLevel) {
    if (!isValidZoomLevel(zoomLevel)) {
        return false;
    }
    state_.zoomLevel = clampZoomLevel(zoomLevel);
    recomputeTargets();
    if (state_.requestedActive) {
        state_.currentFov = adapter_ && adapter_->isHookAvailable()
                                ? state_.currentFov
                                : state_.baseFov;
        pushToBackend();
    }
    return true;
}

bool PrismZoomController::setBaseFov(double baseFov) {
    if (!std::isfinite(baseFov) || baseFov < kMinBaseFov || baseFov > kMaxBaseFov) {
        return false;
    }
    state_.baseFov = baseFov;
    recomputeTargets();
    if (!state_.requestedActive) {
        state_.currentFov = baseFov;
    }
    return true;
}

bool PrismZoomController::setTransitionMs(int32_t transitionMs) {
    if (transitionMs < kMinTransitionMs || transitionMs > kMaxTransitionMs) {
        return false;
    }
    state_.transitionMs = transitionMs;
    return true;
}

bool PrismZoomController::setSensitivityScale(double scale) {
    if (!std::isfinite(scale) || scale < kMinSensitivityScale || scale > kMaxSensitivityScale) {
        return false;
    }
    state_.sensitivityScale = scale;
    recomputeTargets();
    return true;
}

void PrismZoomController::setMode(ZoomMode mode) {
    if (state_.mode == mode) {
        return;
    }
    state_.mode = mode;
    if (mode == ZoomMode::Hold && state_.requestedActive) {
        disable();
    }
}

CameraStatus PrismZoomController::enable() {
    state_.requestedActive = true;
    recomputeTargets();
    if (adapter_ && adapter_->isHookAvailable()) {
        // Begin smooth transition from current FOV; immediate step happens on step(deltaMs).
        return pushToBackend();
    }
    return pushToBackend();
}

CameraStatus PrismZoomController::disable() {
    state_.requestedActive = false;
    recomputeTargets();
    return pushToBackend();
}

CameraStatus PrismZoomController::onPress() {
    if (state_.mode == ZoomMode::Hold) {
        return enable();
    }
    return state_.requestedActive ? disable() : enable();
}

CameraStatus PrismZoomController::onRelease() {
    if (state_.mode == ZoomMode::Hold) {
        return disable();
    }
    return state_.cameraStatus;
}

CameraStatus PrismZoomController::step(double deltaMs) {
    if (!adapter_ || !adapter_->isHookAvailable()) {
        state_.backendActive = false;
        state_.sensitivityApplied = false;
        state_.currentFov = state_.baseFov;
        state_.cameraStatus = CameraStatus::NoFovHook;
        return CameraStatus::NoFovHook;
    }

    const double next = stepSmoothFov(state_.currentFov, state_.targetFov, deltaMs, state_.transitionMs);
    state_.currentFov = next;
    return pushToBackend();
}

void PrismZoomController::setCameraAdapter(PrismCameraAdapter& adapter) {
    adapter_ = &adapter;
    state_.backendActive = false;
    state_.sensitivityApplied = false;
    state_.cameraStatus = adapter_->isHookAvailable() ? CameraStatus::Ok : CameraStatus::NoFovHook;
}

}  // namespace prism
