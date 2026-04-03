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
}

beforeEach(async () => {
  await resetTestDatabase();
});

async function withServer<T>(run: (baseUrl: string) => Promise<T>) {
  const messageService = new MessageService(new MessageRepository(), new FakeGeminiService() as never);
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
    const accessToken = await registerAndLogin(baseUrl);

    const meResponse = await fetch(`${baseUrl}/api/auth/me`, {
      headers: {
        authorization: `Bearer ${accessToken}`,
      },
    });

    assert.equal(meResponse.status, 200);
    const mePayload = await meResponse.json();
    assert.equal(mePayload.data.email, "integration@example.com");

    const user = await prisma.user.findUnique({
      where: { email: "integration@example.com" },
      include: { refreshTokens: true },
    });

    assert.ok(user);
    assert.equal(user?.refreshTokens.length, 1);
  });
});

test("integration: conversations and messages persist with analysis records", async () => {
  await withServer(async (baseUrl) => {
    const accessToken = await registerAndLogin(baseUrl);

    const createConversationResponse = await fetch(`${baseUrl}/api/conversations`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        title: "Kiem tra lua dao",
      }),
    });

    assert.equal(createConversationResponse.status, 201);
    const conversationPayload = await createConversationResponse.json();
    const conversationId = conversationPayload.data.id as string;

    const createMessageResponse = await fetch(`${baseUrl}/api/conversations/${conversationId}/messages`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        content: "Ho bao toi chuyen tien dat coc de nhan qua",
        mode: "rag_context",
        attachments: [],
      }),
    });

    assert.equal(createMessageResponse.status, 201);
    const messagePayload = await createMessageResponse.json();
    assert.equal(messagePayload.data.analysis.riskLevel, "HIGH");

    const conversation = await prisma.conversation.findUnique({
      where: { id: conversationId },
    });
    const messages = await prisma.message.findMany({
      where: { conversationId },
      orderBy: { messageOrder: "asc" },
    });
    const analysis = await prisma.analysisResult.findFirst({
      where: { conversationId },
    });

    assert.ok(conversation);
    assert.equal(conversation?.activeTopic, "advance_payment_scam");
    assert.equal(messages.length, 2);
    assert.ok(analysis);
    assert.equal(analysis?.riskScore, 90);
  });
});
