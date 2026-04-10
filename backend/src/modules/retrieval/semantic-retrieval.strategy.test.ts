import test from "node:test";
import assert from "node:assert/strict";
import { SemanticRetrievalStrategy } from "./semantic-retrieval.strategy.js";
import { HybridRetrievalStrategy } from "./hybrid-retrieval.strategy.js";
import type { RetrievedChunk } from "../messages/message.repository.js";

const knowledgeChunks: RetrievedChunk[] = [
  {
    id: "chunk-bank-1",
    content: "Ngân hàng thật sẽ không yêu cầu khách hàng cung cấp mã OTP hoặc chuyển tiền để xác minh tài khoản.",
    chunkIndex: 0,
    metadata: {},
    document: {
      id: "doc-bank",
      title: "Cảnh báo giả mạo ngân hàng",
      category: "bank_impersonation",
      sourceType: "OFFICIAL",
      sourceName: "sbv.gov.vn",
      sourceUrl: "https://sbv.gov.vn/canh-bao",
      trustScore: 0.95,
      publishedAt: new Date("2026-01-01T00:00:00.000Z"),
      language: "vi",
    },
  },
  {
    id: "chunk-child-1",
    content: "Một số trang web tự xưng là giáo dục cho trẻ em nhưng không có thông tin pháp lý rõ ràng và có thể chứa nội dung không kiểm soát.",
    chunkIndex: 0,
    metadata: {},
    document: {
      id: "doc-child",
      title: "Đánh giá website cho trẻ em",
      category: "child_safety",
      sourceType: "NEWS",
      sourceName: "example.vn",
      sourceUrl: "https://example.vn/tre-em",
      trustScore: 0.72,
      publishedAt: new Date("2026-02-01T00:00:00.000Z"),
      language: "vi",
    },
  },
];

const repository = {
  async searchKnowledgeChunks() {
    return knowledgeChunks;
  },
  async listKnowledgeChunksForSemanticSearch() {
    return knowledgeChunks;
  },
} as any;

test("SemanticRetrievalStrategy finds semantically similar knowledge even with paraphrased query", async () => {
  const strategy = new SemanticRetrievalStrategy(repository);
  const snapshot = await strategy.retrieve({
    content: "Ngân hàng có bao giờ bắt mình đưa mã xác thực để mở khóa tài khoản không?",
    mode: "rag",
    conversationSummary: null,
    activeTopic: "bank_impersonation",
  });

  assert.equal(snapshot.strategy, "semantic");
  assert.ok(snapshot.retrievedEvidence.length >= 1);
  assert.equal(snapshot.retrievedEvidence[0]?.title, "Cảnh báo giả mạo ngân hàng");
  assert.equal(snapshot.retrievedEvidence[0]?.retrievalMethod, "semantic");
  assert.ok((snapshot.retrievedEvidence[0]?.semanticScore ?? 0) > 0);
});

test("HybridRetrievalStrategy merges lexical and semantic evidence without duplicates", async () => {
  const strategy = new HybridRetrievalStrategy(repository);
  const snapshot = await strategy.retrieve({
    content: "Trang web cho trẻ em này có thật sự an toàn không?",
    mode: "rag_context",
    conversationSummary: "Người dùng đang hỏi về độ an toàn của website trẻ em.",
    activeTopic: "child_safety",
  });

  assert.equal(snapshot.strategy, "hybrid");
  assert.ok(snapshot.retrievedEvidence.length >= 1);
  const uniqueKeys = new Set(snapshot.retrievedEvidence.map((item) => `${item.title}|${item.category}|${item.excerpt}`));
  assert.equal(uniqueKeys.size, snapshot.retrievedEvidence.length);
  assert.ok(snapshot.retrievedEvidence.every((item) => item.retrievalMethod === "hybrid"));
});
