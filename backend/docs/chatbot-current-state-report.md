# Chatbot Current State Report

## Mục tiêu tài liệu
Tài liệu này tóm tắt trạng thái thực tế của chatbot backend tại thời điểm hiện tại dựa trên code runtime đang có, không dựa trên roadmap tương lai.

## 1. Kiến trúc đang chạy thật

### Endpoint runtime hiện có
- `GET /health`
- `POST /api/conversations`
- `GET /api/conversations`
- `GET /api/conversations/:id`
- `POST /api/conversations/:id/messages`
- `GET /api/conversations/:id/messages`

### Module runtime hiện có
- `conversations`
- `messages`
- `GeminiService`
- Prisma schema và MySQL bootstrap cho chat core, knowledge, retrieval và evaluation

### AI provider hiện tại
- Provider chính: `Google Gemini`
- Package đang dùng: `@google/genai`
- Service đang chạy: `backend/src/services/gemini.service.ts`
- Fallback khi Gemini lỗi hoặc chưa cấu hình: analyzer nội bộ trong `backend/src/modules/messages/message.analysis.ts`

## 2. Luồng xử lý message hiện tại
Khi gọi `POST /api/conversations/:id/messages`, backend hiện làm theo luồng:

1. đọc `x-user-id` từ header, mặc định về `dev-user-001`
2. kiểm tra conversation có thuộc user đó không
3. lưu user message vào bảng `messages`
4. lấy recent messages và analysis gần nhất
5. nếu mode là `rag` hoặc `rag_context`, search `knowledge_chunks`
6. build prompt context cho Gemini
7. gọi Gemini hoặc fallback nội bộ
8. lưu assistant message
9. lưu `analysis_results`
10. cập nhật snapshot của `conversations`

## 3. Khả năng hiện tại của chatbot

### 3.1 Chat core
Chatbot hiện tại đã làm được:
- tạo conversation mới
- lấy danh sách conversation
- lấy chi tiết conversation
- gửi message vào conversation
- lấy lịch sử message theo conversation

Đánh giá mức độ hoàn thiện: `kha tot`

### 3.2 Structured risk analysis
Chatbot hiện tại đã trả được output phân tích có cấu trúc gồm:
- `summary`
- `riskLevel`
- `riskScore`
- `confidenceNote`
- `suspiciousSigns`
- `evidence`
- `recommendations`
- `followUpQuestions`

Đánh giá mức độ hoàn thiện: `tot cho ban dau`

### 3.3 Small talk va tro ly hoi thoai
Khi nhận câu giao tiếp thông thường:
- backend có thể ép mode về `prompt_only`
- Gemini có thể trả lời dạng chat tự nhiên
- nếu Gemini không sẵn sàng, analyzer nội bộ vẫn trả phản hồi an toàn mức thấp

Đánh giá mức độ hoàn thiện: `co ho tro, nhung chua sau`

### 3.4 Multi-turn context
Chatbot hiện đã dùng:
- `conversation.summary`
- `activeTopic`
- recent messages
- latest analysis

Tuy nhiên:
- chưa có `ContextService` riêng
- chưa có logic phát hiện đổi chủ đề hoàn chỉnh
- chưa có cơ chế summary nâng cao theo chu kỳ

Đánh giá mức độ hoàn thiện: `trung binh`

### 3.5 Retrieval/RAG
Chatbot hiện có retrieval cơ bản:
- query `knowledge_chunks`
- ghép metadata từ `knowledge_documents`
- ưu tiên theo trust score và keyword match
- ghi `retrieval_logs`

Nhưng chưa có:
- embedding provider
- vector database
- semantic search thật
- rerank hoàn chỉnh
- retrieval API riêng

Đánh giá mức độ hoàn thiện: `moi o muc co ban`

## 4. Những gì chatbot chưa hoàn thiện

### Auth va security
- chưa có JWT auth thật
- chưa có `auth` module runtime
- ownership hiện dựa trên `x-user-id`
- chưa có rate limit chuyên biệt cho chat

### Knowledge management
- schema đã có `knowledge_documents` và `knowledge_chunks`
- chưa có CRUD endpoints cho knowledge
- chưa có pipeline chunking/indexing hoàn chỉnh qua API

### Evaluation va benchmark
- schema đã có `experiment_runs` và `experiment_results`
- chưa có API benchmark
- chưa có report metrics runtime

### Admin va operations
- chưa có admin endpoints trong chatbot backend mới
- chưa có health metrics sâu
- chưa có queue/background jobs cho reindex hoặc batch evaluation

### Testing
- chưa thấy test nội bộ đáng kể cho backend chatbot core
- chưa có bằng chứng integration tests đúng như các docs phase mong muốn

## 5. Đánh giá độ hoàn thiện tổng thể

### Nếu đánh giá theo mục tiêu demo chatbot backend
Mức độ hoàn thiện: `dat ban demo chat core`

Lý do:
- đã chat được theo conversation
- đã có AI analysis bằng Gemini
- đã lưu được lịch sử và kết quả phân tích
- đã có retrieval cơ bản và context cơ bản

### Nếu đánh giá theo roadmap trong các file plan/docs
Mức độ hoàn thiện: `chua hoan thien`

Ước lượng tương đối theo nhóm chức năng:
- Chat core: `70-80%`
- AI analysis: `70%`
- Multi-turn context: `40-50%`
- Retrieval/RAG: `25-35%`
- Auth/security: `20-30%`
- Knowledge management: `10-20%`
- Evaluation/benchmark: `5-10%`
- Operations/admin: `10-20%`

## 6. Kết luận ngắn
Chatbot hiện tại chưa hoàn thiện toàn bộ tính năng theo roadmap lớn, nhưng đã có một lõi backend usable cho demo:
- chat theo conversation
- phân tích rủi ro có cấu trúc bằng Gemini
- small talk cơ bản
- context gần nhất
- retrieval mức cơ bản
- fallback nội bộ khi AI provider không sẵn sàng

Điểm thiếu lớn nhất hiện nay là:
- auth thật
- RAG đúng nghĩa
- knowledge APIs
- evaluation/admin
- test và hardening vận hành
