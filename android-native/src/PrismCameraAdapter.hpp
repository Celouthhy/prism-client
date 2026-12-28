#pragma once

#include "PrismTypes.hpp"

#include <string>

namespace prism {

/**
 * Isolated interface for real Bedrock Android camera/FOV integration.
 *
 * Contract:
 *  - Implementations MUST NOT pretend a local C++ variable changes Minecraft's camera.
 *  - applyFov() MUST return CameraStatus::Ok ONLY after a real, verified camera backend
 *    confirms the projection FOV change in the running target instance.
 *  - Version-specific symbol lookup or rendering integration belongs strictly in separate
 *    backend adapters outside this core header.
 */
class PrismCameraAdapter {
public:
    virtual ~PrismCameraAdapter() = default;

    /** Returns a short identifier describing the backend (e.g., "none"). */
    virtual const char* backendId() const = 0;

    /** Returns true only if a live, verified camera FOV hook is attached. */
    virtual bool isHookAvailable() const = 0;

    /** Returns true only if the backend can genuinely adjust turn sensitivity. */
    virtual bool supportsSensitivityScaling() const = 0;

    /**
     * Attempts to apply the target vertical camera FOV (degrees) and optional
     * sensitivity multiplier (1.0 = unmodified).
     * Must fail closed with a non-Ok status if no verified hook is attached.
     */
    virtual CameraStatus applyFov(double targetFovDegrees,
                                  double sensitivityMultiplier,
                                  bool& outSensitivityApplied) = 0;

    /**
     * Requests restoration of base FOV and unmodified sensitivity when zoom ends.
     */
    virtual CameraStatus restoreBaseFov(double baseFovDegrees) = 0;
};

/**
 * Default fail-closed adapter shipped with the PRISM native foundation.
 * No proprietary or undocumented Minecraft Bedrock hook is fabricated here.
 */
class NullCameraAdapter final : public PrismCameraAdapter {
public:
    const char* backendId() const override { return "none"; }
    bool isHookAvailable() const override { return false; }
    bool supportsSensitivityScaling() const override { return false; }

    CameraStatus applyFov(double /*targetFovDegrees*/,
                          double /*sensitivityMultiplier*/,
                          bool& outSensitivityApplied) override {
        outSensitivityApplied = false;
        return CameraStatus::NoFovHook;
    }

    CameraStatus restoreBaseFov(double /*baseFovDegrees*/) override {
        return CameraStatus::NoFovHook;
    }
};

}  // namespace prism
