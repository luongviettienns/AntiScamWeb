import { AppError } from "../../utils/app-error.js";
import { buildConversationTerms } from "../retrieval/retrieval-strategy.js";
import { isLikelySmallTalk } from "../messages/message.analysis.js";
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

function resolvePreviewAutoMode(params: {
  content: string;
  conversationSummary?: string | null;
  activeTopic?: string | null;
  hasApprovedPhone: boolean;
}) {
  if (params.hasApprovedPhone) {
    return "prompt_only" as const;
  }

  if (isLikelySmallTalk(params.content)) {
    return "prompt_only" as const;
  }

  const searchTerms = buildConversationTerms({
    content: params.content,
    activeTopic: params.activeTopic,
    summary: params.conversationSummary ?? null,
  });

  if (searchTerms.length === 0) {
    return "prompt_only" as const;
  }

  return "research" as const;
}

function createApprovedPhoneAnalysis(approvedPhone: {
  displayPhoneNumber: string;
  primaryScamTactic: string;
  moderationSummary: string | null;
}) {
  const detailLine = approvedPhone.moderationSummary
    ? `Chi tiết ghi nhận: ${approvedPhone.moderationSummary}`
    : "Chưa có ghi chú bổ sung ngoài thủ đoạn đã được duyệt.";

  return {
    assistantContent: [
      `Số ${approvedPhone.displayPhoneNumber} đã xuất hiện trong dữ liệu nội bộ được quản trị viên duyệt là số có dấu hiệu lừa đảo.`,
      `Thủ đoạn ghi nhận: ${approvedPhone.primaryScamTactic}.`,
      detailLine,
      "Khuyến nghị: không gọi lại, không chuyển tiền, không cung cấp OTP và nên chặn số này.",
    ].join(" "),
    summary: `Đã đối chiếu với danh sách nội bộ và xác định ${approvedPhone.displayPhoneNumber} là số có dấu hiệu lừa đảo.`,
    riskLevel: "HIGH" as const,
    riskScore: 95,
    analysisConfidence: 0.98,
    confidenceNote: "Kết quả dựa trên exact match trong dữ liệu nội bộ đã được admin duyệt.",
    userExplanation: "Kết quả dựa trên exact match trong dữ liệu nội bộ đã được admin duyệt.",
    internalExplanation: "provider=internal | mode=approved_phone_lookup | evidenceStrength=strong | analysisTrustScore=0.98 | usedGrounding=false",
    trustAssessment: {
      evidenceStrength: "strong" as const,
      analysisTrustScore: 0.98,
      trustExplanation: "Exact match trong danh sách số điện thoại lừa đảo đã được admin duyệt.",
    },
    fallbackReason: null,
    suspiciousSigns: [approvedPhone.primaryScamTactic],
    evidence: [
      {
        title: "Approved scam phone registry",
        excerpt: approvedPhone.moderationSummary ?? approvedPhone.primaryScamTactic,
        sourceType: "internal_registry",
        sourceUrl: null,
        trustScore: 1,
      },
    ],
    recommendations: [
      "Không liên hệ lại hoặc làm theo yêu cầu từ số này.",
      "Không chuyển tiền hoặc cung cấp OTP, mật khẩu, mã xác minh.",
      "Chặn số điện thoại và cảnh báo người thân nếu cần.",
    ],
    followUpQuestions: [
      "Bạn có thêm tin nhắn, đường link hoặc ảnh chụp màn hình liên quan tới số này không?",
    ],
  };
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

    const phoneCandidates = extractPhoneCandidates(payload.content);
    const approvedPhone = shouldReferenceApprovedPhone(payload.content, phoneCandidates)
      ? await this.scamReportRepository.findApprovedPhoneByNormalized(phoneCandidates[0])
      : null;

    const resolvedMode = payload.mode === "auto"
      ? resolvePreviewAutoMode({
          content: payload.content,
          conversationSummary: conversation?.summary ?? null,
          activeTopic: conversation?.activeTopic ?? null,
          hasApprovedPhone: Boolean(approvedPhone),
        })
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

    const retrieval = approvedPhone
      ? mergeApprovedPhoneEvidence(baseRetrieval, approvedPhone)
      : baseRetrieval;

    const previewResult = await this.analysisService.preview({
      content: payload.content,
      mode: payload.mode === "auto" ? resolvedMode : payload.mode,
      conversationSummary: conversation?.summary ?? null,
      activeTopic: conversation?.activeTopic ?? null,
      context,
      retrieval,
    });

    if (approvedPhone && previewResult.analysis.riskLevel === "LOW" && previewResult.analysis.evidence.length === 0) {
      return {
        ...previewResult,
        analysis: createApprovedPhoneAnalysis(approvedPhone),
        usage: {
          ...previewResult.usage,
          retrievalCount: Math.max(previewResult.usage?.retrievalCount ?? 0, 1),
        },
      };
    }

    return previewResult;
  }
}
