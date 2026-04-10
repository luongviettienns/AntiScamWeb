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
import { prisma } from "./config/prisma.js";
import { resetTestDatabase } from "./integration/test-db.js";
import { createScamReportRouter } from "./modules/scam-reports/scam-report.routes.js";
import { ScamReportRepository } from "./modules/scam-reports/scam-report.repository.js";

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

  async analyzeMessage() {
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
    scamReportRouter: createScamReportRouter(),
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

async function register(baseUrl: string, name: string, email: string) {
  const response = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
    },
    body: JSON.stringify({
      name,
      email,
      password: "StrongPass123!",
    }),
  });

  assert.equal(response.status, 201);
  return response.json();
}

test("integration: canonical approved phone knowledge keeps aggregate summary and only top 3 latest reports", async () => {
  await withServer(async (baseUrl) => {
    const userRegisterPayload = await register(baseUrl, "Integration User", "knowledge-user@example.com");
    const userAccessToken = userRegisterPayload.data.tokens.accessToken as string;

    const adminRegisterPayload = await register(baseUrl, "Integration Admin", "knowledge-admin@example.com");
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
        email: "knowledge-admin@example.com",
        password: "StrongPass123!",
      }),
    });

    assert.equal(adminLoginResponse.status, 200);
    const adminAccessToken = (await adminLoginResponse.json()).data.tokens.accessToken as string;

    const details = [
      "Report 1: giả danh shipper yêu cầu cọc giữ đơn hàng.",
      "Report 2: thúc ép chuyển khoản ngay trong 5 phút.",
      "Report 3: gửi đường link lạ để xác nhận đơn hàng.",
      "Report 4: yêu cầu cung cấp OTP sau khi gọi xác minh.",
    ];

    for (let index = 0; index < details.length; index += 1) {
      const createReportResponse = await fetch(`${baseUrl}/api/scam-reports`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${userAccessToken}`,
        },
        body: JSON.stringify({
          phoneNumber: "0912 345 678",
          scamTactic: `Thủ đoạn ${index + 1}`,
          details: details[index],
        }),
      });

      assert.equal(createReportResponse.status, 201);
      const reportId = (await createReportResponse.json()).data.id as string;

      const approveReportResponse = await fetch(`${baseUrl}/api/scam-reports/admin/${reportId}/approve`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${adminAccessToken}`,
        },
        body: JSON.stringify({
          reviewNote: `Review ${index + 1}`,
          moderationSummary: `Moderation summary ${index + 1}`,
          primaryScamTactic: `Thủ đoạn ${index + 1}`,
        }),
      });

      assert.equal(approveReportResponse.status, 200);
    }

    const approvedPhone = await prisma.approvedScamPhone.findUnique({
      where: { normalizedPhone: "0912345678" },
    });

    assert.ok(approvedPhone?.knowledgeDocumentId);

    const knowledgeDocument = await prisma.knowledgeDocument.findUnique({
      where: { id: approvedPhone!.knowledgeDocumentId! },
    });

    assert.ok(knowledgeDocument);
    assert.match(knowledgeDocument?.contentRaw ?? "", /Tổng số báo cáo đã duyệt: 4/);
    assert.match(knowledgeDocument?.contentRaw ?? "", /Báo cáo gần nhất #1/);
    assert.match(knowledgeDocument?.contentRaw ?? "", /Báo cáo gần nhất #2/);
    assert.match(knowledgeDocument?.contentRaw ?? "", /Báo cáo gần nhất #3/);
    assert.doesNotMatch(knowledgeDocument?.contentRaw ?? "", /Báo cáo gần nhất #4/);
    assert.doesNotMatch(knowledgeDocument?.contentRaw ?? "", /Report 1: giả danh shipper yêu cầu cọc giữ đơn hàng\./);
    assert.match(knowledgeDocument?.contentRaw ?? "", /Report 2: thúc ép chuyển khoản ngay trong 5 phút\./);
    assert.match(knowledgeDocument?.contentRaw ?? "", /Report 3: gửi đường link lạ để xác nhận đơn hàng\./);
    assert.match(knowledgeDocument?.contentRaw ?? "", /Report 4: yêu cầu cung cấp OTP sau khi gọi xác minh\./);
  });
});
