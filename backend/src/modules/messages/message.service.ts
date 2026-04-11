import { logger } from "../../config/logger.js";
import { AppError } from "../../utils/app-error.js";
import { AnalysisService } from "../analysis/analysis.service.js";
import { ContextService } from "../analysis/context.service.js";
import { PromptService } from "../analysis/prompt.service.js";
import {
  toAnalysisMode,
  type ChatRequestMode,
  type GroundingMetadata,
  type GroundingProviderName,
  type RetrievalSnapshot,
} from "../analysis/analysis.types.js";
import { buildConversationTerms } from "../retrieval/retrieval-strategy.js";
import { MessageRepository } from "./message.repository.js";
import { GeminiService } from "../../services/gemini.service.js";
import { classifyInputType, extractPhoneCandidates } from "../../utils/phone.js";
import { ScamReportRepository } from "../scam-reports/scam-report.repository.js";
import { isLikelySmallTalk } from "./message.analysis.js";

function createPersistedAnalysisPayload(analysis: {
  summary: string;
  riskLevel: "LOW" | "MEDIUM" | "HIGH";
  riskScore: number;
  analysisConfidence?: number;
  confidenceNote: string;
  userExplanation?: string;
  internalExplanation?: string;
  suspiciousSigns: string[];
  evidence: object[];
  recommendations: string[];
  followUpQuestions: string[];
}) {
  if (analysis.riskLevel !== "LOW") {
    return analysis;
  }

  return {
    ...analysis,
    confidenceNote: analysis.userExplanation ?? analysis.confidenceNote,
    suspiciousSigns: [],
    recommendations: [],
    followUpQuestions: [],
  };
}

function createEmptyGroundingMetadata(): GroundingMetadata {
  return {
    used: false,
    provider: null,
    searchQueries: [],
    sources: [],
  };
}

function extractGroundingMetadata(evidence: object[], providerName?: string | null): GroundingMetadata {
  const sources = evidence.filter((item): item is GroundingMetadata["sources"][number] => {
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      return false;
    }

    return (
      "title" in item &&
      ("grounded" in item || "sourceType" in item || "sourceUrl" in item)
    );
  }).map((item) => ({
    title: typeof item.title === "string" ? item.title : "Nguồn web",
    sourceName: "sourceName" in item && typeof item.sourceName === "string" ? item.sourceName : null,
    sourceUrl: "sourceUrl" in item && typeof item.sourceUrl === "string" ? item.sourceUrl : null,
    excerpt: "excerpt" in item && typeof item.excerpt === "string" ? item.excerpt : "",
    trustScore: "trustScore" in item && typeof item.trustScore === "number" ? item.trustScore : null,
    sourceType: "sourceType" in item && typeof item.sourceType === "string" ? item.sourceType : "COMMUNITY",
    searchQuery: "searchQuery" in item && typeof item.searchQuery === "string" ? item.searchQuery : null,
    grounded: "grounded" in item ? Boolean(item.grounded) : true,
  }));

  const provider =
    sources.length > 0 && providerName === "google"
      ? ("serper" as GroundingProviderName)
      : null;

  return {
    used: sources.length > 0,
    provider,
    searchQueries: Array.from(
      new Set(
        sources
          .map((source) => source.searchQuery)
          .filter((value): value is string => typeof value === "string" && value.length > 0),
      ),
    ),
    sources,
  };
}

export function shouldUseLightweightMode(params: {
  requestedMode: ChatRequestMode;
  content: string;
  conversationSummary?: string | null;
  activeTopic?: string | null;
}) {
  if (params.requestedMode !== "rag_context") {
    return false;
  }

  const normalizedContent = params.content.trim().toLowerCase();
  const shortMessage = normalizedContent.length <= 140;
  const followUpMarkers = [
    "link",
    "otp",
    "stk",
    "số tài khoản",
    "so tai khoan",
    "sdt",
    "số điện thoại",
    "so dien thoai",
    "ảnh",
    "anh",
    "screenshot",
    "chụp màn hình",
    "chup man hinh",
    "mã",
    "ma",
    "code",
    "vậy",
    "theo đó",
    "tiếp theo",
    "trường hợp này",
    "như trên",
  ];
  const looksLikeFollowUp = followUpMarkers.some((marker) => normalizedContent.includes(marker));

  return shortMessage && !looksLikeFollowUp && !params.activeTopic && !params.conversationSummary;
}

export function shouldUpgradeToContextMode(params: {
  requestedMode: ChatRequestMode;
  content: string;
  conversationSummary?: string | null;
  activeTopic?: string | null;
  recentMessages: Array<{ senderType: string; content: string }>;
}) {
  if (params.requestedMode !== "rag") {
    return false;
  }

  if (!params.conversationSummary && !params.activeTopic && params.recentMessages.length < 3) {
    return false;
  }

  const normalizedContent = params.content.trim().toLowerCase();
  const shortMessage = normalizedContent.length <= 180;
  const followUpMarkers = [
    "vậy",
    "theo đó",
    "như trên",
    "ở trên",
    "tiếp theo",
    "trường hợp này",
    "trường hợp đó",
    "còn nếu",
    "nếu vậy",
    "thế thì",
    "điều này",
    "đây là",
    "link đó",
    "số đó",
    "sdt đó",
    "số này",
    "nó",
    "vụ này",
    "case này",
    "đoạn đó",
    "tin nhắn đó",
  ];

  const questionOnlyFollowUp = /^(vậy|thế|thế giờ|còn nếu|nếu vậy|giờ thì)/.test(normalizedContent);
  const hasMarker = followUpMarkers.some((marker) => normalizedContent.includes(marker));

  return hasMarker || (shortMessage && (Boolean(params.activeTopic) || Boolean(params.conversationSummary) || params.recentMessages.length >= 4)) || questionOnlyFollowUp;
}

export function resolveRequestedMode(params: {
  requestedMode: ChatRequestMode;
  content: string;
  conversationSummary?: string | null;
  activeTopic?: string | null;
  recentMessages: Array<{ senderType: string; content: string }>;
}) {
  if (params.requestedMode === "research" || params.requestedMode === "prompt_only" || params.requestedMode === "rag" || params.requestedMode === "rag_context") {
    return params.requestedMode;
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

  if (shouldUpgradeToContextMode({
    ...params,
    requestedMode: "rag",
  })) {
    return "research" as const;
  }

  return "research" as const;
}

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
    confidenceNote: "Kết quả dựa trên exact match trong dữ liệu nội bộ đã được admin duyệt.",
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
    activeTopic: "approved_scam_phone",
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

function shouldFallbackToApprovedPhoneAnalysis(params: {
  approvedPhone: {
    displayPhoneNumber: string;
    primaryScamTactic: string;
    moderationSummary: string | null;
  } | null;
  analysis: {
    riskLevel: "LOW" | "MEDIUM" | "HIGH";
    evidence: object[];
  };
  providerName?: string | null;
}) {
  if (!params.approvedPhone) {
    return false;
  }

  if (params.providerName === "internal") {
    return true;
  }

  return params.analysis.riskLevel === "LOW" || params.analysis.evidence.length === 0;
}

export class MessageService {
  private readonly contextService: ContextService;
  private readonly promptService: PromptService;
  private readonly analysisService: AnalysisService;

  constructor(
    private readonly repository: MessageRepository,
    private readonly geminiService: GeminiService,
    private readonly scamReportRepository: ScamReportRepository,
  ) {
    this.contextService = new ContextService(repository);
    this.promptService = new PromptService(repository);
    this.analysisService = new AnalysisService(geminiService);
  }

  async createMessage(
    userId: string,
    conversationId: string,
    payload: { content: string; mode: ChatRequestMode; attachments: object[] },
  ) {
    let step = "find_conversation";
    let userMessageId: string | null = null;
    let userMessageOrder: number | null = null;
    let requestedMode: ChatRequestMode = payload.mode;
    let retrievalCount = 0;
    let providerName = "internal";

    try {
      const conversation = await this.repository.findConversationForUser(conversationId, userId);

      if (!conversation) {
        throw new AppError(404, "NOT_FOUND", "Conversation not found");
      }

      step = "create_user_message";
      const inputType = classifyInputType(payload.content);
      const createUserMessageResult = await this.repository.createUserMessageWithRetry({
        conversationId,
        content: payload.content,
        attachments: payload.attachments,
        inputType,
      });
      const userMessage = createUserMessageResult.message;
      userMessageId = userMessage.id;
      userMessageOrder = createUserMessageResult.messageOrder;

      requestedMode = payload.mode;

      step = "resolve_approved_phone";
      const phoneCandidates = extractPhoneCandidates(payload.content);
      const approvedPhone = shouldReferenceApprovedPhone(payload.content, phoneCandidates)
        ? await this.scamReportRepository.findApprovedPhoneByNormalized(phoneCandidates[0])
        : null;

      step = "load_context";
      const initialContextMode: ChatRequestMode = payload.mode === "auto" ? "rag_context" : requestedMode;
      const initialContext = await this.contextService.load(conversationId, initialContextMode);

      requestedMode = resolveRequestedMode({
        requestedMode: payload.mode,
        content: payload.content,
        conversationSummary: conversation.summary,
        activeTopic: conversation.activeTopic,
        recentMessages: initialContext.recentMessages,
      });

      const context = requestedMode === initialContextMode
        ? initialContext
        : await this.contextService.load(conversationId, requestedMode);

      step = "prepare_retrieval";
      const baseRetrieval = await this.promptService.prepareRetrieval({
        conversationId,
        messageId: userMessage.id,
        content: payload.content,
        mode: requestedMode,
        conversationSummary: conversation.summary,
        activeTopic: conversation.activeTopic,
      });

      const retrieval = approvedPhone
        ? mergeApprovedPhoneEvidence(baseRetrieval, approvedPhone)
        : baseRetrieval;
      retrievalCount = retrieval.retrievedEvidence.length;

      step = "analyze";
      let analysisResult = await this.analysisService.analyze({
        content: payload.content,
        mode: requestedMode,
        conversationSummary: conversation.summary,
        activeTopic: conversation.activeTopic,
        context,
        retrieval,
      });
      providerName = analysisResult.providerName;

      if (approvedPhone && shouldFallbackToApprovedPhoneAnalysis({
        approvedPhone,
        analysis: analysisResult.analysis,
        providerName: analysisResult.providerName,
      })) {
        const fallbackAnalysis = createApprovedPhoneAnalysis(approvedPhone);
        analysisResult = {
          ...analysisResult,
          analysis: fallbackAnalysis,
          effectiveMode: "prompt_only",
          modelName: "approved-phone-match-v1",
          providerName: "internal",
          grounding: createEmptyGroundingMetadata(),
          latencyMs: analysisResult.latencyMs,
        };
        providerName = analysisResult.providerName;
      }

      const { analysis, effectiveMode, modelName, latencyMs, grounding = createEmptyGroundingMetadata() } = analysisResult;
      const persistedAnalysis = createPersistedAnalysisPayload(analysis);

      step = "persist_analysis_bundle";
      const persistResult = await this.repository.persistAnalysisBundle({
        conversationId,
        assistantContent: analysis.assistantContent,
        userMessageId: userMessage.id,
        assistantMessageOrder: (userMessageOrder ?? 0) + 1,
        mode: toAnalysisMode(effectiveMode),
        riskLevel: persistedAnalysis.riskLevel,
        riskScore: persistedAnalysis.riskScore,
        analysisConfidence: persistedAnalysis.analysisConfidence ?? null,
        confidenceNote: persistedAnalysis.confidenceNote,
        userExplanation: persistedAnalysis.userExplanation ?? persistedAnalysis.confidenceNote,
        internalExplanation: persistedAnalysis.internalExplanation ?? null,
        summary: persistedAnalysis.summary,
        suspiciousSigns: persistedAnalysis.suspiciousSigns,
        evidence: persistedAnalysis.evidence,
        recommendations: persistedAnalysis.recommendations,
        followUpQuestions: persistedAnalysis.followUpQuestions,
        providerName,
        modelName,
        retrievalCount,
        latencyMs,
        activeTopic: analysis.activeTopic,
      });

      if (persistResult.assistantMessageOrder !== (userMessageOrder ?? 0) + 1) {
        logger.warn(
          {
            conversationId,
            userId,
            userMessageId,
            userMessageOrder,
            assistantMessageOrder: persistResult.assistantMessageOrder,
          },
          "Assistant message order adjusted to avoid conflict",
        );
      }

      logger.info(
        {
          conversationId,
          userId,
          userMessageId: userMessage.id,
          assistantMessageId: persistResult.assistantMessage.id,
          analysisId: persistResult.analysisResult.id,
          requestedMode,
          effectiveMode,
          providerName,
          retrievalCount,
          riskLevel: analysis.riskLevel,
          riskScore: analysis.riskScore,
          analysisConfidence: analysis.analysisConfidence ?? analysisResult.trustAssessment.analysisTrustScore,
          fallbackReason: analysisResult.fallbackReason,
          retrievalStrategy: retrieval.strategy ?? null,
          groundingUsed: grounding.used,
          groundingSourceCount: grounding.sources.length,
        },
        "Message analysis persisted",
      );

      return {
        messageId: userMessage.id,
        assistantMessageId: persistResult.assistantMessage.id,
        analysisId: persistResult.analysisResult.id,
        analysis: {
          summary: analysis.summary,
          riskLevel: analysis.riskLevel,
          riskScore: analysis.riskScore,
          analysisConfidence: analysis.analysisConfidence ?? analysisResult.trustAssessment.analysisTrustScore,
          confidenceNote: analysis.confidenceNote,
          userExplanation: analysis.userExplanation ?? analysis.confidenceNote,
          internalExplanation: analysis.internalExplanation ?? null,
          suspiciousSigns: analysis.suspiciousSigns,
          evidence: analysis.evidence,
          recommendations: analysis.recommendations,
          followUpQuestions: analysis.followUpQuestions,
        },
        usage: {
          retrievalCount,
          model: modelName,
          latencyMs: persistResult.analysisResult.latencyMs,
          grounding,
        },
      };
    } catch (error) {
      logger.error(
        {
          err: error,
          step,
          conversationId,
          userId,
          userMessageId,
          userMessageOrder,
          requestedMode,
          retrievalCount,
          providerName,
          contentLength: payload.content.length,
          attachmentCount: payload.attachments.length,
        },
        "Create message failed",
      );
      throw error;
    }
  }

  async listMessages(
    userId: string,
    conversationId: string,
    query: {
      cursor?: string;
      limit: number;
    },
  ) {
    const conversation = await this.repository.findConversationForUser(conversationId, userId);

    if (!conversation) {
      throw new AppError(404, "NOT_FOUND", "Conversation not found");
    }

    const messages = await this.repository.findMessagesByConversation(conversationId, query);
    const hasMore = messages.length > query.limit;
    const visibleMessages = hasMore ? messages.slice(0, query.limit) : messages;
    const nextCursor = hasMore ? visibleMessages[visibleMessages.length - 1]?.id ?? null : null;

    return {
      items: visibleMessages.map((message) => ({
        id: message.id,
        senderType: message.senderType,
        content: message.content,
        analysis:
          message.senderType === "ASSISTANT" && message.assistantAnalyses[0]
              ? {
                  summary: message.assistantAnalyses[0].summary,
                  riskLevel: message.assistantAnalyses[0].riskLevel,
                  riskScore: message.assistantAnalyses[0].riskScore,
                  analysisConfidence:
                    typeof message.assistantAnalyses[0].analysisConfidence === "number"
                      ? message.assistantAnalyses[0].analysisConfidence
                      : typeof message.assistantAnalyses[0].riskScore === "number"
                        ? Number((Math.min(1, Math.max(0.35, message.assistantAnalyses[0].riskScore / 100)) * 100).toFixed(0)) / 100
                        : 0.5,
                  confidenceNote: message.assistantAnalyses[0].confidenceNote,
                  userExplanation:
                    typeof message.assistantAnalyses[0].userExplanation === "string"
                      ? message.assistantAnalyses[0].userExplanation
                      : message.assistantAnalyses[0].confidenceNote,
                  internalExplanation:
                    typeof message.assistantAnalyses[0].internalExplanation === "string"
                      ? message.assistantAnalyses[0].internalExplanation
                      : null,
                  suspiciousSigns: Array.isArray(message.assistantAnalyses[0].suspiciousSigns)
                    ? (message.assistantAnalyses[0].suspiciousSigns as string[])
                    : [],
                  evidence: Array.isArray(message.assistantAnalyses[0].evidence)
                    ? (message.assistantAnalyses[0].evidence as object[])
                    : [],
                  recommendations: Array.isArray(message.assistantAnalyses[0].recommendations)
                    ? (message.assistantAnalyses[0].recommendations as string[])
                    : [],
                  followUpQuestions: Array.isArray(message.assistantAnalyses[0].followUpQuestions)
                    ? (message.assistantAnalyses[0].followUpQuestions as string[])
                    : [],
                }
            : undefined,
        usage:
          message.senderType === "ASSISTANT" && message.assistantAnalyses[0]
            ? {
                retrievalCount: message.assistantAnalyses[0].retrievalCount,
                model: message.assistantAnalyses[0].modelName,
                latencyMs: message.assistantAnalyses[0].latencyMs,
                grounding: extractGroundingMetadata(
                  Array.isArray(message.assistantAnalyses[0].evidence)
                    ? (message.assistantAnalyses[0].evidence as object[])
                    : [],
                  message.assistantAnalyses[0].providerName,
                ),
              }
            : undefined,
        createdAt: message.createdAt,
      })),
      pagination: {
        cursor: nextCursor,
        hasMore,
      },
    };
  }
}
