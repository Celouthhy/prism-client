#include "PrismRuntimeDetector.hpp"

#include <algorithm>
#include <cctype>

namespace prism {

namespace {
std::string toLower(std::string value) {
    std::transform(value.begin(), value.end(), value.begin(), [](unsigned char c) {
        return static_cast<char>(std::tolower(c));
    });
    return value;
}
}  // namespace

bool PrismRuntimeDetector::isSupportedAbi(const std::string& abi) {
    return toLower(abi) == "arm64-v8a";
}

bool PrismRuntimeDetector::isVerifiedBedrockBuild(const std::string& /*versionName*/,
                                                  const std::string& /*backendIdentifier*/) {
    // Intentionally fail closed: no audited, licensed, verified native Android camera FOV
    // backend is bundled in this build, and no unverified libminecraftpe.so offsets are assumed.
    return false;
}

RuntimeAssessment PrismRuntimeDetector::evaluate(const RuntimeProbeInput& input) const {
    RuntimeAssessment result;
    result.detectedAbi = input.abi;
    result.detectedVersion = input.bedrockVersion;
    result.allowNativeInitialization = false;

    if (input.officialFallbackAttempted) {
        result.compatibility = RuntimeCompatibility::InstanceNotIsolated;
        result.reason = "Refusing fallback to official com.mojang.minecraftpe instance.";
        return result;
    }

    if (!input.abi.empty() && !isSupportedAbi(input.abi)) {
        result.compatibility = RuntimeCompatibility::UnsupportedAbi;
        result.reason = "Unsupported ABI. Native PRISM loader targets arm64-v8a only.";
        return result;
    }

    if (!input.separateInstanceVerified) {
        result.compatibility = RuntimeCompatibility::InstanceNotIsolated;
        result.reason =
            "Target instance isolation is not verified. Native runtime initialization stays disabled.";
        return result;
    }

    if (input.targetPackage.empty() || input.bedrockVersion.empty()) {
        result.compatibility = RuntimeCompatibility::Unknown;
        result.reason = "Bedrock package or version is unknown; failing closed.";
        return result;
    }

    if (!input.externalBackendPresent) {
        result.compatibility = RuntimeCompatibility::NoVerifiedBackend;
        result.reason =
            "No verified native Bedrock camera backend is present (NO_FOV_HOOK).";
        return result;
    }

    if (!isVerifiedBedrockBuild(input.bedrockVersion, input.backendIdentifier)) {
        result.compatibility = RuntimeCompatibility::UnsupportedBedrockBuild;
        result.reason =
            "Bedrock build '" + input.bedrockVersion +
            "' has no verified, compatible camera backend adapter.";
        return result;
    }

    result.compatibility = RuntimeCompatibility::Verified;
    result.allowNativeInitialization = true;
    result.reason = "Verified isolated Bedrock runtime and camera backend detected.";
    return result;
}

}  // namespace prism
