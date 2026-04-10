# ScamGuard AI

## Tài liệu nên đọc trước

Nếu mục tiêu của bạn là **hiểu đúng hệ thống chatbot hiện tại theo source code runtime**, hãy đọc bộ tài liệu đã được chuẩn hóa tại:

- `docs/chatbot-system/README.md`

Thứ tự khuyến nghị:

1. `docs/chatbot-system/01-system-overview.md`
2. `docs/chatbot-system/02-operation-guide.md`
3. `docs/chatbot-system/03-modes-and-routing.md`
4. `docs/chatbot-system/04-analysis-flow.md`
5. `docs/chatbot-system/05-rag-retrieval-techniques.md`
6. `docs/chatbot-system/06-api-contracts.md`
7. `docs/chatbot-system/07-grounding-setup.md`

---

## Tổng quan ngắn gọn

ScamGuard AI là hệ thống hỗ trợ phát hiện và phân tích rủi ro lừa đảo theo hướng **hybrid AI system**. Thành phần chính gồm:

- frontend chat cho người dùng
- backend Express theo module
- MySQL + Prisma để lưu người dùng, hội thoại, phân tích, knowledge base và benchmark
- Gemini cho structured analysis/chat
- retrieval nhiều chiến lược: lexical, semantic, hybrid
- web grounding với Serper khi cần
- deterministic business logic cho approved scam phone
- benchmark/evaluation để so sánh các mode và chiến lược

Các route backend chính được mount tại:

- `backend/src/app.ts:67`

Bao gồm:

- `/api/auth`
- `/api/analysis`
- `/api/benchmark`
- `/api/conversations`
- `/api/evaluations`
- `/api/knowledge`
- `/api/metrics`
- `/api/retrieval`
- `/api/scam-reports`

---

## Trạng thái tài liệu cũ

Một số tài liệu cũ trong repo gốc hoặc `backend/docs/` mang tính:

- lịch sử triển khai
- roadmap
- thiết kế giai đoạn cũ
- hoặc chỉ đúng một phần với runtime hiện tại

Vì vậy, nếu có mâu thuẫn giữa tài liệu cũ và code hiện tại, hãy ưu tiên:

- source code
- bộ tài liệu trong `docs/chatbot-system/`

---

## Entry points kỹ thuật quan trọng

### Frontend
- chat page: `scam-detection-chat/src/pages/user/ChatPage.tsx:13`
- chat box: `scam-detection-chat/src/components/ChatBox.tsx:29`
- input + mode selector: `scam-detection-chat/src/components/InputBox.tsx:5`
- API wrapper: `scam-detection-chat/src/services/api.ts:154`

### Backend
- app routes: `backend/src/app.ts:32`
- message flow: `backend/src/modules/messages/message.service.ts:348`
- analysis flow: `backend/src/modules/analysis/analysis.service.ts:147`
- context loading: `backend/src/modules/analysis/context.service.ts:7`
- retrieval strategy selection: `backend/src/modules/retrieval/retrieval.service.ts:16`
- analysis/mode types: `backend/src/modules/analysis/analysis.types.ts:3`

---

## Ghi chú

README này chỉ giữ vai trò điều hướng ngắn gọn. Phần giải thích đầy đủ về chatbot hiện tại đã được gom và chuẩn hóa trong:

- `docs/chatbot-system/`
