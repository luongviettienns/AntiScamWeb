import test from "node:test";
import assert from "node:assert/strict";

process.env.ENABLE_WEB_GROUNDING = "true";
process.env.GROUNDING_PROVIDER = "serper";

const { AnalysisService } = await import("./analysis.service.js");

function createParams(mode: "prompt_only" | "rag" | "rag_context" | "research" = "rag_context") {
  return {
    content: "Ho bao toi chuyen khoan truoc de xac minh don hang",
    mode,
    conversationId: "conv_test",
    conversationSummary: "Dang xac minh mot tinh huong chuyen tien dang ngo",
    activeTopic: "banking_scam",
    context: {
      recentMessages: [
        { senderType: "USER", content: "Toi nhan duoc mot tin nhan ngan hang" },
        { senderType: "ASSISTANT", content: "Ban co the gui noi dung tin nhan do" },
      ],
      latestAnalysisSummary: "Hoi thoai dang nghi ve gia mao ngan hang",
    },
    retrieval: {
      searchTerms: ["ngan hang", "chuyen khoan truoc"],
      retrievedChunks: [],
      retrievedEvidence: [
        {
          title: "Canh bao gia mao ngan hang",
          category: "banking_scam",
          sourceName: "Ngan hang",
          sourceUrl: "https://www.vietcombank.com.vn/canh-bao",
          trustScore: 0.92,
          excerpt: "Khong cung cap OTP hoac chuyen tien theo huong dan dang ngo.",
        },
      ],
      queryText: "ngan hang chuyen khoan truoc",
      topK: 3,
      cacheHit: false,
    },
  };
}

test("AnalysisService uses grounded Gemini analysis for rag_context when grounding is enabled", async () => {
  let groundedCalls = 0;
  let normalCalls = 0;
  let providerCalls = 0;

  const geminiService = {
    isConfigured: true,
    async analyzeMessageWithExternalGrounding() {
      groundedCalls += 1;
      return {
        summary: "Da doi chieu voi nguon web va thay dau hieu dang ngo.",
        riskLevel: "HIGH" as const,
        riskScore: 91,
        confidenceNote: "Nguon web ho tro nhan dinh nay.",
        suspiciousSigns: ["Yeu cau chuyen tien truoc"],
        evidence: [
          {
            title: "Canh bao tu nguon web",
            sourceUrl: "https://www.vietcombank.com.vn/canh-bao",
          },
        ],
        recommendations: ["Khong chuyen tien"],
        followUpQuestions: ["Ban da chuyen tien chua?"],
        assistantContent: "Da doi chieu voi nguon web va thay dau hieu dang ngo.",
        activeTopic: "banking_scam",
        grounding: {
          used: true,
          searchQueries: ["canh bao gia mao ngan hang"],
          sources: [
            {
              title: "Canh bao tu nguon web",
              sourceName: "vietcombank.com.vn",
              sourceUrl: "https://www.vietcombank.com.vn/canh-bao",
              excerpt: "Nguon duoc grounding",
              trustScore: 0.92,
              sourceType: "OFFICIAL" as const,
              searchQuery: "canh bao gia mao ngan hang",
              grounded: true,
            },
          ],
        },
      };
    },
    async analyzeMessage() {
      normalCalls += 1;
      throw new Error("Should not call non-grounded path in this case");
    },
    async generateChatReply() {
      throw new Error("Should not call chat path in this case");
    },
  };
  const groundingProvider = {
    name: "serper" as const,
    isConfigured: true,
    async search() {
      providerCalls += 1;
      return {
        used: true,
        provider: "serper" as const,
        searchQueries: ["canh bao gia mao ngan hang"],
        sources: [
          {
            title: "Canh bao tu nguon web",
            sourceName: "vietcombank.com.vn",
            sourceUrl: "https://www.vietcombank.com.vn/canh-bao",
            excerpt: "Nguon duoc grounding",
            trustScore: 0.92,
            sourceType: "OFFICIAL" as const,
            searchQuery: "canh bao gia mao ngan hang",
            grounded: true,
          },
        ],
      };
    },
  };

  const service = new AnalysisService(geminiService as never, groundingProvider as never);
  const result = await service.analyze(createParams("rag_context"));

  assert.equal(providerCalls, 1);
  assert.equal(groundedCalls, 1);
  assert.equal(normalCalls, 0);
  assert.equal(result.analysis.riskLevel, "HIGH");
  assert.equal(result.analysis.analysisConfidence, 0.92);
  assert.match(result.analysis.userExplanation ?? "", /Nguon web ho tro nhan dinh nay|Nguồn tham chiếu/);
  assert.match(result.analysis.internalExplanation ?? "", /provider=google/);
  assert.equal(result.providerName, "google");
  assert.equal(result.modelName.length > 0, true);
});

test("AnalysisService falls back to standard Gemini analysis when grounded request fails", async () => {
  let groundedCalls = 0;
  let normalCalls = 0;

  const geminiService = {
    isConfigured: true,
    async analyzeMessage() {
      normalCalls += 1;
      return {
        summary: "Tin nhan co dau hieu dang ngo.",
        riskLevel: "MEDIUM" as const,
        riskScore: 67,
        confidenceNote: "Dung fallback Gemini thuong.",
        suspiciousSigns: ["Thu hut hanh dong gap"],
        evidence: [],
        recommendations: ["Xac minh lai nguon gui"],
        followUpQuestions: ["Ban co duong link khong?"],
        assistantContent: "Tin nhan co dau hieu dang ngo.",
        activeTopic: "banking_scam",
      };
    },
    async generateChatReply() {
      throw new Error("Should not call chat path in this case");
    },
  };
  const groundingProvider = {
    name: "serper" as const,
    isConfigured: true,
    async search() {
      groundedCalls += 1;
      throw new Error("503 grounded unavailable");
    },
  };

  const service = new AnalysisService(geminiService as never, groundingProvider as never);
  const result = await service.analyze(createParams("rag_context"));

  assert.equal(groundedCalls, 1);
  assert.equal(normalCalls, 1);
  assert.equal(result.analysis.riskLevel, "MEDIUM");
  assert.equal(result.analysis.analysisConfidence, 0.92);
  assert.match(result.analysis.userExplanation ?? "", /Dung fallback Gemini thuong|Nguồn tham chiếu/);
  assert.match(result.analysis.internalExplanation ?? "", /provider=google/);
  assert.equal(result.providerName, "google");
});

test("AnalysisService uses grounded Gemini analysis for research mode when grounding is enabled", async () => {
  let groundedCalls = 0;
  let providerCalls = 0;

  const geminiService = {
    isConfigured: true,
    async analyzeMessageWithExternalGrounding() {
      groundedCalls += 1;
      return {
        summary: "Da doi chieu voi nguon web theo research mode.",
        riskLevel: "HIGH" as const,
        riskScore: 94,
        confidenceNote: "Research mode da su dung grounding.",
        suspiciousSigns: ["Nguon web xac nhan rui ro"],
        evidence: [],
        recommendations: ["Khong thao tac theo huong dan trong tin nhan."],
        followUpQuestions: ["Ban co the gui them URL hoac so dien thoai khong?"],
        assistantContent: "Da doi chieu voi nguon web theo research mode.",
        activeTopic: "banking_scam",
        grounding: {
          used: true,
          searchQueries: ["xac minh lua dao ngan hang"],
          sources: [
            {
              title: "Canh bao lua dao",
              sourceName: "sbv.gov.vn",
              sourceUrl: "https://www.sbv.gov.vn/canh-bao",
              excerpt: "Nguon duoc grounding theo research mode",
              trustScore: 0.92,
              sourceType: "OFFICIAL" as const,
              searchQuery: "xac minh lua dao ngan hang",
              grounded: true,
            },
          ],
        },
      };
    },
    async analyzeMessage() {
      throw new Error("Should not call non-grounded path in research mode");
    },
    async generateChatReply() {
      throw new Error("Should not call chat path in research mode");
    },
  };
  const groundingProvider = {
    name: "serper" as const,
    isConfigured: true,
    async search() {
      providerCalls += 1;
      return {
        used: true,
        provider: "serper" as const,
        searchQueries: ["xac minh lua dao ngan hang"],
        sources: [
          {
            title: "Canh bao lua dao",
            sourceName: "sbv.gov.vn",
            sourceUrl: "https://www.sbv.gov.vn/canh-bao",
            excerpt: "Nguon duoc grounding theo research mode",
            trustScore: 0.92,
            sourceType: "OFFICIAL" as const,
            searchQuery: "xac minh lua dao ngan hang",
            grounded: true,
          },
        ],
      };
    },
  };

  const service = new AnalysisService(geminiService as never, groundingProvider as never);
  const result = await service.analyze(createParams("research"));

  assert.equal(providerCalls, 1);
  assert.equal(groundedCalls, 1);
  assert.equal(result.effectiveMode, "research");
  assert.equal(result.analysis.analysisConfidence, 0.92);
  assert.equal(result.grounding.used, true);
  assert.equal(result.grounding.sources.length, 1);
});
