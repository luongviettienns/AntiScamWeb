import { AppError } from "../../utils/app-error.js";
import { AnalysisService } from "../analysis/analysis.service.js";
import { ContextService } from "../analysis/context.service.js";
import { PromptService } from "../analysis/prompt.service.js";
import { toAnalysisMode, type ChatRequestMode } from "../analysis/analysis.types.js";
import { MessageRepository } from "./message.repository.js";
import { GeminiService } from "../../services/gemini.service.js";

function createPersistedAnalysisPayload(analysis: {
  summary: string;
  riskLevel: "LOW" | "MEDIUM" | "HIGH";
  riskScore: number;
  confidenceNote: string;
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
    confidenceNote: "",
    suspiciousSigns: [],
    evidence: [],
    recommendations: [],
    followUpQuestions: [],
  };
}

function shouldUseLightweightMode(params: {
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
  ];
  const looksLikeFollowUp = followUpMarkers.some((marker) => normalizedContent.includes(marker));

  return shortMessage && !looksLikeFollowUp && !params.activeTopic && !params.conversationSummary;
}

export class MessageService {
  private readonly contextService: ContextService;
  private readonly promptService: PromptService;
  private readonly analysisService: AnalysisService;

  constructor(
    private readonly repository: MessageRepository,
    private readonly geminiService: GeminiService,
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
    const conversation = await this.repository.findConversationForUser(conversationId, userId);

    if (!conversation) {
      throw new AppError(404, "NOT_FOUND", "Conversation not found");
    }

    const userMessageOrder = await this.repository.getNextMessageOrder(conversationId);
    const userMessage = await this.repository.createUserMessage({
      conversationId,
      content: payload.content,
      attachments: payload.attachments,
      messageOrder: userMessageOrder,
    });

    const requestedMode = shouldUseLightweightMode({
      requestedMode: payload.mode,
      content: payload.content,
      conversationSummary: conversation.summary,
      activeTopic: conversation.activeTopic,
    })
      ? "rag"
      : payload.mode;

    const context = await this.contextService.load(conversationId, requestedMode);
    const retrieval = await this.promptService.prepareRetrieval({
      conversationId,
      messageId: userMessage.id,
      content: payload.content,
      mode: requestedMode,
      conversationSummary: conversation.summary,
      activeTopic: conversation.activeTopic,
    });
    const { analysis, effectiveMode, modelName, providerName, latencyMs } = await this.analysisService.analyze({
      content: payload.content,
      mode: requestedMode,
      conversationSummary: conversation.summary,
      activeTopic: conversation.activeTopic,
      context,
      retrieval,
    });
    const persistedAnalysis = createPersistedAnalysisPayload(analysis);

    const { assistantMessage, analysisResult } = await this.repository.persistAnalysisBundle({
      conversationId,
      userMessageId: userMessage.id,
      assistantContent: analysis.assistantContent,
      assistantMessageOrder: userMessageOrder + 1,
      mode: toAnalysisMode(effectiveMode),
      riskLevel: persistedAnalysis.riskLevel,
      riskScore: persistedAnalysis.riskScore,
      confidenceNote: persistedAnalysis.confidenceNote,
      summary: persistedAnalysis.summary,
      suspiciousSigns: persistedAnalysis.suspiciousSigns,
      evidence: persistedAnalysis.evidence,
      recommendations: persistedAnalysis.recommendations,
      followUpQuestions: persistedAnalysis.followUpQuestions,
      providerName,
      modelName,
      retrievalCount: retrieval.retrievedChunks.length,
      latencyMs,
      activeTopic: analysis.activeTopic,
    });

    return {
      messageId: userMessage.id,
      assistantMessageId: assistantMessage.id,
      analysisId: analysisResult.id,
      analysis: {
        summary: analysis.summary,
        riskLevel: analysis.riskLevel,
        riskScore: analysis.riskScore,
        confidenceNote: analysis.confidenceNote,
        suspiciousSigns: analysis.suspiciousSigns,
        evidence: analysis.evidence,
        recommendations: analysis.recommendations,
        followUpQuestions: analysis.followUpQuestions,
      },
      usage: {
        retrievalCount: retrieval.retrievedChunks.length,
        model: modelName,
        latencyMs: analysisResult.latencyMs,
      },
    };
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
                riskLevel: message.assistantAnalyses[0].riskLevel,
                riskScore: message.assistantAnalyses[0].riskScore,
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
