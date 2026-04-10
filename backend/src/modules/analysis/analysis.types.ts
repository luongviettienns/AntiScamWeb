import type { RetrievedChunk } from "../messages/message.repository.js";

export type ChatRequestMode = "auto" | "prompt_only" | "rag" | "rag_context" | "research";
export type ChatMessageSender = "USER" | "ASSISTANT";
export type AnalysisMode = "PROMPT_ONLY" | "RAG" | "RAG_CONTEXT" | "RESEARCH";
export type PromptInteractionType = "small_talk" | "suspicious_check" | "follow_up" | "ambiguous_case";
export type PromptRiskPosture = "conservative" | "balanced" | "urgent";
export type PromptEvidencePolicy = "strict" | "normal" | "fallback";
export type PromptResponseDepth = "brief" | "standard" | "detailed";

export type GroundingSourceType = "OFFICIAL" | "NEWS" | "COMMUNITY";
export type GroundingProviderName = "serper" | "google_native";

export type GroundingSource = {
  title: string;
  sourceName: string | null;
  sourceUrl: string | null;
  excerpt: string;
  trustScore: number | null;
  sourceType: GroundingSourceType;
  searchQuery: string | null;
  grounded: boolean;
};

export type GroundingMetadata = {
  used: boolean;
  provider: GroundingProviderName | null;
  searchQueries: string[];
  sources: GroundingSource[];
};

export type RetrievalMethod = "lexical" | "semantic" | "hybrid" | "exact";

export type RetrievedEvidenceItem = {
  title: string;
  category: string;
  sourceName?: string | null;
  sourceUrl?: string | null;
  trustScore?: number | null;
  finalTrustScore?: number | null;
  trustReasons?: string[];
  excerpt: string;
  retrievalMethod?: RetrievalMethod;
  lexicalScore?: number | null;
  semanticScore?: number | null;
  rerankScore?: number | null;
  matchedTerms?: string[];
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
  strategy?: RetrievalMethod;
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

export type AnalysisExplanation = {
  userExplanation: string;
  internalExplanation: string;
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
  if (mode === "research") return "RESEARCH";
  return "PROMPT_ONLY";
}

export function isChatMessageSender(senderType: string): senderType is ChatMessageSender {
  return senderType === "USER" || senderType === "ASSISTANT";
}
