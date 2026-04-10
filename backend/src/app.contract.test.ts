import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import jwt from "jsonwebtoken";
import type { GroundingProviderName, GroundingSourceType } from "./modules/analysis/analysis.types.js";
import { createAnalysisRouter } from "./modules/analysis/analysis.routes.js";
import { createAuthRouter } from "./modules/auth/auth.routes.js";
import { createBenchmarkRouter } from "./modules/benchmark/benchmark.routes.js";
import { createConversationRouter } from "./modules/conversations/conversation.routes.js";
import { env } from "./config/env.js";
import { createEvaluationsRouter } from "./modules/evaluations/evaluations.routes.js";
import { errorMiddleware } from "./middleware/error.middleware.js";
import { createKnowledgeRouter } from "./modules/knowledge/knowledge.routes.js";
import { createMetricsRouter } from "./modules/metrics/metrics.routes.js";
import { createRetrievalRouter } from "./modules/retrieval/retrieval.routes.js";
import { sendSuccess } from "./utils/api-response.js";

type MockConversation = {
  id: string;
  userId: string;
  title: string;
  summary: string | null;
  activeTopic: string | null;
  lastRiskLevel: "LOW" | "MEDIUM" | "HIGH" | null;
  lastRiskScore: number | null;
  lastMessageAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

type MockMessage = {
  id: string;
  senderType: "USER" | "ASSISTANT";
  content: string;
  createdAt: Date;
  assistantAnalyses: Array<{
    summary?: string;
    riskLevel: "LOW" | "MEDIUM" | "HIGH";
    riskScore: number;
    confidenceNote?: string | null;
    suspiciousSigns?: string[];
    evidence?: object[];
    recommendations?: string[];
    followUpQuestions?: string[];
    providerName?: string;
    modelName?: string;
    retrievalCount?: number;
    latencyMs?: number | null;
  }>;
};

type MockRiskLevel = "LOW" | "MEDIUM" | "HIGH";

function createAccessToken(userId = "user_001") {
  return jwt.sign(
    {
      sub: userId,
      email: "user_001@example.com",
      role: "USER",
    },
    env.JWT_SECRET,
  );
}

function createMockAuthService() {
  return {
    async register(payload: { name: string; email: string; password: string }) {
      assert.equal(payload.password, "StrongPass123!");
      return {
        user: {
          id: "user_001",
          name: payload.name,
          email: payload.email,
          role: "USER" as const,
          status: "ACTIVE" as const,
        },
        tokens: {
          accessToken: createAccessToken(),
          refreshToken: "refresh_token_001",
        },
      };
    },
    async login(payload: { email: string; password: string }) {
      assert.equal(payload.email, "user_001@example.com");
      assert.equal(payload.password, "StrongPass123!");
      return {
        user: {
          id: "user_001",
          name: "Test User",
          email: payload.email,
          role: "USER" as const,
          status: "ACTIVE" as const,
        },
        tokens: {
          accessToken: createAccessToken(),
          refreshToken: "refresh_token_001_refresh_token_001_refresh_token",
        },
      };
    },
    async refresh(payload: { refreshToken: string }) {
      assert.equal(payload.refreshToken, "refresh_token_001_refresh_token_001_refresh_token");
      return {
        user: {
          id: "user_001",
          name: "Test User",
          email: "user_001@example.com",
          role: "USER" as const,
          status: "ACTIVE" as const,
        },
        tokens: {
          accessToken: createAccessToken(),
          refreshToken: "refresh_token_002_refresh_token_002_refresh_token",
        },
      };
    },
    async logout(payload: { refreshToken: string }) {
      assert.equal(payload.refreshToken, "refresh_token_001_refresh_token_001_refresh_token");
      return {
        loggedOut: true,
      };
    },
    async getProfile(userId: string) {
      assert.equal(userId, "user_001");
      return {
        id: "user_001",
        name: "Test User",
        email: "user_001@example.com",
        role: "USER" as const,
        status: "ACTIVE" as const,
      };
    },
  };
}

function createMockConversationService() {
  const now = new Date("2026-04-03T10:00:00.000Z");
  const conversation: MockConversation = {
    id: "conv_test_001",
    userId: "user_001",
    title: "Kiem tra tin nhan nghi lua dao",
    summary: "Hoi thoai dang xoay quanh mot yeu cau chuyen tien dat coc.",
    activeTopic: "advance_payment_scam",
    lastRiskLevel: "HIGH",
    lastRiskScore: 89,
    lastMessageAt: now,
    deletedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  return {
    async createConversation(_userId: string, title?: string) {
      return {
        ...conversation,
        title: title ?? "Cuoc hoi thoai moi",
        summary: null,
        activeTopic: null,
        lastRiskLevel: null,
        lastRiskScore: null,
      };
    },
    async listConversations(_userId: string) {
      return [conversation];
    },
    async getConversation(_userId: string, conversationId: string) {
      if (conversationId !== conversation.id) {
        const { AppError } = await import("./utils/app-error.js");
        throw new AppError(404, "NOT_FOUND", "Conversation not found");
      }

      return conversation;
    },
    async updateConversation(_userId: string, conversationId: string, title: string) {
      if (conversationId !== conversation.id) {
        const { AppError } = await import("./utils/app-error.js");
        throw new AppError(404, "NOT_FOUND", "Conversation not found");
      }

      return {
        ...conversation,
        title,
      };
    },
    async deleteConversation(_userId: string, conversationId: string) {
      if (conversationId !== conversation.id) {
        const { AppError } = await import("./utils/app-error.js");
        throw new AppError(404, "NOT_FOUND", "Conversation not found");
      }

      return {
        id: conversationId,
        deleted: true,
      };
    },
  };
}

function createMockMessageService() {
  const now = new Date("2026-04-03T10:05:00.000Z");
  const messages: MockMessage[] = [
    {
      id: "msg_101",
      senderType: "USER",
      content: "Ho bao toi chuyen khoan truoc de giu cho nhan qua",
      createdAt: now,
      assistantAnalyses: [],
    },
    {
      id: "msg_102",
      senderType: "ASSISTANT",
      content: "Tinh huong nay co dau hieu lua dao ro rang. Khong nen chuyen tien truoc.",
      createdAt: new Date("2026-04-03T10:05:02.000Z"),
      assistantAnalyses: [
        {
          summary: "Tinh huong nay co dau hieu lua dao ro rang.",
          riskLevel: "HIGH",
          riskScore: 89,
          confidenceNote: "Da doi chieu nguon web va can than trong o muc cao.",
          suspiciousSigns: ["Yeu cau chuyen tien truoc"],
          evidence: [
            {
              title: "Canh bao gia mao ngan hang",
              sourceName: "sbv.gov.vn",
              sourceUrl: "https://www.sbv.gov.vn/canh-bao",
              excerpt: "Nguon duoc grounding tu truy van Serper.",
              trustScore: 0.92,
              sourceType: "OFFICIAL" as GroundingSourceType,
              searchQuery: "xac minh giao dich bat thuong",
              grounded: true,
            },
          ],
          recommendations: ["Khong chuyen tien"],
          followUpQuestions: ["Ban da chuyen tien chua?"],
          providerName: "google",
          modelName: "gemini-3-flash-preview",
          retrievalCount: 3,
          latencyMs: 1840,
        },
      ],
    },
  ];

  return {
    async createMessage(_userId: string, conversationId: string, payload: { content: string; mode: string; attachments: object[] }) {
      if (conversationId !== "conv_test_001") {
        const { AppError } = await import("./utils/app-error.js");
        throw new AppError(404, "NOT_FOUND", "Conversation not found");
      }

      assert.ok(["auto", "rag_context", "research"].includes(payload.mode));

      return {
        messageId: "msg_101",
        assistantMessageId: "msg_102",
        analysisId: "analysis_001",
        analysis: {
          summary: "Tinh huong co dau hieu yeu cau chuyen tien truoc de nhan loi ich khong ro rang.",
          riskLevel: "HIGH" as MockRiskLevel,
          riskScore: 89,
          analysisConfidence: 0.89,
          confidenceNote: "Canh bao muc cao, nen xac minh them danh tinh nguoi gui va tuyet doi khong chuyen tien.",
          userExplanation: "Canh bao muc cao, nen xac minh them danh tinh nguoi gui va tuyet doi khong chuyen tien.",
          internalExplanation: "provider=google | mode=rag_context | evidenceStrength=strong | analysisTrustScore=0.89 | usedGrounding=false",
          suspiciousSigns: ["Yeu cau chuyen tien truoc", "Hua hen nhan qua hoac giu cho"],
          evidence: [
            {
              title: "Canh bao chuyen tien dat coc gia mao",
              excerpt: "Khong chuyen tien truoc cho cac loi hua nhan qua hoac uu dai chua xac minh.",
              sourceUrl: "https://example.com/canh-bao",
              trustScore: 95,
            },
          ],
          recommendations: ["Khong chuyen tien", "Xac minh danh tinh nguoi gui", "Giu lai bang chung hoi thoai"],
          followUpQuestions: ["Ban da chuyen tien hoac gui OTP chua?"],
        },
        usage: {
          retrievalCount: 3,
          model: "gemini-3-flash-preview",
          latencyMs: 1840,
          grounding: {
            used: payload.mode === "research",
            provider: (payload.mode === "research" ? "serper" : null) as GroundingProviderName | null,
            searchQueries: payload.mode === "research" ? ["xac minh giao dich bat thuong"] : [],
            sources:
              payload.mode === "research"
                ? [
                    {
                      title: "Canh bao gia mao ngan hang",
                      sourceName: "sbv.gov.vn",
                      sourceUrl: "https://www.sbv.gov.vn/canh-bao",
                      excerpt: "Nguon duoc grounding tu Google Search.",
                      trustScore: 0.92,
                      sourceType: "OFFICIAL" as GroundingSourceType,
                      searchQuery: "xac minh giao dich bat thuong",
                      grounded: true,
                    },
                  ]
                : [],
          },
        },
      };
    },
    async listMessages(_userId: string, conversationId: string, query: { cursor?: string; limit: number }) {
      if (conversationId !== "conv_test_001") {
        const { AppError } = await import("./utils/app-error.js");
        throw new AppError(404, "NOT_FOUND", "Conversation not found");
      }

      const startIndex = query.cursor ? messages.findIndex((message) => message.id === query.cursor) + 1 : 0;
      const slice = messages.slice(Math.max(startIndex, 0), Math.max(startIndex, 0) + query.limit);

      return {
        items: slice.map((message) => ({
          id: message.id,
          senderType: message.senderType,
          content: message.content,
          analysis:
            message.senderType === "ASSISTANT" && message.assistantAnalyses[0]
                ? {
                    summary: message.assistantAnalyses[0].summary ?? "Tinh huong nay co dau hieu lua dao ro rang.",
                    riskLevel: message.assistantAnalyses[0].riskLevel,
                    riskScore: message.assistantAnalyses[0].riskScore,
                    analysisConfidence: 0.89,
                    confidenceNote: message.assistantAnalyses[0].confidenceNote ?? null,
                    userExplanation: message.assistantAnalyses[0].confidenceNote ?? null,
                    internalExplanation: "provider=google | mode=rag_context | evidenceStrength=strong | analysisTrustScore=0.89 | usedGrounding=false",
                    suspiciousSigns: message.assistantAnalyses[0].suspiciousSigns ?? [],
                    evidence: message.assistantAnalyses[0].evidence ?? [],
                    recommendations: message.assistantAnalyses[0].recommendations ?? [],
                    followUpQuestions: message.assistantAnalyses[0].followUpQuestions ?? [],
                  }
              : undefined,
          usage:
            message.senderType === "ASSISTANT" && message.assistantAnalyses[0]
              ? {
                  retrievalCount: message.assistantAnalyses[0].retrievalCount ?? 0,
                  model: message.assistantAnalyses[0].modelName ?? "gemini-3-flash-preview",
                  latencyMs: message.assistantAnalyses[0].latencyMs ?? 0,
                  grounding: {
                    used: true,
                    provider: "serper" as GroundingProviderName,
                    searchQueries: ["xac minh giao dich bat thuong"],
                    sources: (message.assistantAnalyses[0].evidence ?? []) as Array<{
                      title: string;
                      sourceName: string;
                      sourceUrl: string;
                      excerpt: string;
                      trustScore: number;
                      sourceType: GroundingSourceType;
                      searchQuery: string;
                      grounded: boolean;
                    }>,
                  },
                }
              : undefined,
          createdAt: message.createdAt,
        })),
        pagination: {
          cursor: null,
          hasMore: false,
        },
      };
    },
  };
}

function createMockAnalysisPreviewService() {
  return {
    async preview(
      userId: string | null,
      payload: { content: string; mode: "auto" | "prompt_only" | "rag" | "rag_context" | "research"; conversationId?: string },
    ) {
      assert.equal(userId, "user_001");
      assert.equal(payload.mode, "rag");
      assert.equal(payload.content, "Toi nhan duoc link xac minh tai khoan ngan hang");

      return {
        promptPreview: {
          mode: "RAG" as const,
          profile: {
            interactionType: "suspicious_check" as const,
            riskPosture: "urgent" as const,
            evidencePolicy: "normal" as const,
            responseDepth: "standard" as const,
          },
          adaptationReasons: [
            "Detected suspicious banking pattern.",
            "High-trust evidence is available.",
          ],
          conversationSummary: null,
          activeTopic: null,
          recentMessages: [],
          evidence: [
            {
              title: "Canh bao gia mao ngan hang",
              category: "bank_impersonation",
              sourceName: "Ngan hang A",
              sourceUrl: "https://example.com/warning",
              trustScore: 0.98,
              excerpt: "Khong dang nhap tai khoan qua lien ket la.",
            },
          ],
        },
        analysis: {
          summary: "Co dau hieu gia mao de danh cap thong tin dang nhap.",
          riskLevel: "HIGH" as const,
          riskScore: 91,
          analysisConfidence: 0.91,
          confidenceNote: "Can xac minh URL va khong nhap thong tin dang nhap vao link la.",
          userExplanation: "Can xac minh URL va khong nhap thong tin dang nhap vao link la.",
          internalExplanation: "provider=google | mode=rag | evidenceStrength=strong | analysisTrustScore=0.91 | usedGrounding=false",
          fallbackReason: null,
          trustAssessment: {
            evidenceStrength: "strong" as const,
            analysisTrustScore: 0.91,
            trustExplanation: "Nguồn tham chiếu đủ mạnh để đưa ra khuyến nghị rõ ràng hơn.",
          },
          suspiciousSigns: ["Yeu cau dang nhap qua link la"],
          evidence: [],
          recommendations: ["Khong mo link", "Kiem tra domain chinh thuc"],
          followUpQuestions: ["Ban co the gui nguyen van duong link khong?"],
        },
        usage: {
          retrievalCount: 1,
          model: "gemini-3-flash-preview",
          latencyMs: 1200,
          grounding: {
            used: false,
            provider: null,
            searchQueries: [],
            sources: [],
          },
        },
      };
    },
  };
}

function createMockKnowledgeService() {
  return {
    async create(payload: {
      title: string;
      sourceType: "OFFICIAL" | "NEWS" | "COMMUNITY" | "INTERNAL" | "FAQ";
      sourceName?: string | null;
      sourceUrl?: string | null;
      category: string;
      content: string;
      trustScore: number;
      language: string;
      publishedAt?: string | null;
      verificationStatus?: "UNVERIFIED" | "PARTIALLY_VERIFIED" | "VERIFIED";
      editorNote?: string | null;
    }) {
      assert.equal(payload.sourceType, "OFFICIAL");
      return {
        id: "doc_001",
        title: payload.title,
        status: "ACTIVE" as const,
        chunkCount: 2,
        createdAt: new Date("2026-04-03T10:10:00.000Z"),
      };
    },
    async list(_query: { limit: number; cursor?: string; status?: "DRAFT" | "ACTIVE" | "ARCHIVED" }) {
      return {
        items: [
          {
            id: "doc_001",
            title: "Canh bao gia mao ngan hang",
            status: "ACTIVE" as const,
            chunkCount: 2,
            createdAt: new Date("2026-04-03T10:10:00.000Z"),
            updatedAt: new Date("2026-04-03T10:10:00.000Z"),
          },
        ],
        pagination: {
          cursor: null,
          hasMore: false,
        },
      };
    },
    async getById(id: string) {
      assert.equal(id, "doc_001");
      return {
        id,
        title: "Canh bao gia mao ngan hang",
        sourceType: "OFFICIAL" as const,
        sourceName: "Ngan hang A",
        sourceUrl: "https://example.com/warning",
        category: "bank_impersonation",
        content: "Khong dang nhap qua link la.",
        trustScore: 0.98,
        language: "vi",
        status: "ACTIVE" as const,
        publishedAt: null,
        verificationStatus: "VERIFIED" as const,
        editorNote: "Reviewed by knowledge curator.",
        chunkCount: 2,
        chunks: [
          {
            id: "chunk_001",
            chunkIndex: 0,
            content: "Khong dang nhap qua link la.",
            metadata: {
              length: 29,
              verificationStatus: "VERIFIED",
              editorNote: "Reviewed by knowledge curator.",
            },
          },
        ],
        createdAt: new Date("2026-04-03T10:10:00.000Z"),
        updatedAt: new Date("2026-04-03T10:10:00.000Z"),
      };
    },
    async update(id: string, payload: { title?: string }) {
      assert.equal(id, "doc_001");
      return {
        id,
        title: payload.title ?? "Canh bao gia mao ngan hang",
        status: "ACTIVE" as const,
        chunkCount: 2,
        updatedAt: new Date("2026-04-03T10:12:00.000Z"),
      };
    },
    async remove(id: string) {
      assert.equal(id, "doc_001");
      return {
        id,
        deleted: true,
      };
    },
    async reindex(id: string) {
      assert.equal(id, "doc_001");
      return {
        id,
        chunkCount: 2,
        reindexed: true,
        vectorIndexed: false,
      };
    },
  };
}

function createMockRetrievalService() {
  return {
    async search(payload: {
      query: string;
      topK: number;
      strategy?: "lexical" | "semantic" | "hybrid";
      filters?: {
        sourceTypes?: Array<"OFFICIAL" | "NEWS" | "COMMUNITY" | "INTERNAL" | "FAQ">;
        categories?: string[];
      };
    }) {
      assert.equal(payload.topK, 5);
      assert.equal(payload.strategy, "hybrid");
      return [
        {
          documentId: "doc_001",
          chunkId: "chunk_001",
          title: "Canh bao gia mao ngan hang",
          semanticScore: 0.91,
          finalScore: 0.93,
          snippet: "Khong dang nhap tai khoan qua lien ket la.",
          sourceType: "OFFICIAL" as const,
          trustScore: 0.98,
          sourceTrustScore: 0.98,
          freshnessScore: 0.88,
          matchScore: 0.91,
          contextFitScore: 1,
          finalTrustScore: 0.95,
          trustReasons: ["sourceTrustScore=0.98", "freshnessScore=0.88"],
          retrievalMethod: "lexical" as const,
          matchedTerms: ["ngan", "hang"],
        },
      ];
    },
  };
}

function createMockMetricsService() {
  return {
    async getSummary() {
      return {
        conversationCount: 12,
        messageCount: 48,
        analysisCount: 24,
        avgLatencyMs: 1725.5,
        avgRiskScore: 64.4,
      };
    },
  };
}

function createMockBenchmarkService() {
  return {
    async testMode(mode: "prompt_only" | "rag" | "rag_context" | "research" | "semantic" | "hybrid") {
      return {
        mode,
        accuracy:
          mode === "research" ? 0.93
            : mode === "hybrid" ? 0.92
            : mode === "rag_context" ? 0.9
            : mode === "semantic" ? 0.88
            : mode === "rag" ? 0.89
            : 0.72,
        total: 18,
        correct:
          mode === "research" ? 17
            : mode === "hybrid" ? 17
            : mode === "rag_context" ? 16
            : mode === "semantic" ? 16
            : mode === "rag" ? 16
            : 13,
        confusionMatrix: {
          truePositive: mode === "research" || mode === "hybrid" ? 10 : mode === "prompt_only" ? 7 : 9,
          falsePositive: mode === "prompt_only" ? 3 : 1,
          falseNegative: mode === "research" || mode === "hybrid" ? 0 : mode === "prompt_only" ? 3 : 1,
        },
        retrievalHitRate:
          mode === "prompt_only" ? 0
            : mode === "research" ? 0.94
            : mode === "hybrid" ? 0.93
            : mode === "semantic" ? 0.88
            : 0.9,
        topicMatchRate:
          mode === "prompt_only" ? 0
            : mode === "research" ? 0.89
            : mode === "hybrid" ? 0.88
            : mode === "semantic" ? 0.82
            : 0.85,
        trustWeightedAccuracy:
          mode === "research" ? 0.9
            : mode === "hybrid" ? 0.89
            : mode === "prompt_only" ? 0.58
            : mode === "semantic" ? 0.81
            : 0.84,
        results: [
          {
            id: "prize-001",
            text: "Chuc mung ban da trung thuong...",
            expected: "HIGH" as const,
            actual: "HIGH" as const,
            correct: true,
            riskScore: 91,
            retrievalCount: mode === "prompt_only" ? 0 : 2,
            topEvidenceTitle: mode === "prompt_only" ? null : "Canh bao gia mao ngan hang",
            topEvidenceTopic: mode === "prompt_only" ? null : "bank_impersonation",
            topEvidenceTrust: mode === "prompt_only" ? null : 0.94,
            retrievalMatched: mode !== "prompt_only",
          },
        ],
      };
    },
    async runBenchmark() {
      return {
        prompt_only: await this.testMode("prompt_only"),
        rag: await this.testMode("rag"),
        rag_context: await this.testMode("rag_context"),
        research: await this.testMode("research"),
        semantic: await this.testMode("semantic"),
        hybrid: await this.testMode("hybrid"),
      };
    },
  };
}

function createMockEvaluationsService() {
  return {
    async createRun(payload: { name: string; mode: "prompt_only" | "rag" | "rag_context" | "research"; datasetName: string }) {
      assert.equal(payload.mode, "research");
      return {
        runId: "run_001",
        status: "PENDING" as const,
      };
    },
    async listResults() {
      return {
        items: [
          {
            runId: "run_001",
            name: "benchmark-research-v1",
            mode: "RESEARCH" as const,
            datasetName: "scam-dataset-v1",
            status: "COMPLETED" as const,
            accuracy: 0.91,
            highRiskRecall: 1,
            lowRiskFalseAlertRate: 0.12,
            trustAlignedDecisionRate: 0.88,
            createdAt: new Date("2026-04-03T10:15:00.000Z"),
          },
        ],
      };
    },
  };
}

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.get("/health", (_req, res) => {
    return sendSuccess(res, {
      status: "ok",
      service: "backend",
    });
  });
  app.use(
    "/api/auth",
    createAuthRouter(createMockAuthService()),
  );
  app.use("/api/analysis", createAnalysisRouter(createMockAnalysisPreviewService()));
  app.use("/api/benchmark", createBenchmarkRouter(createMockBenchmarkService()));
  app.use("/api/evaluations", createEvaluationsRouter(createMockEvaluationsService()));
  app.use("/api/knowledge", createKnowledgeRouter(createMockKnowledgeService()));
  app.use("/api/metrics", createMetricsRouter(createMockMetricsService()));
  app.use("/api/retrieval", createRetrievalRouter(createMockRetrievalService()));
  app.use(
    "/api/conversations",
    createConversationRouter(createMockConversationService(), createMockMessageService()),
  );
  app.use(errorMiddleware);
  return app;
}

async function withServer<T>(run: (baseUrl: string) => Promise<T>) {
  const app = createTestApp();
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    return await run(baseUrl);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => {
        if (error) reject(error);
        else resolve();
      });
    });
  }
}

test("POST /api/conversations returns envelope and created conversation", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/conversations`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${createAccessToken()}`,
      },
      body: JSON.stringify({
        title: "Kiem tra link ngan hang gia",
      }),
    });

    assert.equal(response.status, 201);
    const payload = await response.json();
    assert.equal(payload.success, true);
    assert.equal(payload.error, null);
    assert.equal(payload.data.title, "Kiem tra link ngan hang gia");
    assert.equal(payload.data.summary, null);
  });
});

test("POST /api/conversations/:id/messages returns structured analysis contract", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/conversations/conv_test_001/messages`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${createAccessToken()}`,
      },
      body: JSON.stringify({
        content: "Ho bao toi chuyen khoan truoc de giu cho nhan qua",
        mode: "rag_context",
        attachments: [],
      }),
    });

    assert.equal(response.status, 201);
    const payload = await response.json();
    assert.equal(payload.success, true);
    assert.equal(payload.data.analysis.riskLevel, "HIGH");
    assert.equal(payload.data.analysis.riskScore, 89);
    assert.equal(payload.data.usage.retrievalCount, 3);
    assert.equal(payload.data.usage.model, "gemini-3-flash-preview");
    assert.equal(payload.data.usage.grounding.used, false);
    assert.ok(Array.isArray(payload.data.analysis.evidence));
    assert.ok(Array.isArray(payload.data.analysis.recommendations));
  });
});

test("POST /api/conversations/:id/messages accepts research mode and returns grounding metadata", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/conversations/conv_test_001/messages`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${createAccessToken()}`,
      },
      body: JSON.stringify({
        content: "Hay research giup toi link xac minh tai khoan ngan hang nay",
        mode: "research",
        attachments: [],
      }),
    });

    assert.equal(response.status, 201);
    const payload = await response.json();
    assert.equal(payload.success, true);
    assert.equal(payload.data.usage.grounding.used, true);
    assert.equal(payload.data.usage.grounding.sources.length, 1);
    assert.equal(payload.data.usage.grounding.sources[0].sourceType, "OFFICIAL");
  });
});

test("GET /api/conversations/:id/messages returns ordered chat history", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/conversations/conv_test_001/messages?limit=2`, {
      headers: {
        authorization: `Bearer ${createAccessToken()}`,
      },
    });

    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.success, true);
    assert.equal(payload.data.items.length, 2);
    assert.equal(payload.data.items[0].senderType, "USER");
    assert.equal(payload.data.items[1].senderType, "ASSISTANT");
    assert.equal(payload.data.items[1].analysis.riskLevel, "HIGH");
    assert.equal(payload.data.items[1].analysis.summary, "Tinh huong nay co dau hieu lua dao ro rang.");
    assert.equal(payload.data.items[1].usage.grounding.used, true);
    assert.equal(payload.data.items[1].usage.grounding.provider, "serper");
    assert.equal(payload.data.items[1].usage.grounding.sources.length, 1);
  });
});

test("PATCH /api/conversations/:id updates conversation title", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/conversations/conv_test_001`, {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${createAccessToken()}`,
      },
      body: JSON.stringify({
        title: "Kiem tra link ngan hang gia",
      }),
    });

    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.success, true);
    assert.equal(payload.data.title, "Kiem tra link ngan hang gia");
  });
});

test("DELETE /api/conversations/:id soft deletes conversation", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/conversations/conv_test_001`, {
      method: "DELETE",
      headers: {
        authorization: `Bearer ${createAccessToken()}`,
      },
    });

    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.success, true);
    assert.deepEqual(payload.data, {
      id: "conv_test_001",
      deleted: true,
    });
  });
});

test("POST /api/conversations/:id/messages rejects invalid body with VALIDATION_ERROR", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/conversations/conv_test_001/messages`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${createAccessToken()}`,
      },
      body: JSON.stringify({
        content: "",
        mode: "invalid_mode",
      }),
    });

    assert.equal(response.status, 400);
    const payload = await response.json();
    assert.equal(payload.success, false);
    assert.equal(payload.error.code, "VALIDATION_ERROR");
  });
});

test("GET /api/conversations/:id/messages returns NOT_FOUND for unknown conversation", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/conversations/conv_missing/messages`, {
      headers: {
        authorization: `Bearer ${createAccessToken()}`,
      },
    });

    assert.equal(response.status, 404);
    const payload = await response.json();
    assert.equal(payload.success, false);
    assert.equal(payload.error.code, "NOT_FOUND");
  });
});

test("POST /api/auth/register returns user and tokens", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        name: "Test User",
        email: "user_001@example.com",
        password: "StrongPass123!",
      }),
    });

    assert.equal(response.status, 201);
    const payload = await response.json();
    assert.equal(payload.success, true);
    assert.equal(payload.data.user.email, "user_001@example.com");
    assert.ok(payload.data.tokens.accessToken);
    assert.ok(payload.data.tokens.refreshToken);
  });
});

test("POST /api/auth/login returns user and tokens", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        email: "user_001@example.com",
        password: "StrongPass123!",
      }),
    });

    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.success, true);
    assert.equal(payload.data.user.role, "USER");
    assert.ok(payload.data.tokens.accessToken);
  });
});

test("GET /api/auth/me returns current user profile", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/auth/me`, {
      headers: {
        authorization: `Bearer ${createAccessToken()}`,
      },
    });

    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.success, true);
    assert.equal(payload.data.id, "user_001");
    assert.equal(payload.data.status, "ACTIVE");
  });
});

test("POST /api/auth/refresh rotates tokens", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/auth/refresh`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        refreshToken: "refresh_token_001_refresh_token_001_refresh_token",
      }),
    });

    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.success, true);
    assert.equal(payload.data.user.email, "user_001@example.com");
    assert.ok(payload.data.tokens.accessToken);
    assert.equal(payload.data.tokens.refreshToken, "refresh_token_002_refresh_token_002_refresh_token");
  });
});

test("POST /api/auth/logout revokes refresh token", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/auth/logout`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        refreshToken: "refresh_token_001_refresh_token_001_refresh_token",
      }),
    });

    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.success, true);
    assert.equal(payload.data.loggedOut, true);
  });
});

test("POST /api/analysis/preview returns prompt preview and analysis output", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/analysis/preview`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${createAccessToken()}`,
      },
      body: JSON.stringify({
        content: "Toi nhan duoc link xac minh tai khoan ngan hang",
        mode: "rag",
      }),
    });

    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.success, true);
    assert.equal(payload.data.analysis.riskLevel, "HIGH");
    assert.equal(payload.data.analysis.analysisConfidence, 0.91);
    assert.equal(payload.data.analysis.userExplanation, "Can xac minh URL va khong nhap thong tin dang nhap vao link la.");
    assert.match(payload.data.analysis.internalExplanation, /provider=google/);
    assert.equal(payload.data.usage.retrievalCount, 1);
    assert.equal(payload.data.promptPreview.profile.interactionType, "suspicious_check");
    assert.equal(payload.data.analysis.trustAssessment.evidenceStrength, "strong");
    assert.equal(payload.data.usage.grounding.used, false);
    assert.ok(Array.isArray(payload.data.promptPreview.adaptationReasons));
    assert.ok(Array.isArray(payload.data.promptPreview.evidence));
  });
});

test("POST /api/knowledge creates knowledge document", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/knowledge`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${createAccessToken()}`,
      },
      body: JSON.stringify({
        title: "Canh bao gia mao ngan hang",
        sourceType: "OFFICIAL",
        sourceName: "Ngan hang A",
        sourceUrl: "https://example.com/warning",
        category: "bank_impersonation",
        content: "Khong dang nhap qua link la.",
        trustScore: 0.98,
        language: "vi",
      }),
    });

    assert.equal(response.status, 201);
    const payload = await response.json();
    assert.equal(payload.success, true);
    assert.equal(payload.data.id, "doc_001");
    assert.equal(payload.data.chunkCount, 2);
  });
});

test("GET /api/knowledge returns paginated items", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/knowledge?limit=10`, {
      headers: {
        authorization: `Bearer ${createAccessToken()}`,
      },
    });

    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.success, true);
    assert.equal(payload.data.items.length, 1);
    assert.equal(payload.data.items[0].status, "ACTIVE");
  });
});

test("GET /api/knowledge/:id returns trust metadata inputs", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/knowledge/doc_001`, {
      headers: {
        authorization: `Bearer ${createAccessToken()}`,
      },
    });

    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.success, true);
    assert.equal(payload.data.verificationStatus, "VERIFIED");
    assert.equal(payload.data.editorNote, "Reviewed by knowledge curator.");
  });
});

test("POST /api/retrieval/search returns hybrid retrieval results", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/retrieval/search`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${createAccessToken()}`,
      },
      body: JSON.stringify({
        query: "xac minh tai khoan ngan hang qua link",
        topK: 5,
        strategy: "hybrid",
        filters: {
          sourceTypes: ["OFFICIAL"],
          categories: ["bank_impersonation"],
        },
      }),
    });

    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.success, true);
    assert.equal(payload.data[0].documentId, "doc_001");
    assert.equal(payload.data[0].sourceType, "OFFICIAL");
    assert.equal(payload.data[0].sourceTrustScore, 0.98);
    assert.equal(payload.data[0].finalTrustScore, 0.95);
    assert.equal(payload.data[0].retrievalMethod, "lexical");
    assert.ok(Array.isArray(payload.data[0].matchedTerms));
    assert.ok(Array.isArray(payload.data[0].trustReasons));
  });
});

test("POST /api/benchmark/run compares prompt_only, rag, rag_context, research, semantic and hybrid", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/benchmark/run`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${createAccessToken()}`,
      },
      body: JSON.stringify({}),
    });

    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.success, true);
    assert.equal(payload.data.prompt_only.mode, "prompt_only");
    assert.equal(payload.data.rag.mode, "rag");
    assert.equal(payload.data.rag_context.mode, "rag_context");
    assert.equal(payload.data.research.mode, "research");
    assert.equal(payload.data.semantic.mode, "semantic");
    assert.equal(payload.data.hybrid.mode, "hybrid");
    assert.ok(payload.data.rag.accuracy > payload.data.prompt_only.accuracy);
    assert.ok(payload.data.research.accuracy >= payload.data.rag_context.accuracy);
    assert.ok(payload.data.hybrid.accuracy >= payload.data.semantic.accuracy);
    assert.equal(payload.data.rag.retrievalHitRate, 0.9);
    assert.equal(payload.data.rag.topicMatchRate, 0.85);
  });
});

test("GET /api/metrics/summary returns aggregated runtime metrics", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/metrics/summary`, {
      headers: {
        authorization: `Bearer ${createAccessToken()}`,
      },
    });

    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.success, true);
    assert.equal(payload.data.conversationCount, 12);
    assert.equal(payload.data.avgRiskScore, 64.4);
  });
});

test("POST /api/evaluations/run creates research evaluation run", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/evaluations/run`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${createAccessToken()}`,
      },
      body: JSON.stringify({
        name: "benchmark-research-v1",
        mode: "research",
        datasetName: "scam-dataset-v1",
      }),
    });

    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.success, true);
    assert.equal(payload.data.runId, "run_001");
    assert.equal(payload.data.status, "PENDING");
  });
});

test("GET /api/evaluations/results returns evaluation summaries", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/evaluations/results`, {
      headers: {
        authorization: `Bearer ${createAccessToken()}`,
      },
    });

    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.success, true);
    assert.equal(payload.data.items[0].mode, "RESEARCH");
    assert.equal(payload.data.items[0].accuracy, 0.91);
    assert.equal(payload.data.items[0].highRiskRecall, 1);
    assert.equal(payload.data.items[0].trustAlignedDecisionRate, 0.88);
  });
});

test("GET /api/conversations rejects missing bearer token", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/conversations`);

    assert.equal(response.status, 401);
    const payload = await response.json();
    assert.equal(payload.success, false);
    assert.equal(payload.error.code, "UNAUTHORIZED");
  });
});
