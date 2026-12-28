#pragma once

#include "PrismCameraAdapter.hpp"
#include "PrismRuntimeDetector.hpp"
#include "PrismTypes.hpp"
#include "PrismZoomController.hpp"

#include <mutex>
#include <string>

namespace prism {

/**
 * Validated IPC command bridge between PRISM's Android app / overlay service
 * and the native C++20 zoom controller.
 *
 * Supported prism_zoom_ipc commands:
 *  - ZOOM_ENABLE
 *  - ZOOM_DISABLE
 *  - ZOOM_SET_LEVEL   (zoomLevel: 2.0 .. 50.0)
 *  - ZOOM_SET_MODE    (mode: "hold" | "toggle")
 *  - ZOOM_GET_STATUS
 */
class PrismNativeBridge {
public:
    PrismNativeBridge();
    explicit PrismNativeBridge(PrismCameraAdapter& cameraAdapter);

    /** Sets runtime context probed from Android PackageManager and instance verification. */
    RuntimeAssessment setRuntimeContext(const RuntimeProbeInput& input);

    /** Processes a raw JSON IPC command string and returns a structured response. */
    CommandResponse handleCommandJson(const std::string& rawJson);

    /** Processes a raw JSON IPC command string and serializes the structured JSON response. */
    std::string executeCommandJson(const std::string& rawJson);

    /** Steps smooth FOV transition in milliseconds and returns updated camera status. */
    CameraStatus stepTransition(double deltaMs);

    /** Serializes current full status as structured JSON. */
    std::string getStatusJson() const;

    /** Serializes a CommandResponse to JSON. */
    static std::string toJson(const CommandResponse& response);

    /** Parses a command string into IpcCommandType. */
    static IpcCommandType parseCommandType(const std::string& name);

    /** Exposed for unit tests. */
    void setCameraAdapter(PrismCameraAdapter& adapter);

    static constexpr const char* targetAbi() { return "arm64-v8a"; }

private:
    CommandResponse buildBaseResponse(const std::string& commandName) const;

    mutable std::mutex mutex_;
    NullCameraAdapter defaultNullAdapter_;
    PrismRuntimeDetector detector_;
    RuntimeProbeInput lastProbe_{};
    RuntimeAssessment lastAssessment_{};
    PrismZoomController controller_;
};

}  // namespace prism

#if defined(_WIN32)
#define PRISM_API __declspec(dllexport)
#else
#define PRISM_API __attribute__((visibility("default")))
#endif

extern "C" {
/** Pure C ABI entry points for dynamic symbol verification and native callers. */
PRISM_API const char* prism_native_get_abi(void);
PRISM_API int prism_native_execute_command(const char* command_json, char* out_buffer, int out_buffer_size);
PRISM_API int prism_native_get_status(char* out_buffer, int out_buffer_size);
PRISM_API int prism_native_step_transition(double delta_ms);
}
