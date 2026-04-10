# BACKEND API PLAN - Chatbot cảnh báo lừa đảo tích hợp AI

## 1. Mục tiêu tài liệu
Tài liệu này mô tả thiết kế backend API hoàn chỉnh cho chatbot cảnh báo lừa đảo theo stack:

- `Node.js`
- `Express.js`
- `MySQL`
- `Prisma`
- `Google Gemini`

Ưu tiên cao nhất của backend:
- hoàn thiện luồng chat lõi trước
- chuẩn hóa dữ liệu để dễ render, lưu trữ và đánh giá
- sẵn sàng mở rộng sang `RAG`, `multi-turn context` và `evaluation`
- bám sát nghiệp vụ hiện có của hệ thống ScamGuard AI

Ghi chú đồng bộ với code hiện tại:
- backend runtime hiện đang dùng `GeminiService` trong `backend/src/services/gemini.service.ts`
- khi Gemini không sẵn sàng hoặc lỗi, luồng hiện tại có fallback sang rule-based analyzer nội bộ
- retrieval hiện tại mới ở mức keyword search trên `knowledge_chunks`, chưa phải vector retrieval hoàn chỉnh

---

## 2. Phạm vi backend
Backend chatbot chịu trách nhiệm cho các nhóm chức năng sau:

1. xác thực người dùng và phân quyền
2. quản lý hội thoại và tin nhắn
3. phân tích nội dung nghi ngờ lừa đảo bằng Gemini
4. truy hồi tri thức liên quan bằng pipeline RAG
5. quản lý ngữ cảnh hội thoại nhiều lượt
6. quản lý kho tri thức scam
7. lưu kết quả để phục vụ đánh giá thực nghiệm
8. cung cấp API cho frontend và admin

Ngoài phạm vi của giai đoạn lõi:
- fine-tuning mô hình
- dashboard quản trị phức tạp
- realtime websocket
- crawler tự động quy mô lớn

---

## 3. Nguyên tắc thiết kế

### 3.1 Ưu tiên luồng chính
Luồng quan trọng nhất cần triển khai và tối ưu trước:
1. user gửi nội dung nghi ngờ lừa đảo
2. backend lưu message
3. backend lấy context gần nhất
4. backend truy hồi tri thức liên quan
5. backend dựng prompt có cấu trúc
6. backend gọi Gemini
7. backend validate JSON output
8. backend lưu kết quả phân tích
9. backend trả response cho frontend

### 3.2 Kiến trúc có lớp rõ ràng
Nên dùng kiến trúc phân lớp:
- Route
- Controller
- Service
- Repository
- External Provider Adapter
- Database/Vector Access

### 3.3 Chuẩn hóa output AI
Không để model trả text tự do hoàn toàn.
Gemini cần bị ràng buộc output theo schema JSON để:
- frontend render dễ
- backend validate và lưu DB dễ
- dễ benchmark và so sánh mode xử lý

### 3.4 Tách business data và retrieval data
`MySQL + Prisma` dùng cho dữ liệu nghiệp vụ.
Semantic retrieval nên tách qua một vector store riêng để tránh ép `MySQL` xử lý vector search phức tạp.

### 3.5 Dễ đánh giá học thuật
Mọi kết quả phân tích nên có:
- `riskLevel`
- `riskScore`
- `suspiciousSigns`
- `evidence`
- `recommendations`
- `followUpQuestions`
- `mode`
- `confidenceNote`

---

## 4. Stack công nghệ đề xuất

### 4.1 Backend framework
- `Node.js`
- `Express.js`

### 4.2 Database nghiệp vụ
- `MySQL 8`

### 4.3 ORM và migration
- `Prisma`

### 4.4 AI provider
- `Google Gemini` qua package `@google/genai`

### 4.5 Validation và schema
- `Zod`

### 4.6 Authentication
- `JWT`
- có thể thêm refresh token ở giai đoạn dùng thật

### 4.7 Logging
- `Pino`

### 4.8 Security middleware
- `helmet`
- `cors`
- `express-rate-limit`

### 4.9 Queue và background jobs
- `BullMQ`
- `Redis`

### 4.10 Vector retrieval
Khuyến nghị dùng một vector store/service riêng cho RAG, ví dụ:
- `Qdrant`

Vai trò:
- lưu vector cho `knowledge_chunks`
- search semantic theo câu hỏi người dùng
- rerank trước khi đưa vào prompt

### 4.11 Tích hợp AI
Backend tích hợp 2 thành phần AI:

#### Thành phần 1 - Gemini LLM
Dùng cho:
- phân tích scam
- sinh risk level và risk score
- sinh explanation và recommendations
- sinh follow-up questions khi thiếu dữ kiện

#### Thành phần 2 - Embedding provider
Dùng cho:
- tạo vector cho query của user
- tạo vector cho knowledge chunks
- hỗ trợ retrieval trong RAG

Nguyên tắc tích hợp:
- tách riêng provider config khỏi business logic
- Gemini là provider chính của giai đoạn đầu
- embedding được thiết kế ngay từ đầu để không phải đổi schema lớn về sau

---

## 5. Kiến trúc backend tổng thể

```text
Frontend
   |
   v
Express API
   |
   +-- Auth Module
   +-- Conversation Module
   +-- Message Module
   +-- Analysis Module
   +-- Retrieval Module
   +-- Knowledge Module
   +-- Evaluation Module
   +-- Admin Module
   |
   +-- Prompt Service
   +-- Context Service
   +-- Gemini Service ------------> Google Gemini API
   +-- Embedding Service ---------> Embedding API
   +-- Vector Service ------------> Qdrant or compatible vector store
   |
   +-- Prisma Repositories
   |
   v
MySQL
```

---

## 6. Luồng chính cần ưu tiên triển khai

### 6.1 Use case chính
Người dùng có thể nhập các tình huống như:
- "Họ bảo tôi chuyển cọc trước để nhận quà"
- "Tôi nhận được link xác minh tài khoản ngân hàng"
- "Tôi đã bấm vào link lạ rồi thì phải làm sao?"

Hệ thống cần trả về:
- mức độ rủi ro
- dấu hiệu nghi ngờ
- căn cứ tham chiếu
- khuyến nghị an toàn
- câu hỏi bổ sung nếu thiếu dữ kiện

### 6.2 Flow end-to-end

#### Bước 1 - Tạo hoặc chọn conversation
Frontend tạo conversation mới hoặc dùng conversation đang có.

#### Bước 2 - Gửi message
Frontend gửi message vào `POST /api/conversations/:id/messages`.

#### Bước 3 - Lưu message user
Backend lưu message user vào bảng `messages`.

#### Bước 4 - Lấy context
Backend lấy:
- `summary` của conversation
- `3-5` message gần nhất
- kết quả phân tích gần nhất nếu có

#### Bước 5 - Retrieval
Nếu mode là `rag` hoặc `rag_context`, backend:
- current-state: chuẩn hóa từ khóa và search `knowledge_chunks` bằng `contains`
- current-state: ưu tiên theo trust score và mức độ khớp từ khóa
- future-state: thay bằng embedding + vector search + rerank đầy đủ

#### Bước 6 - Build prompt
Prompt gồm:
- system instruction
- conversation context
- retrieved evidence
- JSON output schema

#### Bước 7 - Gọi Gemini
Backend gọi Gemini để phân tích và trả structured JSON.

#### Bước 8 - Parse và validate
Backend validate output bằng Zod.
Nếu output lỗi format:
- thử fallback parse
- nếu vẫn lỗi thì trả lỗi mềm và log đầy đủ cho debug

#### Bước 9 - Lưu kết quả
Backend lưu:
- assistant message
- `analysis_results`
- metadata inference

#### Bước 10 - Cập nhật conversation
Backend cập nhật:
- `summary`
- `lastRiskLevel`
- `lastRiskScore`
- `lastMessageAt`

#### Bước 11 - Trả response
Backend trả JSON chuẩn cho frontend.

---

## 7. Danh sách module backend

### 7.1 Auth module
Chức năng:
- đăng ký
- đăng nhập
- refresh token
- logout
- lấy thông tin user hiện tại
- phân quyền `user` và `admin`

API:
- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/refresh`
- `POST /api/auth/logout`
- `GET /api/auth/me`

Ưu tiên: cao nhưng sau luồng chat lõi.

### 7.2 Conversation module
Chức năng:
- tạo hội thoại
- lấy danh sách hội thoại
- lấy chi tiết hội thoại
- đổi title
- xóa mềm
- lưu summary hội thoại

API:
- `POST /api/conversations`
- `GET /api/conversations`
- `GET /api/conversations/:id`
- `PATCH /api/conversations/:id`
- `DELETE /api/conversations/:id`

Trạng thái hiện tại:
- runtime đã có `POST /api/conversations`
- runtime đã có `GET /api/conversations`
- runtime đã có `GET /api/conversations/:id`
- `PATCH` và `DELETE` vẫn là planned APIs

Ưu tiên: rất cao.

### 7.3 Message module
Chức năng:
- gửi tin nhắn user
- lấy lịch sử tin nhắn
- lưu reply assistant
- phân trang message history

API:
- `POST /api/conversations/:id/messages`
- `GET /api/conversations/:id/messages`

Ưu tiên: rất cao.

Trạng thái hiện tại:
- cả 2 endpoint trên đã có trong runtime
- `attachments` đã được nhận và lưu nhưng chưa được phân tích sâu

### 7.4 Analysis module
Đây là lõi của backend.

Chức năng:
- điều phối pipeline phân tích scam
- lấy context
- gọi retrieval
- build prompt
- gọi Gemini
- validate structured output
- lưu kết quả
- cập nhật summary hội thoại

API nội bộ:
- `analyzeConversationMessage()`
- `analyzeStandaloneText()`

API debug:
- `POST /api/analysis/preview`

Ưu tiên: rất cao.

Trạng thái hiện tại:
- logic phân tích hiện đang nằm trực tiếp trong `MessageService`
- chưa tách thành `analysis` module riêng
- chưa có `POST /api/analysis/preview`

### 7.5 Retrieval module
Chức năng:
- embedding query
- vector search
- lọc metadata
- rerank evidence
- trả top-k tài liệu liên quan

API:
- `POST /api/retrieval/search`

Ưu tiên: cao.

Trạng thái hiện tại:
- runtime đã có retrieval nội bộ để phục vụ `POST /api/conversations/:id/messages`
- chưa có retrieval API độc lập
- current-state vẫn là lexical retrieval trên DB, vector search là future-state

### 7.6 Knowledge module
Chức năng:
- thêm tài liệu tri thức
- sửa/xóa tài liệu
- chunk nội dung
- tạo embedding
- quản lý metadata
- reindex document

API:
- `POST /api/knowledge`
- `GET /api/knowledge`
- `GET /api/knowledge/:id`
- `PATCH /api/knowledge/:id`
- `DELETE /api/knowledge/:id`
- `POST /api/knowledge/:id/reindex`

Ưu tiên: cao, nhưng sau chat flow.

Trạng thái hiện tại:
- schema DB đã có `knowledge_documents` và `knowledge_chunks`
- runtime chưa có knowledge CRUD

### 7.7 Evaluation module
Chức năng:
- lưu kết quả test
- so sánh nhiều mode xử lý
- xuất số liệu cho nghiên cứu

API:
- `POST /api/evaluations/run`
- `GET /api/evaluations/results`
- `POST /api/evaluations/label`
- `GET /api/metrics/summary`

Ưu tiên: trung bình-cao.

Trạng thái hiện tại:
- schema DB đã có `experiment_runs` và `experiment_results`
- runtime chưa có evaluation APIs

### 7.8 Admin module
Chức năng:
- quản lý user
- quản lý tài liệu tri thức
- xem thống kê
- xem lỗi và health metrics mức cơ bản

API:
- `GET /api/admin/users`
- `GET /api/admin/stats`
- `GET /api/admin/logs`

Ưu tiên: sau cùng.

Trạng thái hiện tại:
- chưa có admin APIs trong runtime chatbot backend hiện tại

---

## 8. Thiết kế API chính

### 8.1 Tạo conversation
#### Endpoint
`POST /api/conversations`

#### Request body
```json
{
  "title": "Kiểm tra tin nhắn nghi lừa đảo"
}
```

#### Response
```json
{
  "success": true,
  "data": {
    "id": "conv_001",
    "title": "Kiểm tra tin nhắn nghi lừa đảo",
    "summary": null,
    "createdAt": "2026-03-23T10:00:00.000Z"
  }
}
```

#### Ghi chú
- nếu không có title, backend có thể sinh title từ message đầu tiên
- conversation gắn với user hiện tại

### 8.2 Gửi message vào conversation
#### Endpoint
`POST /api/conversations/:id/messages`

#### Request body
```json
{
  "content": "Họ bảo tôi chuyển khoản trước để giữ chỗ nhận quà",
  "mode": "rag_context",
  "attachments": []
}
```

#### Ý nghĩa field `mode`
- `prompt_only`: chỉ dùng prompt, không retrieval
- `rag`: retrieval + ít context hội thoại
- `rag_context`: retrieval + multi-turn context

#### Response mong muốn
```json
{
  "success": true,
  "data": {
    "messageId": "msg_101",
    "assistantMessageId": "msg_102",
    "analysisId": "analysis_001",
    "analysis": {
      "summary": "Tình huống có dấu hiệu yêu cầu chuyển tiền trước để nhận lợi ích không rõ ràng.",
      "riskLevel": "high",
      "riskScore": 89,
      "confidenceNote": "Mức cảnh báo cao nhưng vẫn cần xác minh thêm danh tính người gửi và bằng chứng giao dịch.",
      "suspiciousSigns": [
        "Yêu cầu chuyển tiền trước",
        "Tạo lý do nhận quà hoặc giữ chỗ",
        "Có dấu hiệu thúc ép hành động nhanh"
      ],
      "evidence": [
        {
          "documentId": "doc_001",
          "chunkId": "chunk_004",
          "title": "Cảnh báo chuyển tiền đặt cọc giả mạo",
          "snippet": "Không chuyển tiền trước cho các lời hứa nhận quà hoặc ưu đãi chưa xác minh.",
          "sourceType": "official",
          "trustScore": 0.95
        }
      ],
      "recommendations": [
        "Không chuyển tiền",
        "Xác minh danh tính người gửi",
        "Giữ lại bằng chứng hội thoại"
      ],
      "followUpQuestions": [
        "Bạn đã chuyển tiền chưa?"
      ]
    }
  }
}
```

#### Công việc backend phía sau endpoint này
1. validate request
2. xác thực user
3. kiểm tra conversation thuộc user
4. lưu message user
5. lấy context gần nhất
6. retrieval top-k nếu mode có RAG
7. build prompt
8. gọi Gemini
9. validate AI output
10. lưu assistant message
11. lưu `analysis_results`
12. cập nhật `conversations`
13. trả response

### 8.3 Lấy lịch sử messages
#### Endpoint
`GET /api/conversations/:id/messages`

#### Response
```json
{
  "success": true,
  "data": {
    "items": [
      {
        "id": "msg_101",
        "senderType": "user",
        "content": "Họ bảo tôi chuyển khoản trước để giữ chỗ nhận quà",
        "createdAt": "2026-03-23T10:01:00.000Z"
      },
      {
        "id": "msg_102",
        "senderType": "assistant",
        "content": "Tình huống này có mức rủi ro cao...",
        "analysis": {
          "riskLevel": "high",
          "riskScore": 89
        },
        "createdAt": "2026-03-23T10:01:04.000Z"
      }
    ],
    "pagination": {
      "cursor": null,
      "hasMore": false
    }
  }
}
```

### 8.4 Retrieval debug endpoint
#### Endpoint
`POST /api/retrieval/search`

#### Request body
```json
{
  "query": "xác minh tài khoản ngân hàng qua link",
  "topK": 5,
  "filters": {
    "sourceTypes": ["official", "news"],
    "categories": ["bank_impersonation"]
  }
}
```

#### Response
```json
{
  "success": true,
  "data": [
    {
      "documentId": "doc_010",
      "chunkId": "chunk_010_02",
      "title": "Cảnh báo giả mạo ngân hàng",
      "semanticScore": 0.91,
      "finalScore": 0.93,
      "snippet": "Người dùng không nên đăng nhập qua liên kết lạ tự xưng xác minh tài khoản.",
      "sourceType": "official",
      "trustScore": 0.98
    }
  ]
}
```

### 8.5 API thêm tài liệu tri thức
#### Endpoint
`POST /api/knowledge`

#### Request body
```json
{
  "title": "Cảnh báo giả mạo ngân hàng yêu cầu xác minh tài khoản",
  "sourceType": "official",
  "sourceName": "Ngân hàng A",
  "sourceUrl": "https://example.com/warning",
  "category": "bank_impersonation",
  "content": "...",
  "trustScore": 0.95,
  "publishedAt": "2026-03-10T00:00:00.000Z"
}
```

#### Xử lý backend
1. lưu document gốc
2. chunk content
3. embedding từng chunk
4. upsert vector vào vector store
5. lưu metadata vào `knowledge_chunks`

---

## 9. JSON schema chuẩn cho output AI
Backend phải ép Gemini trả gần như schema sau:

```json
{
  "summary": "string",
  "riskLevel": "low | medium | high",
  "riskScore": 0,
  "confidenceNote": "string",
  "suspiciousSigns": ["string"],
  "evidence": [
    {
      "documentId": "string",
      "chunkId": "string",
      "title": "string",
      "snippet": "string"
    }
  ],
  "recommendations": ["string"],
  "followUpQuestions": ["string"]
}
```

### Rule validation
- `riskScore` phải nằm trong khoảng `0-100`
- `riskLevel` chỉ thuộc `low`, `medium`, `high`
- mọi mảng phải luôn tồn tại dù rỗng
- không cho evidence bịa không có trong retrieval result
- backend không phụ thuộc hoàn toàn vào text tự do của model

---

## 10. Thiết kế context handling

### 10.1 Dữ liệu context cần lấy
Khi xử lý message mới, backend nên lấy:
- `3-5` message gần nhất
- `conversation.summary`
- kết quả phân tích gần nhất
- subject hiện tại của hội thoại nếu đã xác định được

### 10.2 Không nên làm
- không nhét toàn bộ lịch sử hội thoại vào prompt
- không đưa raw logs dài vào context
- không giữ summary quá cũ mà không cập nhật

### 10.3 Cách triển khai ban đầu
Giai đoạn đầu:
- lấy 5 message gần nhất
- lưu `summary` thô cho conversation

Giai đoạn sau:
- cập nhật summary định kỳ
- tách `activeTopic`
- thêm rule phát hiện user đổi chủ đề

### 10.4 Mục tiêu học thuật
Chứng minh multi-turn context giúp:
- hiểu đúng tình huống hơn
- hỏi ngược hợp lý hơn
- khuyến nghị sát thực tế hơn

---

## 11. Thiết kế RAG cho backend

### 11.1 Nguồn tri thức
Nên ưu tiên:
- cảnh báo ngân hàng
- cảnh báo từ cơ quan chức năng
- báo chí chính thống
- bộ pattern scam nội bộ
- FAQ an toàn số
- dữ liệu đã kiểm duyệt từ cộng đồng

### 11.2 Metadata mỗi tài liệu nên có
- `sourceType`
- `sourceName`
- `category`
- `trustScore`
- `publishedAt`
- `language`
- `status`

### 11.3 Chunking
Khuyến nghị:
- `300-500` tokens mỗi chunk
- overlap `50-100` tokens
- chunk theo đoạn logic thay vì cắt mù theo ký tự

### 11.4 Retrieval strategy
- topK mặc định `3` hoặc `5`
- filter theo metadata trước
- rerank theo:
  - similarity
  - trust score
  - freshness
  - category fit
- Ghi chú nâng cấp sau giai đoạn chatbot hiện tại: khi kho tri thức tăng mạnh, không nên tiếp tục phụ thuộc vào text `contains` đơn giản; cần chuyển dần sang `full-text search` của DB hoặc `vector search` thật.

### 11.5 Kiến trúc lưu trữ RAG
- `MySQL` lưu document metadata và chunk metadata
- vector store riêng lưu embedding vectors
- `knowledge_chunks.vectorRef` dùng để map giữa MySQL và vector store

---

## 12. Thiết kế database backend

### 12.1 Bảng `users`
```text
id
name
email
password_hash
role
status
last_login_at
created_at
updated_at
```

### 12.2 Bảng `refresh_tokens`
```text
id
user_id
token_hash
expires_at
revoked_at
created_at
```

### 12.3 Bảng `conversations`
```text
id
user_id
title
summary
active_topic
last_risk_level
last_risk_score
last_message_at
deleted_at
created_at
updated_at
```

### 12.4 Bảng `messages`
```text
id
conversation_id
sender_type
content
message_order
input_type
attachments_json
token_count
created_at
```

### 12.5 Bảng `analysis_results`
```text
id
conversation_id
user_message_id
assistant_message_id
mode
risk_level
risk_score
confidence_note
summary
suspicious_signs_json
evidence_json
recommendations_json
follow_up_questions_json
provider_name
model_name
retrieval_count
latency_ms
created_at
```

### 12.6 Bảng `knowledge_documents`
```text
id
title
source_type
source_name
source_url
category
content_raw
trust_score
language
status
published_at
created_at
updated_at
```

### 12.7 Bảng `knowledge_chunks`
```text
id
document_id
chunk_index
content
token_count
vector_ref
metadata_json
created_at
updated_at
```

### 12.8 Bảng `retrieval_logs`
```text
id
conversation_id
message_id
query_text
top_k
filters_json
results_json
created_at
```

### 12.9 Bảng `experiment_runs`
```text
id
name
mode
dataset_name
status
started_at
finished_at
created_at
```

### 12.10 Bảng `experiment_results`
```text
id
run_id
input_text
ground_truth_label
predicted_label
predicted_score
is_correct
notes
created_at
```

---

## 13. Cấu trúc thư mục backend đề xuất

```text
backend/
  src/
    app.ts
    server.ts

    config/
      env.ts
      prisma.ts
      logger.ts

    middleware/
      auth.middleware.ts
      error.middleware.ts
      rate-limit.middleware.ts
      request-id.middleware.ts

    modules/
      auth/
        auth.routes.ts
        auth.controller.ts
        auth.service.ts
        auth.repository.ts
        auth.validation.ts

      conversations/
        conversation.routes.ts
        conversation.controller.ts
        conversation.service.ts
        conversation.repository.ts
        conversation.validation.ts

      messages/
        message.routes.ts
        message.controller.ts
        message.service.ts
        message.repository.ts
        message.validation.ts

      analysis/
        analysis.controller.ts
        analysis.routes.ts
        analysis.service.ts
        analysis.validation.ts

      retrieval/
        retrieval.routes.ts
        retrieval.controller.ts
        retrieval.service.ts
        retrieval.validation.ts

      knowledge/
        knowledge.routes.ts
        knowledge.controller.ts
        knowledge.service.ts
        knowledge.repository.ts
        knowledge.validation.ts

      evaluation/
        evaluation.routes.ts
        evaluation.controller.ts
        evaluation.service.ts

      admin/
        admin.routes.ts
        admin.controller.ts
        admin.service.ts

    services/
      gemini.service.ts
      embedding.service.ts
      vector.service.ts
      prompt.service.ts
      context.service.ts
      summarization.service.ts

    utils/
      api-response.ts
      app-error.ts
      pagination.ts

  prisma/
    schema.prisma
```

---

## 14. Service nội bộ quan trọng

### 14.1 Gemini service
Nhiệm vụ:
- gọi Google Gemini API
- build request đúng model
- parse structured output
- log latency
- chuẩn hóa lỗi timeout, rate limit và format

#### Cấu hình cần có
- `GEMINI_API_KEY`
- `GEMINI_MODEL`
- có thể bổ sung timeout/retry config ở giai đoạn hardening

### 14.2 Prompt service
Nhiệm vụ:
- build system prompt
- build prompt theo mode
- gắn context và evidence
- ép output schema
- thêm các safety rules để tránh kết luận quá mạnh

### 14.3 Context service
Nhiệm vụ:
- lấy context gần nhất
- tạo summary hội thoại
- cắt ngữ cảnh hợp lý
- phát hiện user đổi chủ đề

### 14.4 Embedding service
Nhiệm vụ:
- gọi embedding provider
- embed query
- embed tài liệu
- chuẩn hóa vector trước khi ghi sang vector store

#### Cấu hình cần có
- `EMBEDDING_API_KEY`
- `EMBEDDING_MODEL`
- `EMBEDDING_BASE_URL`

### 14.5 Vector service
Nhiệm vụ:
- upsert vector
- search top-k tương đồng
- xóa hoặc cập nhật vector theo document/chunk

#### Cấu hình cần có
- `VECTOR_DB_URL`
- `VECTOR_DB_API_KEY`
- `VECTOR_COLLECTION_NAME`

### 14.6 Analysis service
Nhiệm vụ:
- điều phối toàn bộ pipeline chính
- quyết định mode xử lý
- chuẩn hóa response cuối
- là service quan trọng nhất trong giai đoạn lõi

---

## 15. Phân rã chi tiết luồng xử lý tại `POST /api/conversations/:id/messages`

```text
Request vào
 -> validate body
 -> xác thực user
 -> kiểm tra conversation ownership
 -> lưu message user
 -> lấy context gần nhất
 -> retrieval top-k nếu mode != prompt_only
 -> build prompt có cấu trúc
 -> gọi Gemini
 -> parse structured JSON
 -> validate output bằng Zod
 -> lưu assistant message
 -> lưu analysis result
 -> cập nhật conversation summary
 -> ghi retrieval/inference logs
 -> trả response
```

### Điểm cần log
- request id
- conversation id
- user id
- mode xử lý
- thời gian retrieval
- thời gian inference
- tổng thời gian response
- số lượng docs retrieved
- tên model

---

## 16. Bảo mật và ổn định

### 16.1 Cần có ngay từ đầu
- JWT auth
- validate request body
- rate limit cho endpoint chat
- helmet
- CORS
- xử lý lỗi tập trung
- timeout cho AI provider
- retry có kiểm soát cho retrieval và provider calls

### 16.2 Cần tránh
- không log raw token
- không log dữ liệu nhạy cảm quá chi tiết
- không đưa output chưa validate ra frontend
- không để một provider lỗi làm crash toàn bộ request pipeline

---

## 17. Kế hoạch triển khai theo giai đoạn

### Giai đoạn A - Lõi chat
Mục tiêu: chatbot trả lời được theo flow chuẩn với Gemini.

Việc cần làm:
1. setup Express + Prisma + MySQL
2. cấu hình Gemini service
3. tạo bảng `users`, `conversations`, `messages`, `analysis_results`
4. làm auth cơ bản
5. làm API conversations
6. làm API messages
7. làm `AnalysisService` bản đầu
8. làm `PromptService` bản đầu
9. validate response schema

Kết quả đầu ra:
- user tạo conversation được
- user gửi message được
- backend trả risk analysis được
- có lưu lịch sử và kết quả phân tích

### Giai đoạn B - RAG
Việc cần làm:
1. tạo bảng `knowledge_documents`, `knowledge_chunks`
2. làm API thêm tài liệu tri thức
3. chunk + embedding tài liệu
4. tích hợp vector service
5. retrieval top-k
6. nối retrieval vào flow chat

Kết quả đầu ra:
- chatbot trả lời có căn cứ hơn
- có thể trích evidence từ knowledge base

### Giai đoạn C - Multi-turn context
Việc cần làm:
1. thêm `summary` conversation
2. tối ưu `ContextService`
3. thêm `followUpQuestions`
4. thêm logic phát hiện chuyển chủ đề
5. test hội thoại nhiều lượt

Kết quả đầu ra:
- chatbot nhớ mạch hội thoại tốt hơn
- khuyến nghị sát hơn với diễn biến thực tế

### Giai đoạn D - Evaluation
Việc cần làm:
1. thêm `experiment_runs` và `experiment_results`
2. thêm API chạy dataset
3. so sánh `prompt_only`, `rag`, `rag_context`
4. tổng hợp metrics

Kết quả đầu ra:
- có số liệu để viết báo cáo NCKH

### Giai đoạn E - Vận hành
Việc cần làm:
1. thêm health metrics
2. thêm admin stats
3. thêm queue cho reindex/evaluation batch
4. chuẩn hóa logging và audit trail

Kết quả đầu ra:
- backend ổn định hơn khi triển khai thực tế

---

## 18. Ưu tiên thực hiện

### Mức 1 - Bắt buộc
- Conversation API
- Message API
- AnalysisService
- PromptService
- Gemini integration
- Response schema chuẩn
- lưu `analysis_results`

### Mức 2 - Rất quan trọng
- Auth
- RetrievalService
- Knowledge API
- ContextService
- conversation summary

### Mức 3 - Mở rộng
- Evaluation dashboard
- Admin dashboard
- Queue/background jobs
- thống kê nâng cao

---

## 19. Rủi ro kỹ thuật cần lưu ý
- Gemini trả JSON thiếu field hoặc sai kiểu
- retrieval lấy tài liệu không đủ sát nghĩa
- context dài gây nhiễu prompt và tăng chi phí
- output AI quá mạnh tay khi dữ liệu chưa đủ
- dữ liệu tri thức tiếng Việt thiếu chuẩn hóa metadata

### Cách giảm rủi ro
- validate output bằng Zod
- dùng prompt có rule chặt
- giới hạn top-k nhỏ
- ưu tiên nguồn tri thức đáng tin
- tách rõ risk score và confidence note
- lưu retrieval logs để debug và benchmark
- sau mỗi khi hoàn thiện một chức năng backend, phải test verify API tương ứng hoạt động đúng rồi mới tiếp tục chức năng kế tiếp

---

## 20. Kết luận triển khai
Thiết kế backend nên tập trung trước vào một trục xử lý rõ ràng:

**conversation -> message -> context -> retrieval -> prompt -> Gemini -> analysis result**

Đây là lõi chính của đề tài.
Khi lõi này chạy ổn định, mới mở rộng tiếp sang:
- knowledge base lớn hơn
- multi-turn tốt hơn
- module thực nghiệm
- dashboard quản trị

---

## 21. Đầu việc tiếp theo nên làm ngay
Sau tài liệu plan này, nên làm tiếp theo thứ tự:

1. viết `schema.prisma` cho các bảng lõi
2. định nghĩa contract JSON cho các endpoint chính
3. scaffold thư mục backend
4. code `POST /api/conversations/:id/messages` trước
5. sau đó mới nối retrieval và knowledge base
6. sau mỗi endpoint hoặc module hoàn thiện, test verify API và DB persistence trước khi làm tiếp
