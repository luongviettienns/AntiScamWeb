import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import { GeminiService, type GeminiGroundedAnalysisResult } from "../../services/gemini.service.js";
import type { GroundingProvider } from "../../services/grounding/grounding-provider.js";
import { NoopGroundingProvider } from "../../services/grounding/noop-grounding.provider.js";
import { SerperGroundingProvider } from "../../services/grounding/serper-grounding.provider.js";
import { createEmptyGroundingMetadata } from "../../services/grounding/grounding-utils.js";
import { analyzeMessageContent, isLikelySmallTalk, type AnalysisOutput } from "../messages/message.analysis.js";
import type {
  AnalysisExplanation,
  ChatRequestMode,
  GeminiFallbackReason,
  ContextSnapshot,
  GroundingMetadata,
  RetrievalSnapshot,
  TrustAssessment,
} from "./analysis.types.js";
import { AdaptivePromptService } from "./adaptive-prompt.service.js";
import { isChatMessageSender, toAnalysisMode } from "./analysis.types.js";

function createRecentMessagesForPrompt(
  recentMessages: Array<{
    senderType: string;
    content: string;
  }>,
  take: number,
) {
  return recentMessages
    .filter((message) => isChatMessageSender(message.senderType))
    .slice(-take)
    .map((message) => ({
      senderType: message.senderType as "USER" | "ASSISTANT",
      content: message.content.slice(0, 240),
    }));
}

function createLowRiskChatAnalysis(
  assistantContent: string,
  activeTopic?: string | null,
): AnalysisOutput {
  const summary = "Đây có vẻ là hội thoại bình thường, chưa có dấu hiệu rủi ro cần cảnh báo.";

  return {
    summary,
    riskLevel: "LOW",
    riskScore: 4,
    analysisConfidence: 0.92,
    confidenceNote: "Mức độ chắc chắn cao rằng đây là trao đổi thông thường, chưa cần bật cảnh báo rủi ro.",
    suspiciousSigns: [],
    evidence: [],
    recommendations: ["Nếu bạn muốn kiểm tra một tin nhắn, đường link hoặc tình huống đáng ngờ, hãy gửi tiếp để mình phân tích."],
    followUpQuestions: ["Bạn muốn mình hỗ trợ kiểm tra nội dung nào cụ thể không?"],
    assistantContent,
    activeTopic: activeTopic ?? null,
  };
}

function assessTrust(retrieval: RetrievalSnapshot): TrustAssessment {
  const trustValues = retrieval.retrievedEvidence
    .map((item) => item.finalTrustScore ?? item.trustScore)
    .filter((value): value is number => typeof value === "number");
  const averageTrust =
    trustValues.length > 0 ? trustValues.reduce((sum, value) => sum + value, 0) / trustValues.length : 0.45;

  if (averageTrust >= 0.85) {
    return {
      evidenceStrength: "strong",
      analysisTrustScore: Number(averageTrust.toFixed(2)),
      trustExplanation: "Nguồn tham chiếu đủ mạnh để đưa ra khuyến nghị rõ ràng hơn.",
    };
  }

  if (averageTrust >= 0.6) {
    return {
      evidenceStrength: "moderate",
      analysisTrustScore: Number(averageTrust.toFixed(2)),
      trustExplanation: "Nguồn tham chiếu ở mức trung bình, nên vẫn cần giữ kết luận cân bằng và thận trọng.",
    };
  }

  return {
    evidenceStrength: "weak",
    analysisTrustScore: Number(averageTrust.toFixed(2)),
    trustExplanation: "Nguồn tham chiếu còn hạn chế, nên cần tránh kết luận quá mạnh và ưu tiên xác minh thêm.",
  };
}

function isGroundedAnalysisResult(value: unknown): value is GeminiGroundedAnalysisResult {
  return typeof value === "object" && value !== null && "grounding" in value;
}

function createAnalysisExplanation(params: {
  analysis: AnalysisOutput;
  trustAssessment: TrustAssessment;
  fallbackReason: GeminiFallbackReason;
  usedGrounding: boolean;
  effectiveMode: ChatRequestMode;
  providerName: string;
}): AnalysisExplanation {
  const userParts: string[] = [];
  const internalParts: string[] = [];

  if (params.analysis.confidenceNote?.trim()) {
    userParts.push(params.analysis.confidenceNote.trim());
  }

  userParts.push(params.trustAssessment.trustExplanation);

  if (params.usedGrounding) {
    userParts.push("Kết luận này đã được đối chiếu thêm với các nguồn tham chiếu bên ngoài.");
  }

  if (params.fallbackReason) {
    if (params.fallbackReason === "provider_timeout" || params.fallbackReason === "provider_unavailable") {
      userParts.push("Hệ thống đang ưu tiên cách đánh giá thận trọng hơn vì chưa có đủ căn cứ từ lớp phân tích nâng cao.");
    } else if (params.fallbackReason === "invalid_json") {
      userParts.push("Hệ thống đã dùng kết quả dự phòng an toàn hơn do phản hồi phân tích chưa đạt định dạng mong muốn.");
    } else {
      userParts.push("Hệ thống đang dùng kết quả dự phòng an toàn hơn để tránh đưa ra kết luận quá mức.");
    }
  }

  internalParts.push(`provider=${params.providerName}`);
  internalParts.push(`mode=${params.effectiveMode}`);
  internalParts.push(`evidenceStrength=${params.trustAssessment.evidenceStrength}`);
  internalParts.push(`analysisTrustScore=${params.trustAssessment.analysisTrustScore}`);
  internalParts.push(`usedGrounding=${params.usedGrounding}`);
  if (params.fallbackReason) {
    internalParts.push(`fallbackReason=${params.fallbackReason}`);
  }

  return {
    userExplanation: Array.from(new Set(userParts.filter(Boolean))).join(" "),
    internalExplanation: internalParts.join(" | "),
  };
}

export class AnalysisService {
  constructor(
    private readonly geminiService: GeminiService,
    private readonly groundingProvider: GroundingProvider = env.GROUNDING_PROVIDER === "serper"
      ? new SerperGroundingProvider()
      : new NoopGroundingProvider(),
    private readonly adaptivePromptService: AdaptivePromptService = new AdaptivePromptService(),
  ) {}

  async analyze(params: {
    content: string;
    mode: ChatRequestMode;
    conversationId?: string;
    conversationSummary?: string | null;
    activeTopic?: string | null;
    context: ContextSnapshot;
    retrieval: RetrievalSnapshot;
  }) {
    const isSmallTalk = isLikelySmallTalk(params.content);
    const effectiveMode: ChatRequestMode =
      params.mode === "auto"
        ? (isSmallTalk ? "prompt_only" : "rag")
        : params.mode;
    const analysisMode = toAnalysisMode(effectiveMode);
    const promptDecision = this.adaptivePromptService.decide({
      mode: effectiveMode,
      isSmallTalk,
      content: params.content,
      activeTopic: params.activeTopic,
      context: params.context,
      retrieval: params.retrieval,
    });
    const trustAssessment = assessTrust(params.retrieval);
    const startedAt = Date.now();
    let analysis: AnalysisOutput = analyzeMessageContent(params.content, analysisMode);
    let modelName = "local-rule-engine-v1";
    let providerName = "internal";
    let fallbackReason: GeminiFallbackReason = null;
    let grounding: GroundingMetadata = createEmptyGroundingMetadata();
    const shouldUseGrounding =
      env.ENABLE_WEB_GROUNDING &&
      (effectiveMode === "rag_context" || effectiveMode === "research") &&
      !isSmallTalk;

    if (this.geminiService.isConfigured && isSmallTalk) {
      try {
        const chatReply = await this.geminiService.generateChatReply({
          content: params.content,
          mode: analysisMode,
          conversationSummary: params.conversationSummary,
          activeTopic: params.activeTopic,
          promptProfile: promptDecision.profile,
          adaptationReasons: promptDecision.adaptationReasons,
          recentMessages: createRecentMessagesForPrompt(params.context.recentMessages, 3),
        });
        analysis = createLowRiskChatAnalysis(chatReply.assistantContent, chatReply.activeTopic);
        modelName = env.GEMINI_MODEL;
        providerName = "google";
      } catch (error) {
        fallbackReason = "unknown_provider_error";
        modelName = "local-rule-engine-v1-chat-fallback";
        logger.warn(
          {
            conversationId: params.conversationId ?? null,
            mode: params.mode,
            effectiveMode,
            promptProfile: promptDecision.profile,
            evidenceStrength: trustAssessment.evidenceStrength,
            fallbackReason,
            errorMessage: error instanceof Error ? error.message : String(error),
          },
          "Chat analysis fell back to local rule engine",
        );
      }
    } else if (this.geminiService.isConfigured) {
      try {
        const providerInput = {
          conversationId: params.conversationId,
          content: params.content,
          mode: analysisMode,
          conversationSummary: effectiveMode === "rag_context" ? params.conversationSummary : null,
          activeTopic: params.activeTopic,
          promptProfile: promptDecision.profile,
          adaptationReasons: promptDecision.adaptationReasons,
          recentMessages: createRecentMessagesForPrompt(
            params.context.recentMessages,
            effectiveMode === "rag_context" ? 3 : 2,
          ),
          retrievedEvidence: params.retrieval.retrievedEvidence,
        };
        let providerResult;
        if (shouldUseGrounding) {
          try {
            grounding = await this.groundingProvider.search({
              ...providerInput,
              mode: analysisMode,
            });
            providerResult = await this.geminiService.analyzeMessageWithExternalGrounding({
              ...providerInput,
              groundingMetadata: grounding,
            });
          } catch (groundingError) {
            logger.warn(
              {
                conversationId: params.conversationId ?? null,
                mode: params.mode,
                effectiveMode,
                groundingProvider: this.groundingProvider.name,
                errorMessage: groundingError instanceof Error ? groundingError.message : String(groundingError),
              },
              "Serper grounded analysis failed, retrying with standard Gemini analysis",
            );
            providerResult = await this.geminiService.analyzeMessage(providerInput);
          }
        } else {
          providerResult = await this.geminiService.analyzeMessage(providerInput);
        }
        analysis = providerResult;
        modelName = shouldUseGrounding && env.GEMINI_RESEARCH_MODEL ? env.GEMINI_RESEARCH_MODEL : env.GEMINI_MODEL;
        providerName = "google";
        if (shouldUseGrounding && isGroundedAnalysisResult(providerResult)) {
          grounding = providerResult.grounding;
          logger.info(
            {
              conversationId: params.conversationId ?? null,
              mode: params.mode,
              effectiveMode,
              groundingProvider: grounding.provider,
              grounded: providerResult.grounding.used,
              sourceCount: providerResult.grounding.sources.length,
              webSearchQueries: providerResult.grounding.searchQueries,
            },
            "Grounded analysis completed",
          );
        }
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        if (errorMessage.includes("timed out")) {
          fallbackReason = "provider_timeout";
        } else if (errorMessage.includes("invalid JSON")) {
          fallbackReason = "invalid_json";
        } else if (errorMessage.includes("503")) {
          fallbackReason = "provider_unavailable";
        } else {
          fallbackReason = "unknown_provider_error";
        }
        modelName = "local-rule-engine-v1-fallback";
        logger.warn(
          {
            conversationId: params.conversationId ?? null,
            mode: params.mode,
            effectiveMode,
            promptProfile: promptDecision.profile,
            evidenceStrength: trustAssessment.evidenceStrength,
            groundedAttempted: shouldUseGrounding,
            fallbackReason,
            errorMessage,
          },
          "Analysis fell back to local rule engine",
        );
      }
    }

    if (analysis.riskLevel !== "LOW" && analysis.evidence.length === 0 && params.retrieval.retrievedEvidence.length > 0) {
      analysis.evidence = params.retrieval.retrievedEvidence.map((item) => ({
        title: item.title,
        excerpt: item.excerpt,
        sourceUrl: item.sourceUrl ?? null,
        trustScore: item.trustScore ?? null,
      }));
    }

    if (trustAssessment.evidenceStrength === "weak") {
      analysis.recommendations = Array.from(
        new Set([
          ...analysis.recommendations,
          "Ưu tiên xác minh thêm nguồn và nội dung trước khi làm theo hướng dẫn.",
        ]),
      ).slice(0, 3);
      if (analysis.followUpQuestions.length < 2) {
        analysis.followUpQuestions = Array.from(
          new Set([
            ...analysis.followUpQuestions,
            "Bạn có thêm bằng chứng như đường link, số điện thoại hoặc ảnh chụp màn hình không?",
          ]),
        ).slice(0, 2);
      }
    }

    analysis.analysisConfidence = trustAssessment.analysisTrustScore;
    const explanation = createAnalysisExplanation({
      analysis,
      trustAssessment,
      fallbackReason,
      usedGrounding: grounding.used,
      effectiveMode,
      providerName,
    });
    analysis.userExplanation = explanation.userExplanation;
    analysis.internalExplanation = explanation.internalExplanation;
    analysis.confidenceNote = explanation.userExplanation;

    const totalLatencyMs = Date.now() - startedAt;
    logger.info(
      {
        conversationId: params.conversationId ?? null,
        mode: params.mode,
        effectiveMode,
        providerName,
        modelName,
        riskLevel: analysis.riskLevel,
        riskScore: analysis.riskScore,
        analysisConfidence: analysis.analysisConfidence,
        evidenceStrength: trustAssessment.evidenceStrength,
        retrievalCount: params.retrieval.retrievedEvidence.length,
        retrievalStrategy: params.retrieval.strategy ?? null,
        fallbackReason,
        usedGrounding: grounding.used,
        groundingSourceCount: grounding.sources.length,
        latencyMs: totalLatencyMs,
      },
      "Analysis completed",
    );

    return {
      analysis,
      effectiveMode,
      promptDecision,
      trustAssessment,
      grounding,
      fallbackReason,
      modelName,
      providerName,
      latencyMs: totalLatencyMs,
    };
  }

  async preview(params: {
    content: string;
    mode: ChatRequestMode;
    conversationSummary?: string | null;
    activeTopic?: string | null;
    context: ContextSnapshot;
    retrieval: RetrievalSnapshot;
  }) {
    const result = await this.analyze(params);
    const effectiveMode = toAnalysisMode(result.effectiveMode);

    return {
      promptPreview: {
        mode: effectiveMode,
        profile: result.promptDecision.profile,
        adaptationReasons: result.promptDecision.adaptationReasons,
        conversationSummary: params.conversationSummary ?? null,
        activeTopic: params.activeTopic ?? null,
        recentMessages: createRecentMessagesForPrompt(
          params.context.recentMessages,
          result.effectiveMode === "rag_context" ? 3 : 2,
        ),
        evidence: params.retrieval.retrievedEvidence,
      },
      analysis: {
        summary: result.analysis.summary,
        riskLevel: result.analysis.riskLevel,
        riskScore: result.analysis.riskScore,
        analysisConfidence: result.analysis.analysisConfidence ?? result.trustAssessment.analysisTrustScore,
        confidenceNote: result.analysis.confidenceNote,
        userExplanation: result.analysis.userExplanation ?? result.analysis.confidenceNote,
        internalExplanation: result.analysis.internalExplanation ?? null,
        trustAssessment: result.trustAssessment,
        fallbackReason: result.fallbackReason,
        suspiciousSigns: result.analysis.suspiciousSigns,
        evidence: result.analysis.evidence,
        recommendations: result.analysis.recommendations,
        followUpQuestions: result.analysis.followUpQuestions,
      },
      usage: {
        retrievalCount: params.retrieval.retrievedChunks.length,
        model: result.modelName,
        latencyMs: result.latencyMs,
        grounding: result.grounding,
      },
    };
  }
}
