#include "PrismNativeBridge.hpp"

#include <cmath>
#include <cstdlib>
#include <cstring>
#include <iomanip>
#include <sstream>

#ifdef __ANDROID__
#include <android/log.h>
#include <jni.h>
#define PRISM_LOGI(...) __android_log_print(ANDROID_LOG_INFO, "PrismLoader", __VA_ARGS__)
#define PRISM_LOGW(...) __android_log_print(ANDROID_LOG_WARN, "PrismLoader", __VA_ARGS__)
#else
#define PRISM_LOGI(...) ((void)0)
#define PRISM_LOGW(...) ((void)0)
#endif

namespace prism {

namespace {

constexpr size_t kMaxCommandLength = 4096;

std::string jsonEscape(const std::string& input) {
    std::string out;
    out.reserve(input.size() + 8);
    for (unsigned char c : input) {
        switch (c) {
            case '"': out += "\\\""; break;
            case '\\': out += "\\\\"; break;
            case '\b': out += "\\b"; break;
            case '\f': out += "\\f"; break;
            case '\n': out += "\\n"; break;
            case '\r': out += "\\r"; break;
            case '\t': out += "\\t"; break;
            default:
                if (c < 0x20) {
                    static const char* hex = "0123456789abcdef";
                    out += "\\u00";
                    out += hex[(c >> 4) & 0xF];
                    out += hex[c & 0xF];
                } else {
                    out += static_cast<char>(c);
                }
        }
    }
    return out;
}

void skipWs(const std::string& s, size_t& pos) {
    while (pos < s.size() && (s[pos] == ' ' || s[pos] == '\t' || s[pos] == '\r' || s[pos] == '\n')) {
        ++pos;
    }
}

bool findJsonFieldPos(const std::string& json, const std::string& key, size_t& valuePos) {
    const std::string pattern = "\"" + key + "\"";
    size_t pos = 0;
    while ((pos = json.find(pattern, pos)) != std::string::npos) {
        size_t afterKey = pos + pattern.size();
        skipWs(json, afterKey);
        if (afterKey < json.size() && json[afterKey] == ':') {
            valuePos = afterKey + 1;
            skipWs(json, valuePos);
            return valuePos < json.size();
        }
        pos = afterKey;
    }
    return false;
}

bool extractJsonString(const std::string& json, const std::string& key, std::string& out) {
    size_t pos = 0;
    if (!findJsonFieldPos(json, key, pos)) return false;
    if (json[pos] != '"') return false;
    ++pos;
    std::string result;
    while (pos < json.size()) {
        char c = json[pos++];
        if (c == '"') {
            out = result;
            return true;
        }
        if (c == '\\') {
            if (pos >= json.size()) return false;
            char esc = json[pos++];
            switch (esc) {
                case '"': result += '"'; break;
                case '\\': result += '\\'; break;
                case '/': result += '/'; break;
                case 'n': result += '\n'; break;
                case 'r': result += '\r'; break;
                case 't': result += '\t'; break;
                default: return false;
            }
        } else {
            result += c;
        }
    }
    return false;
}

bool extractJsonNumber(const std::string& json, const std::string& key, double& out) {
    size_t pos = 0;
    if (!findJsonFieldPos(json, key, pos)) return false;
    const char* start = json.c_str() + pos;
    char* end = nullptr;
    double value = std::strtod(start, &end);
    if (end == start || !std::isfinite(value)) return false;
    const char trailing = *end;
    if (trailing != ',' && trailing != '}' && trailing != ' ' &&
        trailing != '\t' && trailing != '\r' && trailing != '\n') {
        return false;
    }
    out = value;
    return true;
}

bool isStructurallyPlausibleJsonObject(const std::string& json) {
    size_t first = 0;
    skipWs(json, first);
    if (first >= json.size() || json[first] != '{') return false;
    size_t last = json.size();
    while (last > first &&
           (json[last - 1] == ' ' || json[last - 1] == '\t' ||
            json[last - 1] == '\r' || json[last - 1] == '\n')) {
        --last;
    }
    return last > first && json[last - 1] == '}';
}

PrismNativeBridge& getGlobalBridge() {
    static PrismNativeBridge instance;
    return instance;
}

}  // namespace

PrismNativeBridge::PrismNativeBridge()
    : controller_(defaultNullAdapter_) {
    lastAssessment_.compatibility = RuntimeCompatibility::NoVerifiedBackend;
    lastAssessment_.allowNativeInitialization = false;
    lastAssessment_.reason = "No verified native Bedrock camera backend attached (NO_FOV_HOOK).";
}

PrismNativeBridge::PrismNativeBridge(PrismCameraAdapter& cameraAdapter)
    : controller_(cameraAdapter) {
    lastAssessment_.compatibility = cameraAdapter.isHookAvailable()
                                        ? RuntimeCompatibility::Verified
                                        : RuntimeCompatibility::NoVerifiedBackend;
    lastAssessment_.allowNativeInitialization = cameraAdapter.isHookAvailable();
    lastAssessment_.reason = cameraAdapter.isHookAvailable()
                                 ? "Injected camera backend active."
                                 : "No verified native Bedrock camera backend attached (NO_FOV_HOOK).";
}

IpcCommandType PrismNativeBridge::parseCommandType(const std::string& name) {
    if (name == "ZOOM_ENABLE") return IpcCommandType::ZoomEnable;
    if (name == "ZOOM_DISABLE") return IpcCommandType::ZoomDisable;
    if (name == "ZOOM_SET_LEVEL") return IpcCommandType::ZoomSetLevel;
    if (name == "ZOOM_SET_MODE") return IpcCommandType::ZoomSetMode;
    if (name == "ZOOM_GET_STATUS") return IpcCommandType::ZoomGetStatus;
    return IpcCommandType::Unknown;
}

RuntimeAssessment PrismNativeBridge::setRuntimeContext(const RuntimeProbeInput& input) {
    std::lock_guard<std::mutex> lock(mutex_);
    lastProbe_ = input;
    lastAssessment_ = detector_.evaluate(input);
    return lastAssessment_;
}

void PrismNativeBridge::setCameraAdapter(PrismCameraAdapter& adapter) {
    std::lock_guard<std::mutex> lock(mutex_);
    controller_.setCameraAdapter(adapter);
}

CommandResponse PrismNativeBridge::buildBaseResponse(const std::string& commandName) const {
    CommandResponse res;
    res.command = commandName;
    res.backendId = controller_.activeBackendId();
    res.state = controller_.state();
    res.cameraStatus = res.state.cameraStatus;
    res.runtimeCompatibility = lastAssessment_.compatibility;
    res.instanceVerified = lastProbe_.separateInstanceVerified;
    return res;
}

CommandResponse PrismNativeBridge::handleCommandJson(const std::string& rawJson) {
    std::lock_guard<std::mutex> lock(mutex_);

    if (rawJson.empty() || rawJson.size() > kMaxCommandLength) {
        CommandResponse res = buildBaseResponse("UNKNOWN");
        res.ok = false;
        res.errorCode = "INVALID_PAYLOAD_SIZE";
        res.message = "Command payload is empty or exceeds maximum length (4096 bytes).";
        return res;
    }

    if (!isStructurallyPlausibleJsonObject(rawJson)) {
        CommandResponse res = buildBaseResponse("UNKNOWN");
        res.ok = false;
        res.errorCode = "MALFORMED_JSON";
        res.message = "Command payload must be a valid JSON object.";
        return res;
    }

    std::string protocol;
    if (extractJsonString(rawJson, "protocol", protocol) && protocol != kIpcProtocolVersion) {
        CommandResponse res = buildBaseResponse("UNKNOWN");
        res.ok = false;
        res.errorCode = "UNSUPPORTED_PROTOCOL";
        res.message = "Expected protocol '" + std::string(kIpcProtocolVersion) + "'.";
        return res;
    }

    std::string cmdName;
    if (!extractJsonString(rawJson, "command", cmdName)) {
        CommandResponse res = buildBaseResponse("UNKNOWN");
        res.ok = false;
        res.errorCode = "MISSING_COMMAND";
        res.message = "Missing required string field 'command'.";
        return res;
    }

    const IpcCommandType cmd = parseCommandType(cmdName);
    if (cmd == IpcCommandType::Unknown) {
        CommandResponse res = buildBaseResponse(cmdName);
        res.ok = false;
        res.errorCode = "UNKNOWN_COMMAND";
        res.message = "Unsupported command. Expected ZOOM_ENABLE, ZOOM_DISABLE, ZOOM_SET_LEVEL, ZOOM_SET_MODE, or ZOOM_GET_STATUS.";
        return res;
    }

    switch (cmd) {
        case IpcCommandType::ZoomGetStatus: {
            CommandResponse res = buildBaseResponse(cmdName);
            res.ok = true;
            res.errorCode = "";
            res.message = res.cameraStatus == CameraStatus::Ok
                              ? "Verified camera backend active."
                              : lastAssessment_.reason;
            return res;
        }

        case IpcCommandType::ZoomSetLevel: {
            double level = 0.0;
            if (!extractJsonNumber(rawJson, "zoomLevel", level) ||
                !PrismZoomController::isValidZoomLevel(level)) {
                CommandResponse res = buildBaseResponse(cmdName);
                res.ok = false;
                res.errorCode = "INVALID_ZOOM_LEVEL";
                res.message = "zoomLevel must be a finite number between 2.0 and 50.0.";
                return res;
            }
            controller_.setZoomLevel(level);
            CommandResponse res = buildBaseResponse(cmdName);
            res.ok = true;
            res.message = "Updated zoom level configuration.";
            return res;
        }

        case IpcCommandType::ZoomSetMode: {
            std::string modeStr;
            if (!extractJsonString(rawJson, "mode", modeStr) ||
                (modeStr != "hold" && modeStr != "toggle")) {
                CommandResponse res = buildBaseResponse(cmdName);
                res.ok = false;
                res.errorCode = "INVALID_ZOOM_MODE";
                res.message = "mode must be 'hold' or 'toggle'.";
                return res;
            }
            controller_.setMode(modeStr == "toggle" ? ZoomMode::Toggle : ZoomMode::Hold);
            CommandResponse res = buildBaseResponse(cmdName);
            res.ok = true;
            res.message = "Updated zoom activation mode to " + modeStr + ".";
            return res;
        }

        case IpcCommandType::ZoomEnable: {
            double optionalLevel = 0.0;
            if (extractJsonNumber(rawJson, "zoomLevel", optionalLevel)) {
                if (!PrismZoomController::isValidZoomLevel(optionalLevel)) {
                    CommandResponse res = buildBaseResponse(cmdName);
                    res.ok = false;
                    res.errorCode = "INVALID_ZOOM_LEVEL";
                    res.message = "zoomLevel must be a finite number between 2.0 and 50.0.";
                    return res;
                }
                controller_.setZoomLevel(optionalLevel);
            }
            double optionalSens = 0.0;
            if (extractJsonNumber(rawJson, "sensitivityScale", optionalSens)) {
                controller_.setSensitivityScale(optionalSens);
            }
            double optionalTransition = 0.0;
            if (extractJsonNumber(rawJson, "transitionMs", optionalTransition)) {
                controller_.setTransitionMs(static_cast<int32_t>(std::round(optionalTransition)));
            }

            const CameraStatus status = controller_.enable();
            CommandResponse res = buildBaseResponse(cmdName);
            res.cameraStatus = status;
            res.ok = (status == CameraStatus::Ok);
            if (res.ok) {
                res.message = "Camera backend confirmed zoom enable.";
            } else {
                res.errorCode = toString(status);
                res.message = "No verified Bedrock camera FOV backend attached (NO_FOV_HOOK).";
                PRISM_LOGW("ZOOM_ENABLE rejected: %s", res.errorCode.c_str());
            }
            return res;
        }

        case IpcCommandType::ZoomDisable: {
            const CameraStatus status = controller_.disable();
            CommandResponse res = buildBaseResponse(cmdName);
            res.cameraStatus = status;
            res.ok = (status == CameraStatus::Ok);
            if (res.ok) {
                res.message = "Camera backend restored base FOV.";
            } else {
                res.errorCode = toString(status);
                res.message = "Zoom request cleared; no verified camera backend attached (NO_FOV_HOOK).";
            }
            return res;
        }

        case IpcCommandType::Unknown:
            break;
    }

    CommandResponse res = buildBaseResponse("UNKNOWN");
    res.ok = false;
    res.errorCode = "UNKNOWN_COMMAND";
    res.message = "Unhandled command.";
    return res;
}

std::string PrismNativeBridge::executeCommandJson(const std::string& rawJson) {
    return toJson(handleCommandJson(rawJson));
}

CameraStatus PrismNativeBridge::stepTransition(double deltaMs) {
    std::lock_guard<std::mutex> lock(mutex_);
    return controller_.step(deltaMs);
}

std::string PrismNativeBridge::getStatusJson() const {
    std::lock_guard<std::mutex> lock(mutex_);
    CommandResponse res = buildBaseResponse("ZOOM_GET_STATUS");
    res.ok = true;
    res.message = res.cameraStatus == CameraStatus::Ok
                      ? "Verified camera backend active."
                      : lastAssessment_.reason;
    return toJson(res);
}

std::string PrismNativeBridge::toJson(const CommandResponse& response) {
    std::ostringstream oss;
    oss << std::fixed << std::setprecision(2);
    oss << "{"
        << "\"protocol\":\"" << kIpcProtocolVersion << "\","
        << "\"ok\":" << (response.ok ? "true" : "false") << ","
        << "\"command\":\"" << jsonEscape(response.command) << "\","
        << "\"cameraStatus\":\"" << toString(response.cameraStatus) << "\","
        << "\"runtimeCompatibility\":\"" << toString(response.runtimeCompatibility) << "\","
        << "\"instanceVerified\":" << (response.instanceVerified ? "true" : "false") << ","
        << "\"backendId\":\"" << jsonEscape(response.backendId) << "\","
        << "\"zoomRequested\":" << (response.state.requestedActive ? "true" : "false") << ","
        << "\"zoomActive\":" << (response.state.backendActive ? "true" : "false") << ","
        << "\"zoomLevel\":" << std::setprecision(1) << response.state.zoomLevel << ","
        << "\"baseFov\":" << std::setprecision(2) << response.state.baseFov << ","
        << "\"targetFov\":" << std::setprecision(2) << response.state.targetFov << ","
        << "\"currentFov\":" << std::setprecision(2) << response.state.currentFov << ","
        << "\"transitionMs\":" << response.state.transitionMs << ","
        << "\"sensitivityMultiplier\":" << std::setprecision(3) << response.state.sensitivityMultiplier << ","
        << "\"sensitivityApplied\":" << (response.state.sensitivityApplied ? "true" : "false") << ","
        << "\"zoomMode\":\"" << toString(response.state.mode) << "\","
        << "\"errorCode\":\"" << jsonEscape(response.errorCode) << "\","
        << "\"message\":\"" << jsonEscape(response.message) << "\""
        << "}";
    return oss.str();
}

}  // namespace prism

extern "C" {

const char* prism_native_get_abi(void) {
#if defined(__aarch64__)
    return "arm64-v8a";
#elif defined(__x86_64__)
    return "x86_64-host-test";
#else
    return "unknown";
#endif
}

int prism_native_execute_command(const char* command_json, char* out_buffer, int out_buffer_size) {
    if (!command_json || !out_buffer || out_buffer_size <= 1) return -1;
    const std::string reply = prism::getGlobalBridge().executeCommandJson(command_json);
    if (static_cast<int>(reply.size()) >= out_buffer_size) return -2;
    std::memcpy(out_buffer, reply.c_str(), reply.size() + 1);
    return static_cast<int>(reply.size());
}

int prism_native_get_status(char* out_buffer, int out_buffer_size) {
    if (!out_buffer || out_buffer_size <= 1) return -1;
    const std::string reply = prism::getGlobalBridge().getStatusJson();
    if (static_cast<int>(reply.size()) >= out_buffer_size) return -2;
    std::memcpy(out_buffer, reply.c_str(), reply.size() + 1);
    return static_cast<int>(reply.size());
}

int prism_native_step_transition(double delta_ms) {
    return static_cast<int>(prism::getGlobalBridge().stepTransition(delta_ms));
}

}  // extern "C"

#ifdef __ANDROID__

extern "C" {

JNIEXPORT jstring JNICALL
Java_com_prismclient_bedrock_PrismNativeLoader_nativeGetAbi(JNIEnv* env, jclass /*clazz*/) {
    return env->NewStringUTF(prism_native_get_abi());
}

JNIEXPORT jstring JNICALL
Java_com_prismclient_bedrock_PrismNativeLoader_nativeExecuteCommand(JNIEnv* env,
                                                                    jclass /*clazz*/,
                                                                    jstring commandJson) {
    if (!commandJson) {
        const std::string err = prism::getGlobalBridge().executeCommandJson("");
        return env->NewStringUTF(err.c_str());
    }
    const char* raw = env->GetStringUTFChars(commandJson, nullptr);
    const std::string input = raw ? raw : "";
    if (raw) env->ReleaseStringUTFChars(commandJson, raw);
    const std::string reply = prism::getGlobalBridge().executeCommandJson(input);
    return env->NewStringUTF(reply.c_str());
}

JNIEXPORT jstring JNICALL
Java_com_prismclient_bedrock_PrismNativeLoader_nativeGetStatusJson(JNIEnv* env, jclass /*clazz*/) {
    const std::string status = prism::getGlobalBridge().getStatusJson();
    return env->NewStringUTF(status.c_str());
}

JNIEXPORT jstring JNICALL
Java_com_prismclient_bedrock_PrismNativeLoader_nativeStepTransition(JNIEnv* env,
                                                                    jclass /*clazz*/,
                                                                    jdouble deltaMs) {
    prism::getGlobalBridge().stepTransition(static_cast<double>(deltaMs));
    const std::string status = prism::getGlobalBridge().getStatusJson();
    return env->NewStringUTF(status.c_str());
}

JNIEXPORT jstring JNICALL
Java_com_prismclient_bedrock_PrismNativeLoader_nativeSetRuntimeContext(
    JNIEnv* env,
    jclass /*clazz*/,
    jstring targetPackage,
    jstring abi,
    jstring bedrockVersion,
    jlong versionCode,
    jboolean separateInstanceVerified,
    jboolean officialFallbackAttempted) {
    prism::RuntimeProbeInput input;
    auto readStr = [env](jstring s) -> std::string {
        if (!s) return "";
        const char* c = env->GetStringUTFChars(s, nullptr);
        std::string out = c ? c : "";
        if (c) env->ReleaseStringUTFChars(s, c);
        return out;
    };
    input.targetPackage = readStr(targetPackage);
    input.abi = readStr(abi);
    input.bedrockVersion = readStr(bedrockVersion);
    input.bedrockVersionCode = static_cast<int64_t>(versionCode);
    input.separateInstanceVerified = (separateInstanceVerified == JNI_TRUE);
    input.officialFallbackAttempted = (officialFallbackAttempted == JNI_TRUE);
    input.externalBackendPresent = false;

    const prism::RuntimeAssessment assessment = prism::getGlobalBridge().setRuntimeContext(input);
    PRISM_LOGI("Runtime context updated: %s (%s)",
               prism::toString(assessment.compatibility),
               assessment.reason.c_str());
    const std::string status = prism::getGlobalBridge().getStatusJson();
    return env->NewStringUTF(status.c_str());
}

}  // extern "C"

#endif  // __ANDROID__
