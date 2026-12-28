#pragma once

#include "PrismTypes.hpp"

namespace prism {

/**
 * Detects whether a legitimate, verified native Bedrock camera runtime is present
 * and whether separate-instance isolation guarantees have been satisfied.
 *
 * Fails closed whenever compatibility, ABI, isolation, or backend availability
 * cannot be verified. Never silently approves official com.mojang.minecraftpe
 * as a fallback instance.
 */
class PrismRuntimeDetector {
public:
    PrismRuntimeDetector() = default;

    /** Evaluates runtime and instance safety constraints. */
    RuntimeAssessment evaluate(const RuntimeProbeInput& input) const;

    /** Returns true only if the given ABI matches PRISM's native target (arm64-v8a). */
    static bool isSupportedAbi(const std::string& abi);

    /**
     * Returns true only for explicitly audited and verified Bedrock build + backend pairs.
     * Ships empty intentionally because no verified, legally licensed public-server native
     * Android camera hook exists yet.
     */
    static bool isVerifiedBedrockBuild(const std::string& versionName,
                                       const std::string& backendIdentifier);
};

}  // namespace prism
