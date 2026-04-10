import type { GroundingProvider, GroundingRequest } from "./grounding-provider.js";
import { createEmptyGroundingMetadata } from "./grounding-utils.js";

export class NoopGroundingProvider implements GroundingProvider {
  readonly name = "serper" as const;

  get isConfigured() {
    return false;
  }

  async search(_request: GroundingRequest) {
    return createEmptyGroundingMetadata();
  }
}
