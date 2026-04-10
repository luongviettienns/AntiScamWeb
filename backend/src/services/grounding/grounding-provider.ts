import type { PromptProfile, GroundingMetadata, RetrievedEvidenceItem } from "../../modules/analysis/analysis.types.js";

export type GroundingRequest = {
  conversationId?: string;
  content: string;
  mode: "PROMPT_ONLY" | "RAG" | "RAG_CONTEXT" | "RESEARCH";
  conversationSummary?: string | null;
  activeTopic?: string | null;
  promptProfile?: PromptProfile;
  adaptationReasons?: string[];
  retrievedEvidence?: RetrievedEvidenceItem[];
};

export interface GroundingProvider {
  readonly name: "serper" | "google_native";
  readonly isConfigured: boolean;
  search(request: GroundingRequest): Promise<GroundingMetadata>;
}
