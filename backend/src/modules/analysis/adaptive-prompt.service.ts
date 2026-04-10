import type { ContextSnapshot, PromptDecision, PromptProfile, RetrievalSnapshot } from "./analysis.types.js";

function normalizeText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function averageEvidenceTrust(retrieval: RetrievalSnapshot) {
  const values = retrieval.retrievedEvidence
    .map((item) => item.finalTrustScore ?? item.trustScore)
    .filter((value): value is number => typeof value === "number");

  if (values.length === 0) {
    return null;
  }

  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function hasFollowUpMarker(content: string) {
  const normalized = normalizeText(content);
  return [
    "vay",
    "vậy",
    "the thi",
    "thế thì",
    "neu vay",
    "nếu vậy",
    "còn nếu",
    "truong hop nay",
    "trường hợp này",
    "nhu tren",
    "như trên",
    "o tren",
    "ở trên",
    "link do",
    "link đó",
    "so do",
    "số đó",
    "tin nhan do",
    "tin nhắn đó",
    "doan do",
    "đoạn đó",
  ].some((marker) => normalized.includes(marker));
}

function hasDirectScamCheckIntent(content: string) {
  const normalized = normalizeText(content);
  return [
    "lua dao",
    "lừa đảo",
    "nguy hiem",
    "nguy hiểm",
    "co an toan khong",
    "có an toàn không",
    "co lua dao khong",
    "có lừa đảo không",
    "kiem tra",
    "kiểm tra",
    "xac minh",
    "xác minh",
    "otp",
    "chuyen tien",
    "chuyển tiền",
    "link",
    "website",
    "url",
    "sdt",
    "so dien thoai",
    "số điện thoại",
  ].some((marker) => normalized.includes(marker));
}

function countHighTrustEvidence(retrieval: RetrievalSnapshot) {
  return retrieval.retrievedEvidence.filter((item) => (item.finalTrustScore ?? item.trustScore ?? 0) >= 0.85).length;
}

function hasApprovedRegistryEvidence(retrieval: RetrievalSnapshot) {
  return retrieval.retrievedEvidence.some((item) => item.category === "internal_registry");
}

export class AdaptivePromptService {
  decide(params: {
    mode: "auto" | "prompt_only" | "rag" | "rag_context" | "research";
    isSmallTalk: boolean;
    content: string;
    activeTopic?: string | null;
    context: ContextSnapshot;
    retrieval: RetrievalSnapshot;
  }): PromptDecision {
    const profile: PromptProfile = {
      interactionType: "suspicious_check",
      riskPosture: "balanced",
      evidencePolicy: "normal",
      responseDepth: "standard",
    };
    const adaptationReasons: string[] = [];
    const averageTrust = averageEvidenceTrust(params.retrieval);
    const evidenceCount = params.retrieval.retrievedEvidence.length;
    const highTrustEvidenceCount = countHighTrustEvidence(params.retrieval);
    const hasFollowUpContext = Boolean(params.context.latestAnalysisSummary) || Boolean(params.activeTopic) || params.context.recentMessages.length >= 3;
    const followUpMarker = hasFollowUpMarker(params.content);
    const directScamCheckIntent = hasDirectScamCheckIntent(params.content);
    const approvedRegistryEvidence = hasApprovedRegistryEvidence(params.retrieval);

    if (params.isSmallTalk) {
      profile.interactionType = "small_talk";
      profile.riskPosture = "conservative";
      profile.evidencePolicy = "fallback";
      profile.responseDepth = "brief";
      adaptationReasons.push("Detected likely small talk, so prompt should stay conversational and avoid over-warning.");
    } else if ((hasFollowUpContext && followUpMarker) || (params.mode === "rag_context" && hasFollowUpContext)) {
      profile.interactionType = "follow_up";
      profile.responseDepth = "detailed";
      adaptationReasons.push("Detected follow-up context, so prompt should preserve conversation state and explain with continuity.");
    } else if (evidenceCount === 0) {
      profile.interactionType = "ambiguous_case";
      profile.evidencePolicy = "strict";
      profile.responseDepth = params.mode === "research" ? "detailed" : "standard";
      adaptationReasons.push("No retrieval evidence available, so prompt should emphasize uncertainty and ask clarifying questions.");
    }

    if (params.mode === "research") {
      profile.responseDepth = "detailed";
      profile.evidencePolicy = evidenceCount > 0 ? "normal" : "strict";
      adaptationReasons.push("Research mode should prefer richer explanations and explicit source-backed reasoning.");
    } else if (params.mode === "rag_context") {
      profile.responseDepth = "detailed";
      adaptationReasons.push("RAG context mode should use richer context and a more complete explanation.");
    } else if (params.mode === "prompt_only") {
      profile.responseDepth = params.isSmallTalk ? "brief" : "standard";
      adaptationReasons.push("Prompt-only mode should stay concise because no retrieval context is available.");
    }

    if (approvedRegistryEvidence) {
      profile.riskPosture = "urgent";
      profile.evidencePolicy = "normal";
      adaptationReasons.push("Approved internal registry evidence detected, so the response can give stronger safety guidance.");
    } else if ((averageTrust ?? 0) >= 0.85 && highTrustEvidenceCount > 0) {
      profile.riskPosture = "urgent";
      profile.evidencePolicy = "normal";
      adaptationReasons.push("High-trust evidence is available, so prompt can support stronger safety recommendations.");
    } else if ((averageTrust ?? 0) > 0 && (averageTrust ?? 0) < 0.6) {
      profile.riskPosture = "conservative";
      profile.evidencePolicy = "strict";
      adaptationReasons.push("Evidence trust is limited, so prompt should degrade confidence and avoid hard conclusions.");
    }

    if (directScamCheckIntent && profile.interactionType !== "small_talk") {
      profile.interactionType = hasFollowUpContext ? "follow_up" : "suspicious_check";
      adaptationReasons.push("Direct scam-check intent detected, so prompt should stay focused on verification and risk assessment.");
    }

    if (evidenceCount >= 4 && profile.responseDepth === "standard") {
      profile.responseDepth = "detailed";
      adaptationReasons.push("Multiple evidence items detected, so the response should explain findings in a bit more detail.");
    }

    if (params.activeTopic) {
      adaptationReasons.push(`Active topic detected: ${params.activeTopic}.`);
    }

    return {
      profile,
      adaptationReasons,
    };
  }
}
