import test from 'node:test';
import assert from 'node:assert/strict';
import { isLikelySmallTalk } from './message.analysis.js';
import { resolveRequestedMode, shouldUpgradeToContextMode } from './message.service.js';

test('isLikelySmallTalk does not classify scam-check intent as small talk', () => {
  assert.equal(isLikelySmallTalk('Số điện thoại này có lừa đảo không?'), false);
  assert.equal(isLikelySmallTalk('Kiểm tra link này giúp tôi'), false);
  assert.equal(isLikelySmallTalk('OTP này có an toàn không?'), false);
});

test('isLikelySmallTalk still recognizes greeting messages', () => {
  assert.equal(isLikelySmallTalk('chào bạn'), true);
  assert.equal(isLikelySmallTalk('cảm ơn nhé'), true);
});

test('resolveRequestedMode upgrades auto to rag_context for clear follow-up cases', () => {
  const mode = resolveRequestedMode({
    requestedMode: 'auto',
    content: 'Vậy trường hợp này có nên chuyển tiền không?',
    conversationSummary: 'Đang phân tích vụ giả danh ngân hàng yêu cầu xác minh tài khoản.',
    activeTopic: 'bank_impersonation',
    recentMessages: [
      { senderType: 'USER', content: 'Tôi nhận được link xác minh tài khoản.' },
      { senderType: 'ASSISTANT', content: 'Đây có thể là phishing giả danh ngân hàng.' },
      { senderType: 'USER', content: 'Họ còn yêu cầu chuyển khoản gấp.' },
      { senderType: 'ASSISTANT', content: 'Đây là dấu hiệu rủi ro cao.' },
    ],
  });

  assert.equal(mode, 'rag_context');
});

test('resolveRequestedMode keeps explicit rag unchanged for clear follow-up cases', () => {
  const mode = resolveRequestedMode({
    requestedMode: 'rag',
    content: 'Vậy trường hợp này có nên chuyển tiền không?',
    conversationSummary: 'Đang phân tích vụ giả danh ngân hàng yêu cầu xác minh tài khoản.',
    activeTopic: 'bank_impersonation',
    recentMessages: [
      { senderType: 'USER', content: 'Tôi nhận được link xác minh tài khoản.' },
      { senderType: 'ASSISTANT', content: 'Đây có thể là phishing giả danh ngân hàng.' },
      { senderType: 'USER', content: 'Họ còn yêu cầu chuyển khoản gấp.' },
      { senderType: 'ASSISTANT', content: 'Đây là dấu hiệu rủi ro cao.' },
    ],
  });

  assert.equal(mode, 'rag');
});

test('resolveRequestedMode keeps research explicit and does not downgrade it', () => {
  const mode = resolveRequestedMode({
    requestedMode: 'research',
    content: 'Số điện thoại này có lừa đảo không?',
    conversationSummary: null,
    activeTopic: null,
    recentMessages: [],
  });

  assert.equal(mode, 'research');
});

test('shouldUpgradeToContextMode stays false for isolated rag requests', () => {
  assert.equal(
    shouldUpgradeToContextMode({
      requestedMode: 'rag',
      content: 'Kiểm tra tin nhắn này giúp tôi',
      conversationSummary: null,
      activeTopic: null,
      recentMessages: [],
    }),
    false,
  );
});
