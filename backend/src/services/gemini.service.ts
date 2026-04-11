import { GoogleGenAI } from "@google/genai";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { AppError } from "../utils/app-error.js";
import type {
  GeminiFallbackReason,
  GroundingMetadata,
  GroundingSource,
  PromptProfile,
} from "../modules/analysis/analysis.types.js";
import {
  createGroundingMetadata,
  normalizeGoogleGroundingSources,
} from "./grounding/grounding-utils.js";

type RiskLevel = "LOW" | "MEDIUM" | "HIGH";
type PromptMode = "PROMPT_ONLY" | "RAG" | "RAG_CONTEXT" | "RESEARCH";
type GeminiResponseMode = "CHAT" | "ANALYSIS";

export type GeminiAnalysisResult = {
  summary: string;
  riskLevel: RiskLevel;
  riskScore: number;
  confidenceNote: string;
  suspiciousSigns: string[];
  evidence: Array<Record<string, string | number | boolean | null>>;
  recommendations: string[];
  followUpQuestions: string[];
  assistantContent: string;
  activeTopic: string | null;
};

export type GeminiAnalysisInput = {
  conversationId?: string;
  content: string;
  mode: PromptMode;
  conversationSummary?: string | null;
  activeTopic?: string | null;
  promptProfile?: PromptProfile;
  adaptationReasons?: string[];
  recentMessages?: Array<{
    senderType: "USER" | "ASSISTANT";
    content: string;
  }>;
  retrievedEvidence?: Array<{
    title: string;
    category: string;
    sourceName?: string | null;
    sourceUrl?: string | null;
    trustScore?: number | null;
    excerpt: string;
  }>;
  groundingMetadata?: GroundingMetadata | null;
  preferExternalGroundingOnly?: boolean;
};

export type GeminiChatResult = {
  assistantContent: string;
  activeTopic: string | null;
};

export type GeminiGroundedAnalysisResult = GeminiAnalysisResult & {
  grounding: GroundingMetadata;
};

export type GeminiErrorContext = {
  model: string;
  promptLength: number;
  recentMessagesCount: number;
  retrievedEvidenceCount: number;
};

function normalizeRiskLevel(value: string): RiskLevel {
  if (value === "HIGH" || value === "MEDIUM" || value === "LOW") {
    return value;
  }
  return "MEDIUM";
}

function clampRiskScore(value: unknown) {
  return Math.max(0, Math.min(100, Number(value ?? 50)));
}

function normalizeStringArray(value: unknown) {
  if (!Array.isArray(value)) {
    return [] as string[];
  }

  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean);
}

function normalizeEvidence(value: unknown) {
  if (!Array.isArray(value)) {
    return [] as Array<Record<string, string | number | boolean | null>>;
  }

  return value.filter((item): item is Record<string, string | number | boolean | null> => {
    return typeof item === "object" && item !== null && !Array.isArray(item);
  });
}

function formatRecentMessages(
  recentMessages?: GeminiAnalysisInput["recentMessages"],
) {
  if (!recentMessages || recentMessages.length === 0) {
    return "Không có hội thoại trước đó.";
  }

  return recentMessages.map((message, index) => `${index + 1}. ${message.senderType}: ${message.content}`).join("\n");
}

function formatRetrievedEvidence(
  retrievedEvidence?: GeminiAnalysisInput["retrievedEvidence"],
) {
  if (!retrievedEvidence || retrievedEvidence.length === 0) {
    return "Không có tài liệu truy hồi phù hợp.";
  }

  return retrievedEvidence
    .map((item, index) =>
      [
        `${index + 1}. Tiêu đề: ${item.title}`,
        `   Danh mục: ${item.category}`,
        `   Nguồn: ${item.sourceName ?? "Không rõ"}${item.sourceUrl ? ` (${item.sourceUrl})` : ""}`,
        `   Độ tin cậy: ${item.trustScore ?? "không rõ"}`,
        `   Trích đoạn: ${item.excerpt.slice(0, 220)}`,
      ].join("\n"),
    )
    .join("\n");
}

function formatExternalGrounding(
  groundingMetadata?: GroundingMetadata | null,
) {
  if (!groundingMetadata?.used || groundingMetadata.sources.length === 0) {
    return "Không có nguồn web grounding bên ngoài.";
  }

  return groundingMetadata.sources
    .map((item, index) =>
      [
        `${index + 1}. Tiêu đề: ${item.title}`,
        `   Nguồn: ${item.sourceName ?? "Không rõ"}${item.sourceUrl ? ` (${item.sourceUrl})` : ""}`,
        `   Loại nguồn: ${item.sourceType}`,
        `   Truy vấn: ${item.searchQuery ?? "Không rõ"}`,
        `   Trích đoạn: ${item.excerpt.slice(0, 220)}`,
      ].join("\n"),
    )
    .join("\n");
}

function buildPromptContext(input: GeminiAnalysisInput) {
  const compactSummary = input.conversationSummary?.slice(0, 180) ?? "Chưa có";
  const sections = [
    `Chế độ phân tích: ${input.mode}`,
    `Prompt profile: ${input.promptProfile ? JSON.stringify(input.promptProfile) : "default"}`,
    `Tóm tắt conversation hiện tại: ${compactSummary}`,
    `Chủ đề hiện tại: ${input.activeTopic ?? "Chưa xác định"}`,
    `Lý do adaptive: ${input.adaptationReasons?.join(" | ") || "Không có"}`,
    "Hội thoại gần đây:",
    formatRecentMessages(input.recentMessages),
    "",
  ];

  if (input.mode !== "RESEARCH" && !input.preferExternalGroundingOnly) {
    sections.push("Evidence truy hồi:", formatRetrievedEvidence(input.retrievedEvidence), "");
  }

  sections.push(
    "Nguồn web grounding:",
    formatExternalGrounding(input.groundingMetadata),
    "",
    "Nội dung người dùng vừa gửi:",
    input.content,
  );

  return sections.join("\n");
}

function buildChatPrompt(input: GeminiAnalysisInput) {
  const responseDepthInstruction =
    input.promptProfile?.responseDepth === "brief"
      ? "Giữ câu trả lời tối đa 2 câu."
      : input.promptProfile?.responseDepth === "detailed"
        ? "Cho phép trả lời tối đa 4 câu nếu cần giữ mạch hội thoại."
        : "Giữ câu trả lời ngắn gọn trong khoảng 3 câu.";
  return [
    "Bạn là trợ lý tiếng Việt thân thiện của một hệ thống hỗ trợ phát hiện lừa đảo.",
    "Đây là CHAT MODE: hãy trả lời tự nhiên như một chatbot bình thường, không dùng JSON, không nhắc tới schema.",
    "Mục tiêu là phản hồi ngắn gọn, hữu ích, ấm áp và giữ mạch hội thoại tốt.",
    "Nếu người dùng chỉ chào hỏi, cảm ơn, hỏi khả năng của bot hoặc nói chuyện thông thường, hãy trả lời tự nhiên như trợ lý hỗ trợ.",
    "Chỉ nhắc đến việc phân tích lừa đảo như một lời mời nhẹ nhàng khi phù hợp, không biến mọi câu trả lời thành cảnh báo.",
    "Không tự suy diễn rủi ro nếu người dùng chưa đưa nội dung đáng ngờ cụ thể.",
    responseDepthInstruction,
    'Dòng cuối cùng thêm nhãn nội bộ theo đúng định dạng: "ACTIVE_TOPIC: <topic hoặc null>".',
    "",
    buildPromptContext(input),
  ].join("\n");
}

function buildAnalysisPrompt(input: GeminiAnalysisInput) {
  const evidencePolicyInstruction =
    input.promptProfile?.evidencePolicy === "strict"
      ? "Nếu evidence yếu hoặc thiếu, phải ưu tiên nêu bất định và đặt câu hỏi làm rõ thay vì kết luận mạnh."
      : input.promptProfile?.evidencePolicy === "fallback"
        ? "Nếu không có evidence, chỉ suy luận rất nhẹ từ nội dung người dùng và giữ confidence thấp."
        : "Nếu có evidence đủ tốt, có thể đưa ra khuyến nghị rõ ràng nhưng vẫn không bịa nguồn.";
  const riskPostureInstruction =
    input.promptProfile?.riskPosture === "urgent"
      ? "Ưu tiên hành động an toàn và làm nổi bật bước phòng tránh khẩn cấp khi có dấu hiệu rõ."
      : input.promptProfile?.riskPosture === "conservative"
        ? "Ưu tiên cách diễn đạt thận trọng, tránh khẳng định quá mức."
        : "Giữ cân bằng giữa cảnh báo rủi ro và mức độ chắc chắn.";
  const responseDepthInstruction =
    input.promptProfile?.responseDepth === "brief"
      ? "Giữ phản hồi rất ngắn gọn."
      : input.promptProfile?.responseDepth === "detailed"
        ? "Cho phép phản hồi chi tiết hơn nếu cần để giải thích kết luận."
        : "Giữ phản hồi ngắn gọn, đủ ý.";
  return [
    "Bạn là chuyên gia tiếng Việt về phát hiện lừa đảo số và đánh giá rủi ro hội thoại.",
    "Đây là ANALYSIS MODE: nhiệm vụ là phân tích nội dung đáng ngờ và trả về đúng một JSON hợp lệ, không markdown, không giải thích ngoài JSON.",
    "Ưu tiên ngắn gọn, rõ ràng, thực tế, không phán đoán quá mức.",
    input.preferExternalGroundingOnly
      ? "Với câu hỏi tin tức/thời sự/đầu tư/địa chính trị mang tính kiểm chứng, chỉ dùng nguồn web grounding làm căn cứ chính; không dùng evidence truy hồi nội bộ làm bằng chứng chính. Nếu nguồn web không đủ tốt hoặc không có, hãy trả kết luận thận trọng và nói chưa đủ nguồn kiểm chứng."
      : "",
    evidencePolicyInstruction,
    riskPostureInstruction,
    responseDepthInstruction,
    "Không được bịa nguồn, không được tạo evidence giả. Chỉ đưa vào mảng evidence những mục thật sự đã được cung cấp.",
    "Nếu đây chỉ là hội thoại bình thường hoặc không có dấu hiệu đáng ngờ rõ ràng, phải đặt riskLevel=LOW.",
    "confidenceNote phải là câu giải thích ngắn về căn cứ phân tích hoặc mức chắc chắn theo ngôn ngữ định tính.",
    "Không dùng phần trăm, không ghi kiểu 'độ tin cậy 98%' hoặc 'chắc chắn 80%'.",
    "Ví dụ tốt cho confidenceNote: 'Có căn cứ mạnh từ khuyến cáo bảo mật ngân hàng và mẫu lừa đảo phổ biến.' hoặc 'Dấu hiệu hiện còn hạn chế nên cần xác minh thêm nguồn và ngữ cảnh.'",
    "Khi riskLevel=LOW và nội dung chỉ là chat thông thường:",
    "- riskScore trong khoảng 0-10",
    "- confidenceNote nên nói đây là hội thoại thông thường và chưa có đủ dấu hiệu rủi ro",
    '- suspiciousSigns phải là []',
    '- evidence phải là []',
    "- summary phải tự nhiên, không mang giọng cảnh báo",
    "- recommendations và followUpQuestions chỉ nên mang tính hỗ trợ nhẹ nhàng",
    "Khi riskLevel=MEDIUM hoặc HIGH, nêu rõ dấu hiệu đáng ngờ và hành động an toàn ưu tiên.",
    "Schema bắt buộc:",
    "{",
    '  "summary": "string",',
    '  "riskLevel": "LOW|MEDIUM|HIGH",',
    '  "riskScore": 0,',
    '  "confidenceNote": "string",',
    '  "suspiciousSigns": ["string"],',
    '  "evidence": [{"title":"string","excerpt":"string","sourceUrl":"string|null","trustScore":0}],',
    '  "recommendations": ["string"],',
    '  "followUpQuestions": ["string"],',
    '  "activeTopic": "string|null"',
    "}",
    "Giữ phản hồi ngắn gọn: summary tối đa 2 câu, recommendations tối đa 3 ý, followUpQuestions tối đa 2 câu, trừ khi profile yêu cầu detailed.",
    "",
    buildPromptContext(input),
  ].join("\n");
}

function buildPrompt(mode: GeminiResponseMode, input: GeminiAnalysisInput) {
  return mode === "CHAT" ? buildChatPrompt(input) : buildAnalysisPrompt(input);
}

function normalizeAssistantContent(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function extractActiveTopicFromChatResponse(text: string) {
  const match = text.match(/ACTIVE_TOPIC:\s*(.+)$/im);
  if (!match) {
    return { assistantContent: text.trim(), activeTopic: null as string | null };
  }

  const activeTopic = match[1]?.trim();
  const assistantContent = text.replace(match[0], "").trim();
  return {
    assistantContent,
    activeTopic: activeTopic && activeTopic.toLowerCase() !== "null" ? activeTopic : null,
  };
}

function normalizeLowRiskResult(result: GeminiAnalysisResult) {
  if (result.riskLevel !== "LOW") {
    return result;
  }

  const summary = result.summary || "Đây có vẻ là trao đổi bình thường, hiện chưa thấy dấu hiệu đáng ngờ rõ ràng.";
  const assistantContent = normalizeAssistantContent(result.assistantContent) || summary;

  return {
    ...result,
    summary,
    riskScore: Math.min(clampRiskScore(result.riskScore), 10),
      confidenceNote:
        result.confidenceNote?.trim() ||
        "Nội dung hiện giống hội thoại thông thường và chưa có đủ dấu hiệu cho thấy rủi ro lừa đảo rõ ràng.",
    suspiciousSigns: [],
    evidence: [],
    assistantContent,
  };
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableGeminiError(error: unknown) {
  const fallbackReason = classifyGeminiError(error);
  return fallbackReason === "provider_timeout" || fallbackReason === "provider_unavailable";
}

function classifyGeminiError(error: unknown): GeminiFallbackReason {
  if (error instanceof AppError && error.statusCode === 504) {
    return "provider_timeout";
  }

  if (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    Number((error as { status?: number }).status) === 503
  ) {
    return "provider_unavailable";
  }

  if (error instanceof AppError && error.message.includes("invalid JSON")) {
    return "invalid_json";
  }

  return "unknown_provider_error";
}

function sanitizeJsonText(value: string) {
  return value.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
}

export class GeminiService {
  constructor() {
    this.client = env.GEMINI_API_KEY ? new GoogleGenAI({ apiKey: env.GEMINI_API_KEY }) : null;
  }

  client;

  get isConfigured() {
    return Boolean(this.client);
  }

  extractJson(text: string) {
    const trimmed = text.trim();

    if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
      return trimmed;
    }

    const fencedMatch = trimmed.match(/```json\s*([\s\S]*?)```/i);
    if (fencedMatch?.[1]) {
      return fencedMatch[1].trim();
    }

    const firstBrace = trimmed.indexOf("{");
    const lastBrace = trimmed.lastIndexOf("}");

    if (firstBrace >= 0 && lastBrace > firstBrace) {
      return trimmed.slice(firstBrace, lastBrace + 1);
    }

    return trimmed;
  }

  async withRetry<T>(
    operationName: string,
    context: GeminiErrorContext,
    run: () => Promise<T>,
  ): Promise<T> {
    const maxAttempts = Math.max(1, env.GEMINI_MAX_RETRIES + 1);
    let lastError: unknown;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        return await Promise.race<T>([
          run(),
          new Promise<T>((_, reject) => {
            setTimeout(() => reject(new AppError(504, "AI_PROVIDER_ERROR", "Gemini request timed out")), env.GEMINI_TIMEOUT_MS);
          }),
        ]);
      } catch (error) {
        lastError = error;
        logger.warn(
          {
            attempt,
            operationName,
            model: context.model,
            promptLength: context.promptLength,
            recentMessagesCount: context.recentMessagesCount,
            retrievedEvidenceCount: context.retrievedEvidenceCount,
            errorName:
              typeof error === "object" && error !== null && "name" in error ? (error as { name?: unknown }).name : undefined,
            errorStatus:
              typeof error === "object" && error !== null && "status" in error ? (error as { status?: unknown }).status : undefined,
            errorMessage:
              error instanceof Error
                ? error.message
                : typeof error === "object" && error !== null && "message" in error
                  ? (error as { message?: unknown }).message
                  : String(error),
          },
          "Gemini request failed",
        );

        if (attempt < maxAttempts) {
          if (!isRetryableGeminiError(error)) {
            break;
          }
          await sleep(1000 * attempt);
        }
      }
    }

    if (lastError instanceof AppError) {
      throw lastError;
    }

    throw new AppError(502, "AI_PROVIDER_ERROR", "Gemini request failed");
  }

  async generateChatReply(input: GeminiAnalysisInput): Promise<GeminiChatResult> {
    if (!this.client) {
      throw new AppError(503, "AI_PROVIDER_ERROR", "Gemini service is not configured");
    }

    const prompt = buildPrompt("CHAT", input);
    const response = await this.withRetry(
      "generateChatReply",
      {
        model: env.GEMINI_MODEL,
        promptLength: prompt.length,
        recentMessagesCount: input.recentMessages?.length ?? 0,
        retrievedEvidenceCount: input.retrievedEvidence?.length ?? 0,
      },
      async () => {
      return this.client!.models.generateContent({
        model: env.GEMINI_MODEL,
        contents: prompt,
      });
      },
    );

    const text = (response.text ?? "").trim();
    const { assistantContent, activeTopic } = extractActiveTopicFromChatResponse(text);

    return {
      assistantContent: assistantContent || "Mình sẵn sàng hỗ trợ bạn. Nếu có tin nhắn, link hoặc tình huống đáng ngờ, bạn cứ gửi tiếp nhé.",
      activeTopic,
    };
  }

  async analyzeMessage(input: GeminiAnalysisInput): Promise<GeminiAnalysisResult> {
    if (!this.client) {
      throw new AppError(503, "AI_PROVIDER_ERROR", "Gemini service is not configured");
    }
    const prompt = buildPrompt("ANALYSIS", input);

    const response = await this.withRetry(
      "analyzeMessage",
      {
        model: env.GEMINI_MODEL,
        promptLength: prompt.length,
        recentMessagesCount: input.recentMessages?.length ?? 0,
        retrievedEvidenceCount: input.retrievedEvidence?.length ?? 0,
      },
      async () => {
      return this.client!.models.generateContent({
        model: env.GEMINI_MODEL,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
        },
      });
      },
    );

    const text = (response.text ?? "").trim();
    const jsonText = sanitizeJsonText(this.extractJson(text));

    let parsed;
    try {
      parsed = JSON.parse(jsonText);
    } catch (error) {
      logger.error(
        {
          model: env.GEMINI_MODEL,
          promptLength: prompt.length,
          recentMessagesCount: input.recentMessages?.length ?? 0,
          retrievedEvidenceCount: input.retrievedEvidence?.length ?? 0,
          errorMessage: error instanceof Error ? error.message : String(error),
          rawTextPreview: text.slice(0, 500),
        },
        "Gemini returned non-JSON response",
      );
      throw new AppError(502, "AI_PROVIDER_ERROR", "Gemini returned invalid JSON");
    }

    const riskLevel = normalizeRiskLevel(parsed.riskLevel ?? "MEDIUM");
    const riskScore = clampRiskScore(parsed.riskScore);
    const summary = parsed.summary?.trim() || "Cần thêm dữ liệu để đưa ra kết luận rõ ràng.";
    const recommendations = normalizeStringArray(parsed.recommendations);
    const followUpQuestions = normalizeStringArray(parsed.followUpQuestions);
    const evidence = normalizeEvidence(parsed.evidence);

    return normalizeLowRiskResult({
      summary,
      riskLevel,
      riskScore,
      confidenceNote: parsed.confidenceNote?.trim() || "Kết luận được rút ra từ nội dung người dùng và các căn cứ truy hồi hiện có.",
      suspiciousSigns: normalizeStringArray(parsed.suspiciousSigns),
      evidence,
      recommendations,
      followUpQuestions,
      activeTopic: parsed.activeTopic ?? null,
      assistantContent: [summary, ...recommendations, ...followUpQuestions.slice(0, 1)].join(" ").trim(),
    });
  }

  async analyzeMessageWithGrounding(input: GeminiAnalysisInput): Promise<GeminiGroundedAnalysisResult> {
    if (!this.client) {
      throw new AppError(503, "AI_PROVIDER_ERROR", "Gemini service is not configured");
    }

    const prompt = buildPrompt("ANALYSIS", input);
    const model = env.GEMINI_RESEARCH_MODEL || env.GEMINI_MODEL;

    const response = await this.withRetry(
      "analyzeMessageWithGrounding",
      {
        model,
        promptLength: prompt.length,
        recentMessagesCount: input.recentMessages?.length ?? 0,
        retrievedEvidenceCount: input.retrievedEvidence?.length ?? 0,
      },
      async () => {
        return this.client!.models.generateContent({
          model,
          contents: prompt,
          config: {
            responseMimeType: "application/json",
            tools: [{ googleSearch: {} }],
          },
        });
      },
    );

    const text = (response.text ?? "").trim();
    const jsonText = sanitizeJsonText(this.extractJson(text));

    let parsed;
    try {
      parsed = JSON.parse(jsonText);
    } catch (error) {
      logger.error(
        {
          model,
          promptLength: prompt.length,
          recentMessagesCount: input.recentMessages?.length ?? 0,
          retrievedEvidenceCount: input.retrievedEvidence?.length ?? 0,
          errorMessage: error instanceof Error ? error.message : String(error),
          rawTextPreview: text.slice(0, 500),
        },
        "Gemini grounded analysis returned non-JSON response",
      );
      throw new AppError(502, "AI_PROVIDER_ERROR", "Gemini returned invalid JSON");
    }

    const grounding = normalizeGoogleGroundingSources(response.candidates?.[0]?.groundingMetadata ?? null);
    const riskLevel = normalizeRiskLevel(parsed.riskLevel ?? "MEDIUM");
    const riskScore = clampRiskScore(parsed.riskScore);
    const summary = parsed.summary?.trim() || "Cần thêm dữ liệu để đưa ra kết luận rõ ràng.";
    const recommendations = normalizeStringArray(parsed.recommendations);
    const followUpQuestions = normalizeStringArray(parsed.followUpQuestions);
    const modelEvidence = normalizeEvidence(parsed.evidence);
    const mergedEvidence = [
      ...grounding.sources,
      ...modelEvidence.filter((item) => {
        const title = typeof item.title === "string" ? item.title : null;
        const sourceUrl = typeof item.sourceUrl === "string" ? item.sourceUrl : null;
        return !grounding.sources.some((source) => source.title === title && source.sourceUrl === sourceUrl);
      }),
    ];

    const normalized = normalizeLowRiskResult({
      summary,
      riskLevel,
      riskScore,
      confidenceNote:
        parsed.confidenceNote?.trim() ||
        "Kết luận được củng cố thêm bằng các nguồn web đã được grounding và đối chiếu.",
      suspiciousSigns: normalizeStringArray(parsed.suspiciousSigns),
      evidence: mergedEvidence,
      recommendations,
      followUpQuestions,
      activeTopic: parsed.activeTopic ?? null,
      assistantContent: [summary, ...recommendations, ...followUpQuestions.slice(0, 1)].join(" ").trim(),
    });

    return {
      ...normalized,
      grounding: createGroundingMetadata("google_native", grounding.searchQueries, grounding.sources),
    };
  }

  async analyzeMessageWithExternalGrounding(input: GeminiAnalysisInput): Promise<GeminiGroundedAnalysisResult> {
    const result = await this.analyzeMessage(input);
    const initialGrounding = input.groundingMetadata ?? {
      used: false,
      provider: null,
      searchQueries: [],
      sources: [] as GroundingSource[],
    };

    const mergedEvidence = input.preferExternalGroundingOnly
      ? [...initialGrounding.sources]
      : [
          ...initialGrounding.sources,
          ...result.evidence.filter((item) => {
            const title = typeof item.title === "string" ? item.title : null;
            const sourceUrl = typeof item.sourceUrl === "string" ? item.sourceUrl : null;
            return !initialGrounding.sources.some((source) => source.title === title && source.sourceUrl === sourceUrl);
          }),
        ];

    const synthesizedGroundingSources = mergedEvidence.filter((item): item is GroundingSource => {
      if (typeof item !== "object" || item === null || Array.isArray(item)) {
        return false;
      }

      return (
        typeof item.title === "string" &&
        ((typeof item.sourceUrl === "string" && item.sourceUrl.length > 0) ||
          (typeof item.sourceType === "string" && typeof item.searchQuery === "string"))
      );
    }).map((item) => ({
      title: item.title,
      sourceName: typeof item.sourceName === "string" ? item.sourceName : null,
      sourceUrl: typeof item.sourceUrl === "string" ? item.sourceUrl : null,
      excerpt: typeof item.excerpt === "string" ? item.excerpt : "",
      trustScore: typeof item.trustScore === "number" ? item.trustScore : null,
      sourceType: typeof item.sourceType === "string" ? item.sourceType : "COMMUNITY",
      searchQuery: typeof item.searchQuery === "string" ? item.searchQuery : null,
      grounded: "grounded" in item ? Boolean(item.grounded) : true,
    }));

    const grounding = initialGrounding.sources.length > 0
      ? initialGrounding
      : {
          used: synthesizedGroundingSources.length > 0,
          provider: synthesizedGroundingSources.length > 0 ? "serper" as const : null,
          searchQueries: Array.from(new Set(synthesizedGroundingSources.map((item) => item.searchQuery).filter((value): value is string => typeof value === "string" && value.length > 0))),
          sources: synthesizedGroundingSources,
        };

    return {
      ...result,
      evidence: mergedEvidence,
      grounding,
    };
  }
}
