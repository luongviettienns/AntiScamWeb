import test from 'node:test';
import assert from 'node:assert/strict';

process.env.RESEARCH_MAX_SOURCES = '5';

const { normalizeGoogleGroundingSources } = await import('./grounding-utils.js');

test('normalizeGoogleGroundingSources filters low-quality sources and keeps official/news first', () => {
  const result = normalizeGoogleGroundingSources({
    webSearchQueries: ['gia mao ngan hang'],
    groundingChunks: [
      {
        web: {
          title: '[PDF] giáo trình hệ thống tìm tin',
          uri: 'https://www.studocu.vn/vn/document/example.pdf',
          domain: 'www.studocu.vn',
        },
      },
      {
        web: {
          title: 'Cảnh báo giả mạo ngân hàng',
          uri: 'https://www.sbv.gov.vn/canh-bao',
          domain: 'www.sbv.gov.vn',
        },
      },
      {
        web: {
          title: 'Ngân hàng cảnh báo link giả mạo',
          uri: 'https://vnexpress.net/link-gia-mao-123',
          domain: 'vnexpress.net',
        },
      },
    ],
  });

  assert.equal(result.sources.length, 2);
  assert.equal(result.sources[0]?.sourceType, 'OFFICIAL');
  assert.equal(result.sources[1]?.sourceType, 'NEWS');
  assert.equal(result.sources.some((source) => source.sourceUrl?.includes('studocu.vn')), false);
});
