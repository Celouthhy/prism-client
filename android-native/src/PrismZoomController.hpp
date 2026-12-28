#pragma once

#include "PrismCameraAdapter.hpp"
#include "PrismTypes.hpp"

#include <cstdint>

namespace prism {

/**
 * Pure C++20 WI Zoom-style camera zoom controller.
 * Computes exact projective FOV, smooth damping steps, Hold/Toggle state transitions,
 * and proportional sensitivity scaling. Never reports active camera zoom unless the
 * attached PrismCameraAdapter confirms the change.
 */
class PrismZoomController {
public:
    explicit PrismZoomController(PrismCameraAdapter& adapter, const ZoomConfig& config = {});

    /** Exact pinhole-camera vertical FOV: 2 * atan(tan(baseFov / 2) / zoomLevel). */
    static double computeProjectiveFov(double baseFovDegrees, double zoomLevel);

    /** Proportional turn-speed multiplier matching zoomed-FOV / base-FOV ratio. */
    static double computeProportionalSensitivity(double baseSensitivity,
                                                 double baseFovDegrees,
                                                 double zoomLevel,
                                                 double userZoomScale);

    /** Frame-rate-independent exponential damping step toward target FOV. */
    static double stepSmoothFov(double currentFov,
                                double targetFov,
                                double deltaMs,
                                int32_t transitionMs);

    static bool isValidZoomLevel(double value);
    static double clampZoomLevel(double value);
    static double clampBaseFov(double value);
    static int32_t clampTransitionMs(int32_t value);
    static double clampSensitivityScale(double value);

    /** Updates zoom level (2.0..50.0). Returns false if out of range or non-finite. */
    bool setZoomLevel(double zoomLevel);

    /** Updates base FOV (30.0..110.0). Returns false if out of range or non-finite. */
    bool setBaseFov(double baseFov);

    /** Updates transition duration (60..600 ms). */
    bool setTransitionMs(int32_t transitionMs);

    /** Updates user zoom sensitivity scale (0.1..1.5). */
    bool setSensitivityScale(double scale);

    /** Updates Hold/Toggle activation mode. Releases zoom if switching from active hold. */
    void setMode(ZoomMode mode);

    /** Enables zoom (used by IPC ZOOM_ENABLE or Hold press / Toggle on). */
    CameraStatus enable();

    /** Disables zoom (used by IPC ZOOM_DISABLE or Hold release / Toggle off). */
    CameraStatus disable();

    /** Handles button press according to current ZoomMode. */
    CameraStatus onPress();

    /** Handles button release according to current ZoomMode. */
    CameraStatus onRelease();

    /** Advances smooth FOV transition and pushes to backend when hook is available. */
    CameraStatus step(double deltaMs);

    /** Swaps the camera adapter reference (e.g., if a verified runtime attaches later). */
    void setCameraAdapter(PrismCameraAdapter& adapter);

    const ZoomState& state() const { return state_; }
    const char* activeBackendId() const { return adapter_ ? adapter_->backendId() : "none"; }

private:
    CameraStatus pushToBackend();
    void recomputeTargets();

    PrismCameraAdapter* adapter_;
    ZoomState state_;
};

}  // namespace prism
