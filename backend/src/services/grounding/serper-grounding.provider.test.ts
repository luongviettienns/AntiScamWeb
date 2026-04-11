import test from "node:test";
import assert from "node:assert/strict";

process.env.ENABLE_WEB_GROUNDING = "true";
process.env.GROUNDING_PROVIDER = "serper";
process.env.SERPER_API_KEY = "serper_test_key";
process.env.SERPER_MAX_RESULTS = "3";
process.env.RESEARCH_MAX_SOURCES = "3";

const { SerperGroundingProvider } = await import("./serper-grounding.provider.js");

test("SerperGroundingProvider normalizes organic search results", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        organic: [
          {
            title: "Cảnh báo giả mạo ngân hàng",
            link: "https://www.sbv.gov.vn/canh-bao",
            snippet: "Ngân hàng Nhà nước cảnh báo thủ đoạn giả mạo.",
          },
        ],
      }),
      { status: 200 },
    )) as typeof fetch;

  try {
    const provider = new SerperGroundingProvider();
    const result = await provider.search({
      content: "xac minh lua dao ngan hang",
      mode: "RESEARCH",
    });

    assert.equal(result.used, true);
    assert.equal(result.provider, "serper");
    assert.equal(result.sources.length, 1);
    assert.equal(result.sources[0]?.sourceType, "OFFICIAL");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("SerperGroundingProvider filters low-quality PDF and study sources, preferring official domains", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        organic: [
          {
            title: "[PDF] giáo trình hệ thống tìm tin",
            link: "https://www.studocu.vn/vn/document/example.pdf",
            snippet: "Tài liệu học tập không liên quan trực tiếp tới cảnh báo scam.",
          },
          {
            title: "Cảnh báo giả mạo ngân hàng",
            link: "https://www.sbv.gov.vn/canh-bao",
            snippet: "Ngân hàng Nhà nước cảnh báo thủ đoạn giả mạo ngân hàng.",
          },
          {
            title: "Tin mới về lừa đảo ngân hàng",
            link: "https://vnexpress.net/lua-dao-ngan-hang-123",
            snippet: "Bài báo cảnh báo người dùng không bấm link lạ.",
          },
        ],
      }),
      { status: 200 },
    )) as typeof fetch;

  try {
    const provider = new SerperGroundingProvider();
    const result = await provider.search({
      content: "tin nhan gia mao ngan hang link la",
      mode: "RESEARCH",
    });

    assert.equal(result.used, true);
    assert.equal(result.sources.length, 2);
    assert.equal(result.sources[0]?.sourceUrl, "https://www.sbv.gov.vn/canh-bao");
    assert.equal(result.sources[0]?.sourceType, "OFFICIAL");
    assert.equal(result.sources[1]?.sourceType, "NEWS");
    assert.equal(result.sources.some((source) => source.sourceUrl?.includes('studocu.vn')), false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("SerperGroundingProvider returns empty metadata when no organic results are found", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ organic: [] }), { status: 200 })) as typeof fetch;

  try {
    const provider = new SerperGroundingProvider();
    const result = await provider.search({
      content: "khong co ket qua",
      mode: "RESEARCH",
    });

    assert.equal(result.used, false);
    assert.equal(result.sources.length, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("SerperGroundingProvider derives short intent-focused query for bank phishing research", async () => {
  const originalFetch = globalThis.fetch;
  let capturedQuery = '';
  globalThis.fetch = (async (_input, init) => {
    capturedQuery = JSON.parse(String(init?.body)).q;
    return new Response(JSON.stringify({ organic: [] }), { status: 200 });
  }) as typeof fetch;

  try {
    const provider = new SerperGroundingProvider();
    await provider.search({
      content: 'Tôi nhận được tin nhắn tự xưng ngân hàng yêu cầu bấm vào link xác minh tài khoản và chuyển khoản gấp',
      mode: 'RESEARCH',
      activeTopic: 'bank_impersonation',
    });

    assert.equal(capturedQuery, 'site:gov.vn canh bao gia mao ngan hang');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("SerperGroundingProvider avoids single-token fallback for news rumor prompts", async () => {
  const originalFetch = globalThis.fetch;
  const queries: string[] = [];
  globalThis.fetch = (async (_input, init) => {
    queries.push(JSON.parse(String(init?.body)).q);
    return new Response(JSON.stringify({ organic: [] }), { status: 200 });
  }) as typeof fetch;

  try {
    const provider = new SerperGroundingProvider();
    await provider.search({
      content: 'thông tin mỹ sắp đánh bom vào vùng mỏ vàng thế giới, giá vàng, giá dầu tăng mạnh nên đầu cơ',
      mode: 'RESEARCH',
    });

    assert.equal(queries.some((query) => query.trim() === 'bom'), false);
    assert.equal(queries.some((query) => query.includes('giá vàng') || query.includes('giá dầu') || query.includes('đánh bom')), true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("SerperGroundingProvider throws timeout error when request is aborted", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (_input, init) => {
    const signal = init?.signal as AbortSignal | undefined;
    await new Promise((resolve) => {
      signal?.addEventListener("abort", resolve, { once: true });
    });
    throw new DOMException("Aborted", "AbortError");
  };

  try {
    const provider = new SerperGroundingProvider();
    await assert.rejects(
      () =>
        provider.search({
          content: "timeout",
          mode: "RESEARCH",
        }),
      /timed out/i,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
