import { AppError } from "../../utils/app-error.js";
import { MessageRepository } from "../messages/message.repository.js";
import { AnalysisService } from "./analysis.service.js";
import { ContextService } from "./context.service.js";
import { PromptService } from "./prompt.service.js";
import { ScamReportRepository } from "../scam-reports/scam-report.repository.js";
import { extractPhoneCandidates } from "../../utils/phone.js";
import type { RetrievalSnapshot } from "./analysis.types.js";

function shouldReferenceApprovedPhone(content: string, phoneCandidates: string[]) {
  if (phoneCandidates.length !== 1) {
    return false;
  }

  const normalizedContent = content.trim().toLowerCase();
  return [
    "lua dao",
    "lừa đảo",
    "co lua dao khong",
    "có lừa đảo không",
    "co phai lua dao khong",
    "phai lua dao khong",
    "co an toan khong",
    "an toan khong",
    "nguy hiem khong",
    "co uy tin khong",
    "sdt",
    "số điện thoại",
    "so dien thoai",
  ].some((marker) => normalizedContent.includes(marker));
}

function createApprovedPhoneRetrievalSnapshot(approvedPhone: {
  displayPhoneNumber: string;
  normalizedPhone: string;
  primaryScamTactic: string;
  moderationSummary: string | null;
}): RetrievalSnapshot {
  const excerpt = approvedPhone.moderationSummary
    ? `${approvedPhone.primaryScamTactic}. ${approvedPhone.moderationSummary}`
    : approvedPhone.primaryScamTactic;

  return {
    searchTerms: [approvedPhone.displayPhoneNumber, approvedPhone.normalizedPhone],
    retrievedChunks: [],
    retrievedEvidence: [
      {
        title: "Approved scam phone registry",
        category: "internal_registry",
        sourceName: "Admin review",
        sourceUrl: null,
        trustScore: 1,
        finalTrustScore: 1,
        trustReasons: ["Exact match in approved scam phone registry"],
        excerpt,
      },
    ],
    queryText: approvedPhone.normalizedPhone,
    topK: 1,
    cacheHit: false,
  };
}

function mergeApprovedPhoneEvidence(retrieval: RetrievalSnapshot, approvedPhone: {
  displayPhoneNumber: string;
  normalizedPhone: string;
  primaryScamTactic: string;
  moderationSummary: string | null;
}) {
  const approvedSnapshot = createApprovedPhoneRetrievalSnapshot(approvedPhone);

  return {
    ...retrieval,
    searchTerms: Array.from(new Set([...approvedSnapshot.searchTerms, ...retrieval.searchTerms])),
    queryText: approvedSnapshot.queryText || retrieval.queryText,
    topK: Math.max(retrieval.topK, approvedSnapshot.topK),
    retrievedEvidence: [
      ...approvedSnapshot.retrievedEvidence,
      ...retrieval.retrievedEvidence,
    ],
  } satisfies RetrievalSnapshot;
}

export class AnalysisPreviewService {
  constructor(
    private readonly repository: MessageRepository,
    private readonly contextService: ContextService,
    private readonly promptService: PromptService,
    private readonly analysisService: AnalysisService,
    private readonly scamReportRepository: ScamReportRepository,
  ) {}

  async preview(
    userId: string | null,
    payload: { content: string; mode: "auto" | "prompt_only" | "rag" | "rag_context" | "research"; conversationId?: string },
  ) {
    if (payload.conversationId && !userId) {
      throw new AppError(401, "UNAUTHORIZED", "Conversation preview requires login");
    }

    const conversation = payload.conversationId && userId
      ? await this.repository.findConversationForUser(payload.conversationId, userId)
      : null;

    if (payload.conversationId && userId && !conversation) {
      throw new AppError(404, "NOT_FOUND", "Conversation not found");
    }

    const resolvedMode = payload.mode === "auto"
      ? (conversation ? "rag_context" : "rag")
      : payload.mode;

    const context = conversation
      ? await this.contextService.load(conversation.id, resolvedMode)
      : {
          recentMessages: [],
          latestAnalysisSummary: null,
        };

    const baseRetrieval = await this.promptService.prepareRetrieval({
      conversationId: conversation?.id ?? "preview",
      messageId: "preview",
      content: payload.content,
      mode: resolvedMode,
      conversationSummary: conversation?.summary ?? null,
      activeTopic: conversation?.activeTopic ?? null,
    });

    const phoneCandidates = extractPhoneCandidates(payload.content);
    const approvedPhone = shouldReferenceApprovedPhone(payload.content, phoneCandidates)
      ? await this.scamReportRepository.findApprovedPhoneByNormalized(phoneCandidates[0])
      : null;

    const retrieval = approvedPhone
      ? mergeApprovedPhoneEvidence(baseRetrieval, approvedPhone)
      : baseRetrieval;

    return this.analysisService.preview({
      content: payload.content,
      mode: payload.mode === "auto" ? resolvedMode : payload.mode,
      conversationSummary: conversation?.summary ?? null,
      activeTopic: conversation?.activeTopic ?? null,
      context,
      retrieval,
    });
  }
}
