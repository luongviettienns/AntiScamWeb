import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { createApp } from "./app.js";
import { createConversationRouter } from "./modules/conversations/conversation.routes.js";
import { ConversationRepository } from "./modules/conversations/conversation.repository.js";
import { ConversationService } from "./modules/conversations/conversation.service.js";
import { MessageRepository } from "./modules/messages/message.repository.js";
import { MessageService } from "./modules/messages/message.service.js";
import { createAuthRouter } from "./modules/auth/auth.routes.js";
import { AuthRepository } from "./modules/auth/auth.repository.js";
import { AuthService } from "./modules/auth/auth.service.js";
import { ScamReportRepository } from "./modules/scam-reports/scam-report.repository.js";
import { prisma } from "./config/prisma.js";
import { resetTestDatabase } from "./integration/test-db.js";

class FakeGeminiService {
  client = null;

  get isConfigured() {
    return true;
  }

  async generateChatReply() {
    return {
      assistantContent: "Mình sẵn sàng hỗ trợ bạn.",
      activeTopic: null,
    };
  }

  async analyzeMessage(params?: { retrievedEvidence?: Array<{ title: string; category?: string }> }) {
    const hasInternalRegistryEvidence = params?.retrievedEvidence?.some((item) => item.category === "internal_registry");

    if (hasInternalRegistryEvidence) {
      return {
        summary: "Mình đã tham chiếu dữ liệu nội bộ đã được admin duyệt và nhận thấy số này có rủi ro cao.",
        riskLevel: "HIGH" as const,
        riskScore: 96,
        confidenceNote: "Có tham chiếu từ dữ liệu nội bộ đã được duyệt cùng với ngữ cảnh phân tích.",
        suspiciousSigns: ["Gia danh shipper yeu cau chuyen khoan"],
        evidence: [
          {
            title: "Approved scam phone registry",
            sourceType: "internal_registry",
            sourceUrl: null,
            trustScore: 1,
            excerpt: "Gia danh shipper, tao ap luc chuyen khoan de nhan hang.",
          },
        ],
        recommendations: ["Khong chuyen tien", "Chan so va canh bao nguoi than"],
        followUpQuestions: ["Ban co them anh chup man hinh khong?"],
        assistantContent: "Mình đã tham chiếu dữ liệu nội bộ đã được admin duyệt và nhận thấy số này có rủi ro cao.",
        activeTopic: "approved_scam_phone",
      };
    }

    return {
      summary: "Tin nhắn có dấu hiệu lừa đảo cần cảnh giác.",
      riskLevel: "HIGH" as const,
      riskScore: 90,
      confidenceNote: "Đây là kết quả test tích hợp với dữ liệu thật.",
      suspiciousSigns: ["Yêu cầu chuyển tiền trước"],
      evidence: [],
      recommendations: ["Không chuyển tiền", "Giữ bằng chứng"],
      followUpQuestions: ["Bạn đã chuyển tiền chưa?"],
      assistantContent: "Tin nhắn có dấu hiệu lừa đảo cần cảnh giác. Không chuyển tiền.",
      activeTopic: "advance_payment_scam",
    };
  }

  async analyzeMessageWithGrounding() {
    return this.analyzeMessage();
  }
}

beforeEach(async () => {
  await resetTestDatabase();
});

async function withServer<T>(run: (baseUrl: string) => Promise<T>) {
  const messageService = new MessageService(
    new MessageRepository(),
    new FakeGeminiService() as never,
    new ScamReportRepository(),
  );
  const app = createApp({
    authRouter: createAuthRouter(new AuthService(new AuthRepository())),
    conversationRouter: createConversationRouter(new ConversationService(new ConversationRepository()), messageService),
  });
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

async function registerAndLogin(baseUrl: string) {
  const registerResponse = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
    },
    body: JSON.stringify({
      name: "Integration User",
      email: "integration@example.com",
      password: "StrongPass123!",
    }),
  });

  assert.equal(registerResponse.status, 201);
  const registerPayload = await registerResponse.json();
  return registerPayload.data.tokens.accessToken as string;
}

test("integration: auth register/login/me persists user and refresh token", async () => {
  await withServer(async (baseUrl) => {
    const registerResponse = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        name: "Integration User",
        email: "integration@example.com",
        password: "StrongPass123!",
      }),
    });

    assert.equal(registerResponse.status, 201);
    const registerPayload = await registerResponse.json();
    const accessToken = registerPayload.data.tokens.accessToken as string;
    const refreshToken = registerPayload.data.tokens.refreshToken as string;

    const meResponse = await fetch(`${baseUrl}/api/auth/me`, {
      headers: {
        authorization: `Bearer ${accessToken}`,
      },
    });

    assert.equal(meResponse.status, 200);
    const mePayload = await meResponse.json();
    assert.equal(mePayload.data.email, "integration@example.com");

    const refreshResponse = await fetch(`${baseUrl}/api/auth/refresh`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({ refreshToken }),
    });

    assert.equal(refreshResponse.status, 200);
    const refreshPayload = await refreshResponse.json();
    assert.ok(refreshPayload.data.tokens.accessToken);
    assert.ok(refreshPayload.data.tokens.refreshToken);
    assert.notEqual(refreshPayload.data.tokens.refreshToken, refreshToken);

    const logoutResponse = await fetch(`${baseUrl}/api/auth/logout`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({ refreshToken: refreshPayload.data.tokens.refreshToken }),
    });

    assert.equal(logoutResponse.status, 200);
    const logoutPayload = await logoutResponse.json();
    assert.equal(logoutPayload.data.loggedOut, true);

    const user = await prisma.user.findUnique({
      where: { email: "integration@example.com" },
      include: { refreshTokens: true },
    });

    assert.ok(user);
    assert.equal(user?.refreshTokens.length, 2);
    assert.ok(user?.refreshTokens.every((token) => token.revokedAt !== null));
  });
});


test("integration: approved scam phone exact match becomes internal evidence for model reasoning", async () => {
  await withServer(async (baseUrl) => {
    const userAccessToken = await registerAndLogin(baseUrl);

    const adminRegisterResponse = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        name: "Integration Admin",
        email: "integration-admin@example.com",
        password: "StrongPass123!",
      }),
    });

    assert.equal(adminRegisterResponse.status, 201);
    const adminRegisterPayload = await adminRegisterResponse.json();
    const adminUserId = adminRegisterPayload.data.user.id as string;

    await prisma.user.update({
      where: { id: adminUserId },
      data: { role: "ADMIN" },
    });

    const adminLoginResponse = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        email: "integration-admin@example.com",
        password: "StrongPass123!",
      }),
    });

    assert.equal(adminLoginResponse.status, 200);
    const adminLoginPayload = await adminLoginResponse.json();
    const adminAccessToken = adminLoginPayload.data.tokens.accessToken as string;

    const createReportResponse = await fetch(`${baseUrl}/api/scam-reports`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${userAccessToken}`,
      },
      body: JSON.stringify({
        phoneNumber: "0987 654 321",
        scamTactic: "Gia danh shipper yeu cau chuyen khoan",
        details: "Doi tuong tao ap luc chuyen tien de nhan hang.",
      }),
    });

    assert.equal(createReportResponse.status, 201);
    const createReportPayload = await createReportResponse.json();
    const reportId = createReportPayload.data.id as string;

    const approveReportResponse = await fetch(`${baseUrl}/api/scam-reports/admin/${reportId}/approve`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${adminAccessToken}`,
      },
      body: JSON.stringify({
        reviewNote: "Da doi chieu voi bao cao noi bo.",
        moderationSummary: "Gia danh shipper, tao ap luc chuyen khoan de nhan hang.",
        primaryScamTactic: "Gia danh shipper yeu cau chuyen khoan",
      }),
    });

    assert.equal(approveReportResponse.status, 200);

    const approvedPhone = await prisma.approvedScamPhone.findUnique({
      where: { normalizedPhone: "0987654321" },
    });

    assert.ok(approvedPhone);
    assert.ok(approvedPhone?.knowledgeDocumentId);

    const knowledgeDocument = approvedPhone?.knowledgeDocumentId
      ? await prisma.knowledgeDocument.findUnique({
          where: { id: approvedPhone.knowledgeDocumentId },
          include: {
            chunks: {
              orderBy: { chunkIndex: "asc" },
            },
          },
        })
      : null;

    assert.ok(knowledgeDocument);
    assert.equal(knowledgeDocument?.category, "approved_scam_phone");
    assert.equal(knowledgeDocument?.sourceType, "INTERNAL");
    assert.match(knowledgeDocument?.contentRaw ?? "", /Tổng số báo cáo đã duyệt: 1/);
    assert.match(knowledgeDocument?.contentRaw ?? "", /Báo cáo gần nhất #1/);
    assert.ok((knowledgeDocument?.chunks.length ?? 0) > 0);

    const createConversationResponse = await fetch(`${baseUrl}/api/conversations`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${userAccessToken}`,
      },
      body: JSON.stringify({
        title: "Tra cuu so dien thoai",
      }),
    });

    assert.equal(createConversationResponse.status, 201);
    const createConversationPayload = await createConversationResponse.json();
    const conversationId = createConversationPayload.data.id as string;

    const createMessageResponse = await fetch(`${baseUrl}/api/conversations/${conversationId}/messages`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${userAccessToken}`,
      },
      body: JSON.stringify({
        content: "So 0987 654 321 co lua dao khong?",
        mode: "rag",
        attachments: [],
      }),
    });

    assert.equal(createMessageResponse.status, 201);
    const createMessagePayload = await createMessageResponse.json();

    assert.equal(createMessagePayload.data.analysis.riskLevel, "HIGH");
    assert.equal(createMessagePayload.data.usage.model, "gemini-3-flash-preview");
    assert.equal(createMessagePayload.data.usage.retrievalCount, 1);
    assert.match(
      createMessagePayload.data.analysis.summary as string,
      /du lieu noi bo/,
    );

    const analysis = await prisma.analysisResult.findUnique({
      where: { id: createMessagePayload.data.analysisId as string },
    });

    assert.ok(analysis);
    assert.equal(analysis?.providerName, "google");
    assert.equal(analysis?.modelName, "gemini-3-flash-preview");

    const evidence = Array.isArray(createMessagePayload.data.analysis.evidence)
      ? createMessagePayload.data.analysis.evidence
      : [];
    assert.ok(evidence.some((item: { sourceType?: string; title?: string }) => item.sourceType === "internal_registry" || item.title === "Approved scam phone registry"));
  });
});
