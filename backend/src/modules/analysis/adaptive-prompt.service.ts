import type { ContextSnapshot, PromptDecision, PromptProfile, RetrievalSnapshot } from "./analysis.types.js";

function averageEvidenceTrust(retrieval: RetrievalSnapshot) {
  const values = retrieval.retrievedEvidence
    .map((item) => item.finalTrustScore ?? item.trustScore)
    .filter((value): value is number => typeof value === "number");

  if (values.length === 0) {
    return null;
  }

  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export class AdaptivePromptService {
  decide(params: {
    mode: "prompt_only" | "rag" | "rag_context";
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

    if (params.isSmallTalk) {
      profile.interactionType = "small_talk";
      profile.riskPosture = "conservative";
      profile.evidencePolicy = "fallback";
      profile.responseDepth = "brief";
      adaptationReasons.push("Detected likely small talk, so prompt should stay conversational and avoid over-warning.");
    } else if (params.context.latestAnalysisSummary && params.context.recentMessages.length >= 3) {
      profile.interactionType = "follow_up";
      adaptationReasons.push("Conversation has prior analysis and enough recent turns to treat this as a follow-up.");
    } else if (params.retrieval.retrievedEvidence.length === 0) {
      profile.interactionType = "ambiguous_case";
      profile.evidencePolicy = "strict";
      adaptationReasons.push("No retrieval evidence available, so prompt should emphasize uncertainty and follow-up questions.");
    }

    if (params.mode === "rag_context") {
      profile.responseDepth = "detailed";
      adaptationReasons.push("Using rag_context mode, so prompt can use deeper context and richer explanations.");
    }

    if ((averageTrust ?? 0) >= 0.85 && params.retrieval.retrievedEvidence.length > 0) {
      profile.riskPosture = "urgent";
      profile.evidencePolicy = "normal";
      adaptationReasons.push("Evidence trust is high, so prompt can support stronger safety recommendations.");
    } else if ((averageTrust ?? 0) > 0 && (averageTrust ?? 0) < 0.6) {
      profile.riskPosture = "conservative";
      profile.evidencePolicy = "strict";
      adaptationReasons.push("Evidence trust is limited, so prompt should degrade confidence and avoid hard conclusions.");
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
