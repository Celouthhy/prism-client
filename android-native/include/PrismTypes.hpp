#pragma once

#include <cstdint>
#include <string>

namespace prism {

inline constexpr double kMinZoomLevel = 2.0;
inline constexpr double kMaxZoomLevel = 50.0;
inline constexpr double kDefaultZoomLevel = 4.0;
inline constexpr double kMinBaseFov = 30.0;
inline constexpr double kMaxBaseFov = 110.0;
inline constexpr double kDefaultBaseFov = 75.0;
inline constexpr int32_t kMinTransitionMs = 60;
inline constexpr int32_t kMaxTransitionMs = 600;
inline constexpr int32_t kDefaultTransitionMs = 180;
inline constexpr double kMinSensitivityScale = 0.1;
inline constexpr double kMaxSensitivityScale = 1.5;
inline constexpr double kDefaultSensitivityScale = 0.8;
inline constexpr const char* kIpcProtocolVersion = "prism-zoom-ipc-v1";
inline constexpr const char* kIpcSocketName = "prism_zoom_ipc";
inline constexpr const char* kExpectedBedrockPackage = "com.mojang.minecraftpe";

enum class ZoomMode : uint8_t {
    Hold = 0,
    Toggle = 1,
};

enum class CameraStatus : uint8_t {
    Ok = 0,
    NoFovHook = 1,
    UnsupportedRuntime = 2,
    InstanceUnverified = 3,
    InvalidState = 4,
    BackendError = 5,
};

enum class RuntimeCompatibility : uint8_t {
    Unknown = 0,
    NoVerifiedBackend = 1,
    UnsupportedAbi = 2,
    UnsupportedBedrockBuild = 3,
    InstanceNotIsolated = 4,
    Verified = 5,
};

enum class IpcCommandType : uint8_t {
    Unknown = 0,
    ZoomEnable = 1,
    ZoomDisable = 2,
    ZoomSetLevel = 3,
    ZoomSetMode = 4,
    ZoomGetStatus = 5,
};

struct ZoomConfig {
    double baseFov = kDefaultBaseFov;
    double zoomLevel = kDefaultZoomLevel;
    int32_t transitionMs = kDefaultTransitionMs;
    double sensitivityScale = kDefaultSensitivityScale;
    ZoomMode mode = ZoomMode::Hold;
};

struct ZoomState {
    bool requestedActive = false;
    bool backendActive = false;
    double baseFov = kDefaultBaseFov;
    double zoomLevel = kDefaultZoomLevel;
    double targetFov = kDefaultBaseFov;
    double currentFov = kDefaultBaseFov;
    int32_t transitionMs = kDefaultTransitionMs;
    double sensitivityScale = kDefaultSensitivityScale;
    double sensitivityMultiplier = 1.0;
    bool sensitivityApplied = false;
    ZoomMode mode = ZoomMode::Hold;
    CameraStatus cameraStatus = CameraStatus::NoFovHook;
};

struct RuntimeProbeInput {
    std::string targetPackage;
    std::string abi;
    std::string bedrockVersion;
    int64_t bedrockVersionCode = 0;
    bool separateInstanceVerified = false;
    bool officialFallbackAttempted = false;
    bool externalBackendPresent = false;
    std::string backendIdentifier;
};

struct RuntimeAssessment {
    RuntimeCompatibility compatibility = RuntimeCompatibility::Unknown;
    bool allowNativeInitialization = false;
    std::string reason;
    std::string detectedVersion;
    std::string detectedAbi;
};

struct CommandResponse {
    bool ok = false;
    std::string command;
    std::string errorCode;
    std::string message;
    std::string backendId;
    CameraStatus cameraStatus = CameraStatus::NoFovHook;
    RuntimeCompatibility runtimeCompatibility = RuntimeCompatibility::NoVerifiedBackend;
    bool instanceVerified = false;
    ZoomState state;
};

inline const char* toString(ZoomMode mode) {
    return mode == ZoomMode::Toggle ? "toggle" : "hold";
}

inline const char* toString(CameraStatus status) {
    switch (status) {
        case CameraStatus::Ok: return "OK";
        case CameraStatus::NoFovHook: return "NO_FOV_HOOK";
        case CameraStatus::UnsupportedRuntime: return "UNSUPPORTED_RUNTIME";
        case CameraStatus::InstanceUnverified: return "INSTANCE_UNVERIFIED";
        case CameraStatus::InvalidState: return "INVALID_STATE";
        case CameraStatus::BackendError: return "BACKEND_ERROR";
    }
    return "NO_FOV_HOOK";
}

inline const char* toString(RuntimeCompatibility compat) {
    switch (compat) {
        case RuntimeCompatibility::Unknown: return "UNKNOWN";
        case RuntimeCompatibility::NoVerifiedBackend: return "NO_VERIFIED_BACKEND";
        case RuntimeCompatibility::UnsupportedAbi: return "UNSUPPORTED_ABI";
        case RuntimeCompatibility::UnsupportedBedrockBuild: return "UNSUPPORTED_BEDROCK_BUILD";
        case RuntimeCompatibility::InstanceNotIsolated: return "INSTANCE_NOT_ISOLATED";
        case RuntimeCompatibility::Verified: return "VERIFIED";
    }
    return "UNKNOWN";
}

inline const char* toString(IpcCommandType cmd) {
    switch (cmd) {
        case IpcCommandType::ZoomEnable: return "ZOOM_ENABLE";
        case IpcCommandType::ZoomDisable: return "ZOOM_DISABLE";
        case IpcCommandType::ZoomSetLevel: return "ZOOM_SET_LEVEL";
        case IpcCommandType::ZoomSetMode: return "ZOOM_SET_MODE";
        case IpcCommandType::ZoomGetStatus: return "ZOOM_GET_STATUS";
        case IpcCommandType::Unknown: return "UNKNOWN";
    }
    return "UNKNOWN";
}

}  // namespace prism
