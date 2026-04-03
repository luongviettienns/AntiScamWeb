# Backend Implementation Phases

## Mục tiêu
Tài liệu này chuyển kế hoạch backend thành thứ tự triển khai thực tế để có thể code dần mà không bị vỡ kiến trúc.

Ghi chú đồng bộ:
- runtime hiện tại đang dùng `GeminiService`
- retrieval hiện tại là bước chuyển tiếp dựa trên keyword search trong DB, chưa phải vector retrieval hoàn chỉnh

## Nguyên tắc verify bắt buộc
Sau mỗi lần hoàn thiện một chức năng backend, phải test verify API tương ứng hoạt động đúng như mong muốn rồi mới chuyển sang chức năng tiếp theo.

Nguyên tắc áp dụng:
1. hoàn thiện endpoint hoặc nhóm endpoint nhỏ nhất có thể chạy được
2. verify bằng test integration, manual API call hoặc cả hai
3. chỉ khi request hợp lệ, response đúng contract và persistence đúng DB thì mới làm tiếp
4. nếu verify thất bại, phải sửa dứt điểm trước khi mở sang chức năng kế tiếp

Checklist verify tối thiểu cho mỗi chức năng:
- request hợp lệ trả đúng status code
- request lỗi trả đúng error code
- dữ liệu được lưu hoặc cập nhật đúng trong DB
- response bám đúng contract đã chốt
- log và lỗi chính có thể quan sát được khi cần debug

## Phase 1 - Foundation
Mục tiêu:
- tạo backend skeleton
- kết nối MySQL qua Prisma
- chuẩn hóa config, logging, error handling

Việc cần làm:
1. khởi tạo `backend/package.json`
2. cài `express`, `prisma`, `@prisma/client`, `zod`, `pino`, `helmet`, `cors`, `jsonwebtoken`
3. tạo `src/app.ts`, `src/server.ts`
4. tạo middleware lỗi, auth và request id
5. thêm `backend/prisma/schema.prisma`
6. chạy migration đầu tiên

Kết quả:
- backend boot được
- Prisma client kết nối được MySQL
- có health check cơ bản

Verify trước khi sang phase tiếp:
- gọi health check thành công
- kiểm tra Prisma query đơn giản chạy được
- xác nhận migration đã tạo đúng bảng

## Phase 2 - Chat Core
Mục tiêu:
- hoàn thiện conversation và message flow
- có thể gọi Gemini và lưu analysis

Việc cần làm:
1. làm Auth module tối thiểu
2. làm Conversation module
3. làm Message module
4. làm `GeminiService`
5. làm `PromptService`
6. làm `AnalysisService`
7. triển khai `POST /api/conversations/:id/messages`
8. triển khai `GET /api/conversations/:id/messages`

Kết quả:
- tạo conversation được
- gửi message được
- nhận risk analysis được

Verify trước khi sang phase tiếp:
- test `POST /api/auth/login`
- test `POST /api/conversations`
- test `POST /api/conversations/:id/messages`
- test `GET /api/conversations/:id/messages`
- kiểm tra DB đã lưu đúng conversation, message và analysis

## Phase 3 - Retrieval and Knowledge Base
Mục tiêu:
- đưa RAG vào đúng nghĩa
- quản lý knowledge documents và chunks

Trạng thái hiện tại:
- backend đã có retrieval cơ bản trong flow message
- retrieval hiện tại mới ở mức lexical search + trust score sort
- phần embedding/vector search trong phase này vẫn là future-state

Việc cần làm:
1. tích hợp embedding provider
2. tích hợp vector store
3. làm `KnowledgeService`
4. làm CRUD knowledge endpoints
5. chunking documents
6. upsert vectors
7. làm `POST /api/retrieval/search`
8. nối retrieval vào `AnalysisService`

Kết quả:
- chatbot có evidence
- có thể debug retrieval độc lập

Verify trước khi sang phase tiếp:
- test `POST /api/knowledge`
- test `POST /api/retrieval/search`
- kiểm tra document, chunk và `vectorRef` được lưu đúng
- xác nhận evidence retrieval đúng với query mẫu

## Phase 4 - Multi-turn Context
Mục tiêu:
- cải thiện hội thoại nhiều lượt
- giảm prompt noise

Việc cần làm:
1. hoàn thiện `ContextService`
2. cập nhật `summary` sau mỗi lượt hoặc mỗi vài lượt
3. thêm `activeTopic`
4. thêm logic follow-up questions
5. thêm rule nhận diện chuyển chủ đề

Kết quả:
- hội thoại dài vẫn giữ đúng ngữ cảnh
- câu hỏi follow-up hợp lý hơn

Verify trước khi sang phase tiếp:
- chạy test hội thoại nhiều lượt
- xác nhận `summary` và `activeTopic` được cập nhật đúng
- xác nhận prompt không bị nhồi toàn bộ history không cần thiết

## Phase 5 - Evaluation
Mục tiêu:
- có số liệu phục vụ báo cáo NCKH

Việc cần làm:
1. làm `ExperimentRun` và `ExperimentResult`
2. làm API chạy benchmark
3. chuẩn hóa dataset format
4. so sánh `prompt_only`, `rag`, `rag_context`
5. tổng hợp metrics

Kết quả:
- có report định lượng cho nhiều mode xử lý

Verify trước khi sang phase tiếp:
- test `POST /api/evaluations/run`
- test `GET /api/evaluations/results`
- xác nhận kết quả benchmark được lưu đúng

## Phase 6 - Operations and Hardening
Mục tiêu:
- backend ổn định để demo hoặc triển khai nội bộ

Việc cần làm:
1. rate limit cho chat
2. retry và timeout cho AI providers
3. queue cho reindex và evaluation batch
4. admin stats
5. structured logs
6. audit lỗi provider

Kết quả:
- backend dễ vận hành
- lỗi dễ theo dõi và debug

Verify hoàn tất:
- test rate limit
- test timeout và retry path
- test admin stats
- xác nhận log đủ để trace request lỗi

## Ưu tiên code ngay
1. `backend/prisma/schema.prisma`
2. scaffold Express backend
3. `POST /api/conversations`
4. `POST /api/conversations/:id/messages`
5. `GET /api/conversations/:id/messages`
6. `GeminiService` + output validation
7. retrieval và knowledge base

## Definition of done cho bản đầu
- user đăng nhập được
- tạo conversation được
- gửi message được
- Gemini trả structured analysis được
- kết quả được lưu vào MySQL
- có ít nhất một retrieval endpoint debug được
