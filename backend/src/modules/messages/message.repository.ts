import { Prisma, type PrismaClient } from "@prisma/client";
import { prisma } from "../../config/prisma.js";

type RiskLevel = "LOW" | "MEDIUM" | "HIGH";
type AnalysisMode = "PROMPT_ONLY" | "RAG" | "RAG_CONTEXT" | "RESEARCH";
type InputType = "TEXT" | "URL" | "PHONE" | "MIXED";

export type RetrievedChunk = {
  id: string;
  content: string;
  chunkIndex: number;
  metadata: unknown;
  document: {
    id: string;
    title: string;
    category: string;
    sourceType: string;
    sourceName: string | null;
    sourceUrl: string | null;
    trustScore: number;
    publishedAt: Date | null;
    language: string;
  };
};

type MessageDbClient = PrismaClient | Prisma.TransactionClient;
const MESSAGE_ORDER_RETRY_LIMIT = 3;

function isMessageOrderConflict(error: unknown) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002" &&
    Array.isArray(error.meta?.target) &&
    error.meta.target.includes("conversation_id") &&
    error.meta.target.includes("message_order")
  );
}

export class MessageRepository {
  async findConversationForUser(conversationId: string, userId: string) {
    return prisma.conversation.findFirst({
      where: {
        id: conversationId,
        userId,
        deletedAt: null,
      },
    });
  }

  async findRecentMessages(conversationId: string, take: number) {
    const messages = await prisma.message.findMany({
      where: { conversationId },
      orderBy: { messageOrder: "desc" },
      take,
      include: {
        assistantAnalyses: {
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });

    return messages.reverse();
  }

  async findLatestAnalysis(conversationId: string) {
    return prisma.analysisResult.findFirst({
      where: { conversationId },
      orderBy: { createdAt: "desc" },
    });
  }

  async getNextMessageOrder(conversationId: string) {
    const lastMessage = await prisma.message.findFirst({
      where: { conversationId },
      orderBy: { messageOrder: "desc" },
    });

    return (lastMessage?.messageOrder ?? 0) + 1;
  }

  async createUserMessage(params: {
    conversationId: string;
    content: string;
    attachments: object[];
    messageOrder: number;
    inputType?: InputType;
  }) {
    return prisma.message.create({
      data: {
        conversationId: params.conversationId,
        senderType: "USER",
        content: params.content,
        messageOrder: params.messageOrder,
        inputType: params.inputType ?? "TEXT",
        attachments: params.attachments,
      },
    });
  }

  async createUserMessageWithRetry(params: {
    conversationId: string;
    content: string;
    attachments: object[];
    inputType?: InputType;
  }) {
    let lastError: unknown;

    for (let attempt = 0; attempt < MESSAGE_ORDER_RETRY_LIMIT; attempt += 1) {
      const messageOrder = await this.getNextMessageOrder(params.conversationId);

      try {
        const message = await this.createUserMessage({
          ...params,
          messageOrder,
        });

        return {
          message,
          messageOrder,
          attempts: attempt + 1,
        };
      } catch (error) {
        if (!isMessageOrderConflict(error) || attempt === MESSAGE_ORDER_RETRY_LIMIT - 1) {
          throw error;
        }

        lastError = error;
      }
    }

    throw lastError;
  }

  async createAssistantMessageWithRetry(params: {
    conversationId: string;
    content: string;
    messageOrder: number;
  }) {
    let currentOrder = params.messageOrder;
    let lastError: unknown;

    for (let attempt = 0; attempt < MESSAGE_ORDER_RETRY_LIMIT; attempt += 1) {
      try {
        const message = await this.createAssistantMessage({
          ...params,
          messageOrder: currentOrder,
        });

        return {
          message,
          messageOrder: currentOrder,
          attempts: attempt + 1,
        };
      } catch (error) {
        if (!isMessageOrderConflict(error) || attempt === MESSAGE_ORDER_RETRY_LIMIT - 1) {
          throw error;
        }

        lastError = error;
        currentOrder = await this.getNextMessageOrder(params.conversationId);
      }
    }

    throw lastError;
  }

  async createAssistantMessage(
    params: {
      conversationId: string;
      content: string;
      messageOrder: number;
    },
    db: MessageDbClient = prisma,
  ) {
    return db.message.create({
      data: {
        conversationId: params.conversationId,
        senderType: "ASSISTANT",
        content: params.content,
        messageOrder: params.messageOrder,
        inputType: "TEXT",
      },
    });
  }

  async createAnalysisResult(
    params: {
      conversationId: string;
      userMessageId: string;
      assistantMessageId: string;
      mode: AnalysisMode;
      riskLevel: RiskLevel;
      riskScore: number;
      analysisConfidence?: number | null;
      confidenceNote: string | null;
      userExplanation?: string | null;
      internalExplanation?: string | null;
      summary: string;
      suspiciousSigns: string[];
      evidence: object[];
      recommendations: string[];
      followUpQuestions: string[];
      providerName: string;
      modelName: string;
      retrievalCount: number;
      latencyMs: number;
    },
    db: MessageDbClient = prisma,
  ) {
    return db.analysisResult.create({
      data: {
        conversationId: params.conversationId,
        userMessageId: params.userMessageId,
        assistantMessageId: params.assistantMessageId,
        mode: params.mode,
        riskLevel: params.riskLevel,
        riskScore: params.riskScore,
        analysisConfidence: params.analysisConfidence,
        confidenceNote: params.confidenceNote,
        userExplanation: params.userExplanation,
        internalExplanation: params.internalExplanation,
        summary: params.summary,
        suspiciousSigns: params.suspiciousSigns,
        evidence: params.evidence,
        recommendations: params.recommendations,
        followUpQuestions: params.followUpQuestions,
        providerName: params.providerName,
        modelName: params.modelName,
        retrievalCount: params.retrievalCount,
        latencyMs: params.latencyMs,
      },
    });
  }

  async updateConversationSnapshot(
    params: {
      conversationId: string;
      summary: string;
      activeTopic: string | null;
      riskLevel: RiskLevel;
      riskScore: number;
    },
    db: MessageDbClient = prisma,
  ) {
    return db.conversation.update({
      where: { id: params.conversationId },
      data: {
        summary: params.summary,
        activeTopic: params.activeTopic,
        lastRiskLevel: params.riskLevel,
        lastRiskScore: params.riskScore,
        lastMessageAt: new Date(),
      },
    });
  }

  async findMessagesByConversation(
    conversationId: string,
    params: {
      cursor?: string;
      limit: number;
    },
  ) {
    const take = params.limit + 1;
    return prisma.message.findMany({
      where: { conversationId },
      orderBy: { messageOrder: "asc" },
      ...(params.cursor
        ? {
            cursor: { id: params.cursor },
            skip: 1,
          }
        : {}),
      take,
      include: {
        assistantAnalyses: true,
      },
    });
  }

  async searchKnowledgeChunks(terms: string[], take: number) {
    const uniqueTerms = Array.from(new Set(terms.map((term) => term.trim()).filter((term) => term.length >= 3))).slice(0, 8);

    if (uniqueTerms.length === 0) {
      return [] as RetrievedChunk[];
    }

    const phoneTerms = uniqueTerms.filter((term) => /^\d{9,11}$/.test(term));
    const domainTerms = uniqueTerms.filter((term) => term.includes(".") && term.length >= 8);
    const exactTerms = [...phoneTerms, ...domainTerms];
    const searchTerms = exactTerms.length > 0 ? exactTerms : uniqueTerms;

    const chunks = await prisma.knowledgeChunk.findMany({
      where: {
        document: {
          status: "ACTIVE",
          language: "vi",
        },
        OR: searchTerms.map((term) => ({
          OR: [
            { content: { contains: term } },
            {
              document: {
                OR: [
                  { title: { contains: term } },
                  { sourceName: { contains: term } },
                  { sourceUrl: { contains: term } },
                  { category: { contains: term } },
                ],
              },
            },
          ],
        })),
      },
      include: {
        document: true,
      },
      take: Math.max(take * 3, 10),
    });

    const mapped = this.mapKnowledgeChunks(chunks);
    return mapped
      .sort((left, right) => {
        const leftSearchable = [left.content, left.document.title, left.document.sourceName ?? "", left.document.sourceUrl ?? "", left.document.category].join(" ").toLowerCase();
        const rightSearchable = [right.content, right.document.title, right.document.sourceName ?? "", right.document.sourceUrl ?? "", right.document.category].join(" ").toLowerCase();
        const leftMatches = searchTerms.reduce((count, term) => count + (leftSearchable.includes(term.toLowerCase()) ? 1 : 0), 0);
        const rightMatches = searchTerms.reduce((count, term) => count + (rightSearchable.includes(term.toLowerCase()) ? 1 : 0), 0);
        const matchDelta = rightMatches - leftMatches;
        if (matchDelta !== 0) return matchDelta;
        return right.document.trustScore - left.document.trustScore;
      })
      .slice(0, take);
  }

  async listKnowledgeChunksForSemanticSearch(params: {
    activeTopic?: string | null;
    limit: number;
  }) {
    const chunks = await prisma.knowledgeChunk.findMany({
      where: {
        document: {
          status: "ACTIVE",
          language: "vi",
          ...(params.activeTopic ? {
            OR: [
              { category: { contains: params.activeTopic } },
              { title: { contains: params.activeTopic } },
            ],
          } : {}),
        },
      },
      include: {
        document: true,
      },
      take: params.limit,
      orderBy: [
        { document: { publishedAt: "desc" } },
        { updatedAt: "desc" },
      ],
    });

    return this.mapKnowledgeChunks(chunks);
  }

  private mapKnowledgeChunks(
    chunks: Array<{
      id: string;
      content: string;
      chunkIndex: number;
      metadata: unknown;
      document: {
        id: string;
        title: string;
        category: string;
        sourceType: string;
        sourceName: string | null;
        sourceUrl: string | null;
        trustScore: Prisma.Decimal;
        publishedAt: Date | null;
        language: string;
      };
    }>,
  ) {
    return chunks.map((chunk) => ({
      id: chunk.id,
      content: chunk.content,
      chunkIndex: chunk.chunkIndex,
      metadata: chunk.metadata,
      document: {
        id: chunk.document.id,
        title: chunk.document.title,
        category: chunk.document.category,
        sourceType: chunk.document.sourceType,
        sourceName: chunk.document.sourceName,
        sourceUrl: chunk.document.sourceUrl,
        trustScore: Number(chunk.document.trustScore),
        publishedAt: chunk.document.publishedAt,
        language: chunk.document.language,
      },
    }));
  }

  async createRetrievalLog(params: {
    conversationId: string;
    messageId: string;
    queryText: string;
    topK: number;
    filters: Prisma.InputJsonValue;
    results: Prisma.InputJsonValue;
  }) {
    return prisma.retrievalLog.create({
      data: {
        conversationId: params.conversationId,
        messageId: params.messageId,
        queryText: params.queryText,
        topK: params.topK,
        filters: params.filters,
        results: params.results,
      },
    });
  }

  async persistAnalysisBundle(params: {
    conversationId: string;
    userMessageId: string;
    assistantContent: string;
    assistantMessageOrder: number;
    mode: AnalysisMode;
    riskLevel: RiskLevel;
    riskScore: number;
    analysisConfidence?: number | null;
    confidenceNote: string | null;
    userExplanation?: string | null;
    internalExplanation?: string | null;
    summary: string;
    suspiciousSigns: string[];
    evidence: object[];
    recommendations: string[];
    followUpQuestions: string[];
    providerName: string;
    modelName: string;
    retrievalCount: number;
    latencyMs: number;
    activeTopic: string | null;
  }) {
    const createAssistantMessageResult = await this.createAssistantMessageWithRetry({
      conversationId: params.conversationId,
      content: params.assistantContent,
      messageOrder: params.assistantMessageOrder,
    });

    const analysisResult = await prisma.$transaction(async (tx) => {
      const createdAnalysisResult = await this.createAnalysisResult(
        {
          conversationId: params.conversationId,
          userMessageId: params.userMessageId,
          assistantMessageId: createAssistantMessageResult.message.id,
          mode: params.mode,
          riskLevel: params.riskLevel,
          riskScore: params.riskScore,
          analysisConfidence: params.analysisConfidence,
          confidenceNote: params.confidenceNote,
          userExplanation: params.userExplanation,
          internalExplanation: params.internalExplanation,
          summary: params.summary,
          suspiciousSigns: params.suspiciousSigns,
          evidence: params.evidence,
          recommendations: params.recommendations,
          followUpQuestions: params.followUpQuestions,
          providerName: params.providerName,
          modelName: params.modelName,
          retrievalCount: params.retrievalCount,
          latencyMs: params.latencyMs,
        },
        tx,
      );

      await this.updateConversationSnapshot(
        {
          conversationId: params.conversationId,
          summary: params.summary,
          activeTopic: params.activeTopic,
          riskLevel: params.riskLevel,
          riskScore: params.riskScore,
        },
        tx,
      );

      return createdAnalysisResult;
    });

    return {
      assistantMessage: createAssistantMessageResult.message,
      assistantMessageOrder: createAssistantMessageResult.messageOrder,
      analysisResult,
    };
  }
}
