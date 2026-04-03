import type { RetrievedChunk } from "../messages/message.repository.js";

export type ChatRequestMode = "prompt_only" | "rag" | "rag_context";
export type ChatMessageSender = "USER" | "ASSISTANT";
export type AnalysisMode = "PROMPT_ONLY" | "RAG" | "RAG_CONTEXT";
export type PromptInteractionType = "small_talk" | "suspicious_check" | "follow_up" | "ambiguous_case";
export type PromptRiskPosture = "conservative" | "balanced" | "urgent";
export type PromptEvidencePolicy = "strict" | "normal" | "fallback";
export type PromptResponseDepth = "brief" | "standard" | "detailed";

export type RetrievedEvidenceItem = {
  title: string;
  category: string;
  sourceName?: string | null;
  sourceUrl?: string | null;
  trustScore?: number | null;
  finalTrustScore?: number | null;
  trustReasons?: string[];
  excerpt: string;
};

export type ContextSnapshot = {
  recentMessages: Array<{
    senderType: string;
    content: string;
  }>;
  latestAnalysisSummary: string | null;
};

export type RetrievalSnapshot = {
  searchTerms: string[];
  retrievedChunks: RetrievedChunk[];
  retrievedEvidence: RetrievedEvidenceItem[];
  queryText: string;
  topK: number;
  cacheHit: boolean;
};

export type PromptProfile = {
  interactionType: PromptInteractionType;
  riskPosture: PromptRiskPosture;
  evidencePolicy: PromptEvidencePolicy;
  responseDepth: PromptResponseDepth;
};

export type PromptDecision = {
  profile: PromptProfile;
  adaptationReasons: string[];
};

export type TrustAssessment = {
  evidenceStrength: "weak" | "moderate" | "strong";
  analysisTrustScore: number;
  trustExplanation: string;
};

export type GeminiFallbackReason =
  | "provider_timeout"
  | "provider_unavailable"
  | "invalid_json"
  | "unknown_provider_error"
  | null;

export function toAnalysisMode(mode: ChatRequestMode): AnalysisMode {
  if (mode === "rag") return "RAG";
  if (mode === "rag_context") return "RAG_CONTEXT";
  return "PROMPT_ONLY";
}

export function isChatMessageSender(senderType: string): senderType is ChatMessageSender {
  return senderType === "USER" || senderType === "ASSISTANT";
}
