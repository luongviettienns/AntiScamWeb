import test from 'node:test';
import assert from 'node:assert/strict';
import { AdaptivePromptService } from './adaptive-prompt.service.js';

const service = new AdaptivePromptService();

test('AdaptivePromptService selects follow_up + detailed when follow-up context is strong', () => {
  const result = service.decide({
    mode: 'rag_context',
    isSmallTalk: false,
    content: 'Vậy trường hợp này có nên chuyển tiền không?',
    activeTopic: 'bank_impersonation',
    context: {
      latestAnalysisSummary: 'Đã xác định có dấu hiệu giả danh ngân hàng và yêu cầu xác minh tài khoản.',
      recentMessages: [
        { senderType: 'USER', content: 'Tôi nhận được link lạ.' },
        { senderType: 'ASSISTANT', content: 'Đây có thể là phishing.' },
        { senderType: 'USER', content: 'Họ còn yêu cầu OTP.' },
      ],
    },
    retrieval: {
      searchTerms: ['otp', 'ngân hàng'],
      retrievedChunks: [],
      retrievedEvidence: [
        {
          title: 'Cảnh báo phishing ngân hàng',
          category: 'bank_impersonation',
          trustScore: 0.88,
          excerpt: 'Ngân hàng không yêu cầu OTP qua tin nhắn.',
        },
      ],
      queryText: 'otp ngan hang',
      topK: 3,
      cacheHit: false,
    },
  });

  assert.equal(result.profile.interactionType, 'follow_up');
  assert.equal(result.profile.responseDepth, 'detailed');
});

test('AdaptivePromptService becomes urgent when approved registry evidence is present', () => {
  const result = service.decide({
    mode: 'rag',
    isSmallTalk: false,
    content: 'Số điện thoại này có lừa đảo không?',
    activeTopic: null,
    context: {
      latestAnalysisSummary: null,
      recentMessages: [],
    },
    retrieval: {
      searchTerms: ['0912345678'],
      retrievedChunks: [],
      retrievedEvidence: [
        {
          title: 'Approved scam phone registry',
          category: 'internal_registry',
          trustScore: 1,
          finalTrustScore: 1,
          excerpt: 'Exact match trong dữ liệu nội bộ đã duyệt.',
        },
      ],
      queryText: '0912345678',
      topK: 1,
      cacheHit: false,
    },
  });

  assert.equal(result.profile.riskPosture, 'urgent');
  assert.equal(result.profile.evidencePolicy, 'normal');
});

test('AdaptivePromptService uses strict policy for research without retrieval evidence', () => {
  const result = service.decide({
    mode: 'research',
    isSmallTalk: false,
    content: 'Hãy research thủ đoạn giả danh ngân hàng yêu cầu chuyển tiền gấp.',
    activeTopic: null,
    context: {
      latestAnalysisSummary: null,
      recentMessages: [],
    },
    retrieval: {
      searchTerms: [],
      retrievedChunks: [],
      retrievedEvidence: [],
      queryText: 'gia danh ngan hang chuyen tien gap',
      topK: 5,
      cacheHit: false,
    },
  });

  assert.equal(result.profile.responseDepth, 'detailed');
  assert.equal(result.profile.evidencePolicy, 'strict');
  assert.ok(result.adaptationReasons.some((reason) => reason.includes('Research mode')));
});
