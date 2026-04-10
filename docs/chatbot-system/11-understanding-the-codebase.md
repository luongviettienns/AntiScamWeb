# Hướng dẫn hiểu codebase dự án này

## 1. Mục tiêu tài liệu

Tài liệu này dành cho trường hợp bạn muốn hiểu **codebase của dự án này** một cách có hệ thống:

- bắt đầu đọc từ đâu
- frontend và backend được tổ chức ra sao
- module nào làm gì
- file nào quan trọng nhất
- nên đọc theo thứ tự nào để không bị ngợp

Đây là file dành cho người muốn hiểu project ở mức code, không chỉ mức tính năng.

---

## 2. Cách nhìn tổng quát về repo

Repo hiện tại có hai phần chính:

## 2.1 Backend
Thư mục:
- `backend/`

Đây là nơi chứa:
- API server Express
- business logic chatbot
- persistence database với Prisma
- retrieval / RAG / grounding / benchmark

## 2.2 Frontend
Thư mục:
- `scam-detection-chat/`

Đây là nơi chứa:
- giao diện người dùng
- trang chat
- admin pages
- auth pages
- API client gọi backend

---

## 3. Nếu chỉ có 15 phút để hiểu dự án, nên đọc gì trước?

## Bước 1
- `backend/src/app.ts:34`
- `scam-detection-chat/src/App.tsx:79`

Hai file này cho bạn biết:
- backend có route nào
- frontend có page nào

## Bước 2
- `backend/prisma/schema.prisma:73`
- `backend/prisma/schema.prisma:105`
- `backend/prisma/schema.prisma:127`
- `backend/prisma/schema.prisma:147`

Đây là core data model.

## Bước 3
- `backend/src/modules/messages/message.service.ts:348`
- `backend/src/modules/analysis/analysis.service.ts:147`

Đây là tim của chatbot.

## Bước 4
- `scam-detection-chat/src/pages/user/ChatPage.tsx:13`
- `scam-detection-chat/src/components/ChatBox.tsx:29`
- `scam-detection-chat/src/services/api.ts:154`

Đây là luồng chat phía frontend.

---

## 4. Backend được tổ chức như thế nào?

Backend hiện có cấu trúc theo module khá rõ.

### Điểm vào chính
- app: `backend/src/app.ts:34`
- server start: `backend/src/server.ts:5`

### Cấu hình
- env: `backend/src/config/env.ts:4`
- logger: `backend/src/config/logger.ts:1`
- prisma client: `backend/src/config/prisma.ts:1`

### Middleware
- auth: `backend/src/middleware/auth.middleware.ts:22`
- error: `backend/src/middleware/error.middleware.ts:1`
- rate limit: `backend/src/middleware/rate-limit.middleware.ts:1`

### Utils
- response envelope: `backend/src/utils/api-response.ts:3`
- app error: `backend/src/utils/app-error.ts:1`
- phone normalization: `backend/src/utils/phone.ts:1`
- secret encryption: `backend/src/utils/secret-crypto.ts:1`

---

## 5. Các module backend quan trọng nhất

## 5.1 `messages`

### File chính
- `backend/src/modules/messages/message.routes.ts`
- `backend/src/modules/messages/message.controller.ts`
- `backend/src/modules/messages/message.service.ts`
- `backend/src/modules/messages/message.repository.ts`
- `backend/src/modules/messages/message.validation.ts`

### Vai trò
Đây là module quan trọng nhất cho chat runtime.

Nó chịu trách nhiệm:
- nhận message mới
- chọn mode hiệu lực
- load context/retrieval
- gọi analysis
- persist assistant message và analysis result

Nếu muốn hiểu chatbot chạy thế nào, hãy đọc `message.service.ts` trước.

---

## 5.2 `analysis`

### File chính
- `backend/src/modules/analysis/analysis.routes.ts`
- `backend/src/modules/analysis/analysis.controller.ts`
- `backend/src/modules/analysis/analysis.service.ts`
- `backend/src/modules/analysis/context.service.ts`
- `backend/src/modules/analysis/prompt.service.ts`
- `backend/src/modules/analysis/analysis.types.ts`
- `backend/src/modules/analysis/analysis.validation.ts`

### Vai trò
Đây là lõi phân tích của chatbot.

Module này quyết định:
- small-talk hay không
- effective mode là gì
- trust assessment ra sao
- có grounding không
- dùng Gemini hay fallback
- output structured analysis thế nào

Nếu `messages` là orchestrator, thì `analysis` là bộ não phân tích.

---

## 5.3 `retrieval`

### File chính
- `backend/src/modules/retrieval/retrieval.routes.ts`
- `backend/src/modules/retrieval/retrieval.controller.ts`
- `backend/src/modules/retrieval/retrieval.service.ts`
- `backend/src/modules/retrieval/lexical-retrieval.strategy.ts`
- `backend/src/modules/retrieval/semantic-retrieval.strategy.ts`
- `backend/src/modules/retrieval/hybrid-retrieval.strategy.ts`
- `backend/src/modules/retrieval/retrieval.repository.ts`

### Vai trò
Đây là phần RAG/retrieval.

Nó phụ trách:
- chọn retrieval strategy
- lexical retrieval
- semantic retrieval
- hybrid merge + rerank
- search API riêng để test retrieval

Nếu muốn hiểu chatbot lấy evidence ở đâu, đọc module này.

---

## 5.4 `knowledge`

### File chính
- `backend/src/modules/knowledge/knowledge.routes.ts`
- `backend/src/modules/knowledge/knowledge.controller.ts`
- `backend/src/modules/knowledge/knowledge.service.ts`
- `backend/src/modules/knowledge/knowledge.repository.ts`
- `backend/src/modules/knowledge/knowledge.validation.ts`

### Vai trò
Đây là nơi quản lý tri thức nội bộ phục vụ RAG.

Module này xử lý:
- tạo document
- update document
- chunk content
- metadata trust
- sync vector index

Nếu muốn hiểu knowledge base được nạp thế nào, đọc module này.

---

## 5.5 `scam-reports`

### File chính
- `backend/src/modules/scam-reports/scam-report.routes.ts`
- `backend/src/modules/scam-reports/scam-report.controller.ts`
- `backend/src/modules/scam-reports/scam-report.service.ts`
- `backend/src/modules/scam-reports/scam-report.repository.ts`
- `backend/src/modules/scam-reports/scam-report.validation.ts`
- `backend/src/modules/scam-reports/approved-phone-knowledge.service.ts`

### Vai trò
Đây là module anti-scam community + moderation.

Nó phụ trách:
- nhận user report
- admin approve/reject
- tạo approved scam phone
- sync approved phone vào knowledge base

Đây là module làm chatbot của bạn có dữ liệu nghiệp vụ thật, không chỉ AI.

---

## 5.6 `benchmark`

### File chính
- `backend/src/modules/benchmark/benchmark.routes.ts`
- `backend/src/modules/benchmark/benchmark.controller.ts`
- `backend/src/modules/benchmark/benchmark.service.ts`
- `backend/src/modules/benchmark/benchmark.validation.ts`
- `backend/src/modules/benchmark/benchmark-knowledge.service.ts`

### Vai trò
Dùng để benchmark mode/model/strategy.

Nếu bạn muốn hiểu hệ thống được đánh giá chất lượng thế nào, đọc module này.

---

## 5.7 `auth`

### File chính
- `backend/src/modules/auth/auth.routes.ts`
- `backend/src/modules/auth/auth.controller.ts`
- `backend/src/modules/auth/auth.service.ts`
- `backend/src/modules/auth/auth.repository.ts`
- `backend/src/modules/auth/auth.validation.ts`

### Vai trò
Đăng ký, đăng nhập, refresh token, logout, profile.

Không phải core chatbot, nhưng cần để hiểu user/session model.

---

## 5.8 `settings`

### File chính
- `backend/src/modules/settings/settings.routes.ts`
- `backend/src/modules/settings/settings.controller.ts`
- `backend/src/modules/settings/settings.service.ts`
- `backend/src/modules/settings/settings.repository.ts`
- `backend/src/modules/settings/settings.validation.ts`

### Vai trò
Đây là module mới thêm để hỗ trợ admin quản lý runtime settings như `GEMINI_API_KEY`.

---

## 6. Các service backend quan trọng ngoài module

## 6.1 `GeminiService`
- `backend/src/services/gemini.service.ts:331`

Dùng để gọi Gemini cho:
- structured analysis
- chat response
- grounded analysis

## 6.2 `EmbeddingService`
- `backend/src/services/embedding.service.ts:75`

Dùng cho semantic retrieval.

## 6.3 `VectorStoreService`
- `backend/src/services/vector-store.service.ts:31`

Dùng để thao tác với vector backend:
- internal search
- Qdrant

## 6.4 Grounding providers
- `backend/src/services/grounding/serper-grounding.provider.ts:100`
- `backend/src/services/grounding/noop-grounding.provider.ts`
- `backend/src/services/grounding/grounding-provider.ts`

Dùng để lấy nguồn web hoặc fallback no-op.

---

## 7. Frontend được tổ chức như thế nào?

### Điểm vào chính
- `scam-detection-chat/src/App.tsx:79`

### Layouts
- `scam-detection-chat/src/layouts/PublicLayout.tsx`
- `scam-detection-chat/src/layouts/UserLayout.tsx`
- `scam-detection-chat/src/layouts/AdminLayout.tsx`

### Guard
- `scam-detection-chat/src/components/AuthGuard.tsx`

### Store
- `scam-detection-chat/src/store/useAuthStore.ts`

### API client
- `scam-detection-chat/src/services/api.ts:76`

Frontend hiện đi theo hướng:
- page components
- shared UI components
- auth store bằng Zustand
- data fetching bằng React Query

---

## 8. Các phần frontend quan trọng nhất

## 8.1 Trang chat
- `scam-detection-chat/src/pages/user/ChatPage.tsx:13`

Đây là entry point chính của trải nghiệm chatbot.

Nó xử lý:
- route `/chat` và `/chat/:id`
- sidebar lịch sử
- tạo conversation mới
- render `ChatBox`

## 8.2 `ChatBox`
- `scam-detection-chat/src/components/ChatBox.tsx:29`

Đây là component quan trọng nhất của frontend chat.

Nó xử lý:
- state messages
- guest vs auth flow
- gửi message
- preview analysis
- fetch lại history
- benchmark subview (một phần)

Nếu muốn hiểu frontend chat, đọc file này đầu tiên.

## 8.3 `InputBox`
- `scam-detection-chat/src/components/InputBox.tsx:5`

Nó quản lý:
- input text
- mode selector
- submit action

## 8.4 `MessageBubble`
- `scam-detection-chat/src/components/MessageBubble.tsx:46`

Nó render:
- nội dung bot/user
- analysis card
- sources/grounding info

## 8.5 Admin pages
- `scam-detection-chat/src/pages/admin/AdminDashboardPage.tsx`
- `scam-detection-chat/src/pages/admin/AdminReportsPage.tsx`
- `scam-detection-chat/src/pages/admin/AdminKnowledgePage.tsx`
- `scam-detection-chat/src/pages/admin/AdminBenchmarkPage.tsx`
- `scam-detection-chat/src/pages/admin/AdminSettingsPage.tsx`

Đây là nơi quản trị hệ thống.

---

## 9. Nếu muốn hiểu codebase theo use case thì nên đọc thế nào?

## 9.1 Muốn hiểu chatbot trả lời như thế nào
Đọc theo thứ tự:
1. `scam-detection-chat/src/pages/user/ChatPage.tsx`
2. `scam-detection-chat/src/components/ChatBox.tsx`
3. `scam-detection-chat/src/services/api.ts`
4. `backend/src/modules/messages/message.routes.ts`
5. `backend/src/modules/messages/message.controller.ts`
6. `backend/src/modules/messages/message.service.ts`
7. `backend/src/modules/analysis/analysis.service.ts`

## 9.2 Muốn hiểu mode `auto`, `rag`, `research`
Đọc:
1. `backend/src/modules/analysis/analysis.types.ts`
2. `backend/src/modules/messages/message.service.ts`
3. `backend/src/modules/analysis/analysis.service.ts`
4. `scam-detection-chat/src/components/InputBox.tsx`

## 9.3 Muốn hiểu RAG/retrieval
Đọc:
1. `backend/src/modules/retrieval/retrieval.service.ts`
2. `backend/src/modules/retrieval/lexical-retrieval.strategy.ts`
3. `backend/src/modules/retrieval/semantic-retrieval.strategy.ts`
4. `backend/src/modules/retrieval/hybrid-retrieval.strategy.ts`
5. `backend/src/services/embedding.service.ts`
6. `backend/src/services/vector-store.service.ts`
7. `backend/src/modules/knowledge/knowledge.service.ts`

## 9.4 Muốn hiểu anti-scam phone moderation
Đọc:
1. `backend/src/modules/scam-reports/scam-report.service.ts`
2. `backend/src/modules/scam-reports/approved-phone-knowledge.service.ts`
3. `backend/src/modules/messages/message.service.ts`

## 9.5 Muốn hiểu admin side
Đọc:
1. `scam-detection-chat/src/layouts/AdminLayout.tsx`
2. `scam-detection-chat/src/pages/admin/*`
3. `scam-detection-chat/src/services/api.ts`
4. `backend/src/app.ts`
5. các module admin-facing tương ứng ở backend

---

## 10. Những file “tim” của dự án

Nếu phải chọn 10 file quan trọng nhất để hiểu project, mình sẽ chọn:

1. `backend/src/app.ts:34`
2. `backend/prisma/schema.prisma:73`
3. `backend/src/modules/messages/message.service.ts:348`
4. `backend/src/modules/analysis/analysis.service.ts:147`
5. `backend/src/modules/retrieval/retrieval.service.ts:16`
6. `backend/src/modules/scam-reports/scam-report.service.ts:57`
7. `backend/src/services/gemini.service.ts:331`
8. `scam-detection-chat/src/App.tsx:79`
9. `scam-detection-chat/src/pages/user/ChatPage.tsx:13`
10. `scam-detection-chat/src/components/ChatBox.tsx:29`

---

## 11. Các pattern thiết kế đang dùng trong codebase

## Backend
- route -> controller -> service -> repository
- config tách riêng
- middleware auth/error/rate limit
- Prisma cho data access
- service abstraction cho AI/retrieval/vector/grounding

## Frontend
- page -> component -> api client
- Zustand cho auth state
- React Query cho server state
- route guard cho auth/admin
- shared UI components cho card/input/button...

---

## 12. Điểm mạnh khi đọc codebase này

Codebase này có một số điểm dễ đọc:
- backend chia module tương đối rõ
- frontend tách page/layout/component khá rõ
- domain anti-scam thể hiện rõ trong tên file
- database schema tương đối self-explanatory

Điểm sẽ làm bạn tốn thời gian hơn:
- luồng chat thực tế đi qua nhiều lớp
- retrieval/analysis có nhiều nhánh
- một số frontend page admin vẫn đang ở các mức độ hoàn thiện khác nhau

---

## 13. Nếu muốn onboarding một người mới vào dự án này

Thứ tự tốt nhất là:

### Ngày 1
- đọc `README.md`
- đọc `docs/chatbot-system/`
- đọc `backend/src/app.ts`
- đọc `backend/prisma/schema.prisma`
- chạy app local

### Ngày 2
- đọc `ChatPage` + `ChatBox`
- đọc `message.service.ts`
- đọc `analysis.service.ts`
- test chat thật vài case

### Ngày 3
- đọc retrieval + knowledge + scam reports
- đọc admin pages
- đọc benchmark/settings

---

## 14. Kết luận

Muốn hiểu codebase dự án này, đừng đọc ngẫu nhiên từng file. Cách đúng là đọc theo 3 lớp:

1. **khung hệ thống**
   - routes
   - pages
   - schema

2. **luồng chat chính**
   - ChatPage -> ChatBox -> API -> message.service -> analysis.service

3. **các module hỗ trợ domain**
   - retrieval
   - knowledge
   - scam reports
   - benchmark
   - settings

Khi đọc theo thứ tự này, bạn sẽ hiểu project nhanh hơn rất nhiều so với việc mở từng file rời rạc.
