# Giải thích database: từng bảng lưu gì và ví dụ dữ liệu

## 1. Mục tiêu tài liệu

Tài liệu này giúp bạn hiểu database của project theo cách dễ dùng nhất:

- mỗi bảng dùng để làm gì
- quan hệ giữa các bảng
- dữ liệu thường được lưu dưới dạng nào
- ví dụ record thực tế trông sẽ như thế nào

Nguồn chính:
- `backend/prisma/schema.prisma:5`

Database hiện tại dùng:
- MySQL
- Prisma ORM

---

## 2. Các enum quan trọng

Trước khi nhìn từng bảng, cần hiểu một số enum.

### `UserRole`
- `USER`
- `ADMIN`

### `UserStatus`
- `ACTIVE`
- `SUSPENDED`
- `PENDING`

### `SenderType`
- `USER`
- `ASSISTANT`
- `SYSTEM`

### `InputType`
- `TEXT`
- `URL`
- `PHONE`
- `MIXED`

### `AnalysisMode`
- `PROMPT_ONLY`
- `RAG`
- `RAG_CONTEXT`
- `RESEARCH`

### `RiskLevel`
- `LOW`
- `MEDIUM`
- `HIGH`

### `KnowledgeSourceType`
- `OFFICIAL`
- `NEWS`
- `COMMUNITY`
- `INTERNAL`
- `FAQ`

### `KnowledgeStatus`
- `DRAFT`
- `ACTIVE`
- `ARCHIVED`

### `ReportStatus`
- `PENDING`
- `APPROVED`
- `REJECTED`

### `ExperimentRunStatus`
- `PENDING`
- `RUNNING`
- `COMPLETED`
- `FAILED`

---

## 3. Bảng `users`

### Khai báo
- `backend/prisma/schema.prisma:73`

### Dùng để làm gì?
Lưu tài khoản người dùng của hệ thống.

### Các cột quan trọng
- `id`: định danh user
- `name`: tên hiển thị
- `email`: email đăng nhập
- `password_hash`: mật khẩu đã băm
- `role`: USER hoặc ADMIN
- `status`: trạng thái tài khoản
- `last_login_at`: lần đăng nhập gần nhất
- `created_at`, `updated_at`

### Quan hệ
Một user có thể:
- có nhiều conversation
- có nhiều refresh token
- gửi nhiều scam reports
- review nhiều scam reports nếu là admin
- approve nhiều approved scam phone

### Ví dụ dữ liệu
```json
{
  "id": "cm1_user_001",
  "name": "Nguyen Van A",
  "email": "admin@example.com",
  "password_hash": "$2b$10$hashed...",
  "role": "ADMIN",
  "status": "ACTIVE",
  "last_login_at": "2026-04-11T10:25:00.000Z",
  "created_at": "2026-04-01T08:00:00.000Z",
  "updated_at": "2026-04-11T10:25:00.000Z"
}
```

---

## 4. Bảng `refresh_tokens`

### Khai báo
- `backend/prisma/schema.prisma:92`

### Dùng để làm gì?
Lưu refresh token phục vụ cơ chế đăng nhập dài hạn.

### Các cột quan trọng
- `user_id`: chủ sở hữu token
- `token_hash`: bản hash của refresh token
- `expires_at`: thời hạn hết hạn
- `revoked_at`: thời điểm revoke nếu có

### Ví dụ dữ liệu
```json
{
  "id": "rt_001",
  "user_id": "cm1_user_001",
  "token_hash": "$argon2id$hashed_refresh_token",
  "expires_at": "2026-05-11T10:25:00.000Z",
  "revoked_at": null,
  "created_at": "2026-04-11T10:25:00.000Z"
}
```

---

## 5. Bảng `conversations`

### Khai báo
- `backend/prisma/schema.prisma:105`

### Dùng để làm gì?
Lưu metadata của mỗi cuộc hội thoại chat.

### Các cột quan trọng
- `user_id`: user sở hữu cuộc chat
- `title`: tiêu đề cuộc chat
- `summary`: tóm tắt cuộc chat
- `active_topic`: chủ đề hiện tại
- `last_risk_level`, `last_risk_score`: snapshot rủi ro gần nhất
- `last_message_at`: lần có tin nhắn gần nhất
- `deleted_at`: soft delete nếu có

### Ý nghĩa thực tế
Đây là nơi giúp chatbot nhớ ở mức conversation-level:
- cuộc chat đang nói về chủ đề gì
- mức độ rủi ro gần đây là gì
- dùng để sort lịch sử chat

### Ví dụ dữ liệu
```json
{
  "id": "conv_001",
  "user_id": "cm1_user_002",
  "title": "Kiểm tra số điện thoại lạ",
  "summary": "Người dùng đang xác minh một số điện thoại nghi mạo danh ngân hàng.",
  "active_topic": "scam phone verification",
  "last_risk_level": "HIGH",
  "last_risk_score": 91,
  "last_message_at": "2026-04-11T09:45:00.000Z",
  "deleted_at": null,
  "created_at": "2026-04-11T09:40:00.000Z",
  "updated_at": "2026-04-11T09:45:00.000Z"
}
```

---

## 6. Bảng `messages`

### Khai báo
- `backend/prisma/schema.prisma:127`

### Dùng để làm gì?
Lưu từng message trong một conversation.

### Các cột quan trọng
- `conversation_id`
- `sender_type`: USER / ASSISTANT / SYSTEM
- `content`: nội dung message
- `message_order`: thứ tự message trong conversation
- `input_type`: TEXT / PHONE / URL / MIXED
- `attachments_json`: file đính kèm nếu có
- `token_count`: số token nếu được tính

### Ý nghĩa thực tế
Một conversation có nhiều message.
Ví dụ:
- user gửi câu hỏi
- assistant trả lời
- user hỏi tiếp
- assistant trả lời tiếp

### Ví dụ dữ liệu user message
```json
{
  "id": "msg_user_001",
  "conversation_id": "conv_001",
  "sender_type": "USER",
  "content": "Số điện thoại 0987123456 này có phải lừa đảo không?",
  "message_order": 1,
  "input_type": "PHONE",
  "attachments_json": null,
  "token_count": 18,
  "created_at": "2026-04-11T09:41:00.000Z"
}
```

### Ví dụ dữ liệu assistant message
```json
{
  "id": "msg_bot_001",
  "conversation_id": "conv_001",
  "sender_type": "ASSISTANT",
  "content": "Số điện thoại này có dấu hiệu rủi ro cao và cần tránh liên hệ.",
  "message_order": 2,
  "input_type": "TEXT",
  "attachments_json": null,
  "token_count": 42,
  "created_at": "2026-04-11T09:41:03.000Z"
}
```

---

## 7. Bảng `analysis_results`

### Khai báo
- `backend/prisma/schema.prisma:147`

### Dùng để làm gì?
Lưu kết quả phân tích có cấu trúc cho một cặp:
- user message
- assistant message

### Các cột quan trọng
- `conversation_id`
- `user_message_id`
- `assistant_message_id`
- `mode`
- `risk_level`
- `risk_score`
- `analysis_confidence`
- `confidence_note`
- `summary`
- `suspicious_signs_json`
- `evidence_json`
- `recommendations_json`
- `follow_up_questions_json`
- `provider_name`
- `model_name`
- `retrieval_count`
- `latency_ms`

### Ý nghĩa thực tế
Đây là bảng quan trọng nhất để hiểu chatbot “đã suy luận ra gì”.

### Ví dụ dữ liệu
```json
{
  "id": "analysis_001",
  "conversation_id": "conv_001",
  "user_message_id": "msg_user_001",
  "assistant_message_id": "msg_bot_001",
  "mode": "RAG",
  "risk_level": "HIGH",
  "risk_score": 91,
  "analysis_confidence": 0.89,
  "confidence_note": "Số điện thoại trùng với dữ liệu nội bộ đã được xác minh là đáng ngờ.",
  "user_explanation": "Số này có nhiều dấu hiệu rủi ro, bạn không nên liên hệ lại.",
  "internal_explanation": "Exact match approved phone registry + supporting retrieval evidence.",
  "summary": "Số điện thoại có dấu hiệu lừa đảo cao.",
  "suspicious_signs_json": [
    "Có trong dữ liệu nội bộ",
    "Liên quan đến mô hình mạo danh ngân hàng"
  ],
  "evidence_json": [
    {
      "source": "approved_phone_registry",
      "phoneNumber": "0987123456",
      "trustScore": 0.98
    }
  ],
  "recommendations_json": [
    "Không gọi lại",
    "Không chuyển tiền",
    "Báo cáo cho cơ quan chức năng nếu bị đe dọa"
  ],
  "follow_up_questions_json": [
    "Bạn đã nhận cuộc gọi hay tin nhắn từ số này chưa?"
  ],
  "provider_name": "google",
  "model_name": "gemini-3-flash-preview",
  "retrieval_count": 2,
  "latency_ms": 1370,
  "created_at": "2026-04-11T09:41:03.000Z"
}
```

---

## 8. Bảng `knowledge_documents`

### Khai báo
- `backend/prisma/schema.prisma:179`

### Dùng để làm gì?
Lưu tài liệu tri thức gốc phục vụ RAG.

### Các cột quan trọng
- `title`
- `source_type`
- `source_name`
- `source_url`
- `category`
- `content_raw`
- `trust_score`
- `language`
- `status`
- `published_at`

### Ý nghĩa thực tế
Đây là document-level knowledge.
Ví dụ:
- bài viết chính thức về phishing ngân hàng
- FAQ nội bộ về scam
- tài liệu tổng hợp mẫu lừa đảo

### Ví dụ dữ liệu
```json
{
  "id": "doc_001",
  "title": "Dấu hiệu nhận biết phishing ngân hàng",
  "source_type": "OFFICIAL",
  "source_name": "VNCERT",
  "source_url": "https://example.org/phishing-guide",
  "category": "banking_fraud",
  "content_raw": "Phishing ngân hàng thường mạo danh SMS, email hoặc website đăng nhập...",
  "trust_score": 0.95,
  "language": "vi",
  "status": "ACTIVE",
  "published_at": "2025-12-01T00:00:00.000Z",
  "created_at": "2026-04-01T09:00:00.000Z",
  "updated_at": "2026-04-01T09:00:00.000Z"
}
```

---

## 9. Bảng `knowledge_chunks`

### Khai báo
- `backend/prisma/schema.prisma:201`

### Dùng để làm gì?
Chia nhỏ `knowledge_documents` thành từng chunk để retrieval dễ hơn.

### Các cột quan trọng
- `document_id`
- `chunk_index`
- `content`
- `token_count`
- `vector_ref`
- `metadata_json`

### Ý nghĩa thực tế
RAG thường không truy hồi cả document lớn, mà truy hồi từng đoạn ngắn.

### Ví dụ dữ liệu
```json
{
  "id": "chunk_001",
  "document_id": "doc_001",
  "chunk_index": 0,
  "content": "Phishing ngân hàng thường giả mạo thương hiệu uy tín và yêu cầu người dùng nhập OTP hoặc mật khẩu.",
  "token_count": 28,
  "vector_ref": "chunk_001",
  "metadata_json": {
    "sourceType": "OFFICIAL",
    "trustScore": 0.95,
    "verificationStatus": "VERIFIED"
  },
  "created_at": "2026-04-01T09:00:01.000Z",
  "updated_at": "2026-04-01T09:00:01.000Z"
}
```

---

## 10. Bảng `approved_scam_phones`

### Khai báo
- `backend/prisma/schema.prisma:218`

### Dùng để làm gì?
Lưu các số điện thoại đã được admin duyệt là liên quan đến lừa đảo.

### Đây là bảng rất quan trọng
Vì chatbot có thể dùng bảng này như nguồn deterministic mạnh, không chỉ dựa vào AI.

### Các cột quan trọng
- `normalized_phone`
- `display_phone_number`
- `primary_scam_tactic`
- `moderation_summary`
- `latest_report_id`
- `approved_by_user_id`
- `knowledge_document_id`
- `first_approved_at`
- `last_approved_at`

### Ví dụ dữ liệu
```json
{
  "id": "approved_001",
  "normalized_phone": "0987123456",
  "display_phone_number": "0987 123 456",
  "primary_scam_tactic": "Giả danh ngân hàng yêu cầu xác minh tài khoản",
  "moderation_summary": "Đã có nhiều báo cáo trùng lặp, nội dung nhất quán với mô hình phishing ngân hàng.",
  "latest_report_id": "report_003",
  "approved_by_user_id": "cm1_admin_001",
  "knowledge_document_id": "doc_approved_phone_001",
  "first_approved_at": "2026-04-05T14:00:00.000Z",
  "last_approved_at": "2026-04-10T08:30:00.000Z",
  "created_at": "2026-04-05T14:00:00.000Z",
  "updated_at": "2026-04-10T08:30:00.000Z"
}
```

---

## 11. Bảng `scam_phone_reports`

### Khai báo
- `backend/prisma/schema.prisma:240`

### Dùng để làm gì?
Lưu báo cáo lừa đảo do người dùng gửi lên.

### Các cột quan trọng
- `reporter_user_id`
- `raw_phone_number`
- `normalized_phone`
- `scam_tactic`
- `details`
- `status`
- `reviewed_by_user_id`
- `review_note`
- `reviewed_at`
- `approved_phone_id`

### Ý nghĩa thực tế
Đây là input của cộng đồng vào hệ thống moderation.

### Ví dụ dữ liệu
```json
{
  "id": "report_003",
  "reporter_user_id": "cm1_user_002",
  "raw_phone_number": "0987 123 456",
  "normalized_phone": "0987123456",
  "scam_tactic": "Giả danh ngân hàng yêu cầu OTP",
  "details": "Người gọi tự xưng nhân viên ngân hàng, nói tài khoản bị khóa và yêu cầu đọc OTP.",
  "status": "PENDING",
  "reviewed_by_user_id": null,
  "review_note": null,
  "reviewed_at": null,
  "approved_phone_id": null,
  "created_at": "2026-04-11T09:20:00.000Z",
  "updated_at": "2026-04-11T09:20:00.000Z"
}
```

### Ví dụ sau khi được duyệt
```json
{
  "id": "report_003",
  "reporter_user_id": "cm1_user_002",
  "raw_phone_number": "0987 123 456",
  "normalized_phone": "0987123456",
  "scam_tactic": "Giả danh ngân hàng yêu cầu OTP",
  "details": "Người gọi tự xưng nhân viên ngân hàng, nói tài khoản bị khóa và yêu cầu đọc OTP.",
  "status": "APPROVED",
  "reviewed_by_user_id": "cm1_admin_001",
  "review_note": "Thông tin phù hợp với nhiều báo cáo trước đó.",
  "reviewed_at": "2026-04-11T10:00:00.000Z",
  "approved_phone_id": "approved_001",
  "created_at": "2026-04-11T09:20:00.000Z",
  "updated_at": "2026-04-11T10:00:00.000Z"
}
```

---

## 12. Bảng `retrieval_logs`

### Khai báo
- `backend/prisma/schema.prisma:267`

### Dùng để làm gì?
Lưu log của retrieval để phục vụ debug, audit, evaluation.

### Các cột quan trọng
- `conversation_id`
- `message_id`
- `query_text`
- `top_k`
- `filters_json`
- `results_json`

### Ý nghĩa thực tế
Cho phép biết:
- query retrieval là gì
- top-k bao nhiêu
- hệ thống truy hồi ra chunk nào

### Ví dụ dữ liệu
```json
{
  "id": "retrieval_001",
  "conversation_id": "conv_001",
  "message_id": "msg_user_001",
  "query_text": "0987123456 lừa đảo ngân hàng OTP",
  "top_k": 5,
  "filters_json": {
    "category": "banking_fraud"
  },
  "results_json": [
    {
      "chunkId": "chunk_001",
      "score": 0.91,
      "strategy": "hybrid"
    },
    {
      "chunkId": "chunk_002",
      "score": 0.85,
      "strategy": "hybrid"
    }
  ],
  "created_at": "2026-04-11T09:41:01.000Z"
}
```

---

## 13. Bảng `system_settings`

### Khai báo
- `backend/prisma/schema.prisma:284`

### Dùng để làm gì?
Lưu runtime settings/secret được quản lý từ admin.

### Ví dụ hiện tại
Bảng này vừa được thêm để hỗ trợ:
- quản lý `GEMINI_API_KEY` từ admin settings

### Các cột quan trọng
- `key`
- `value_encrypted`
- `is_secret`
- `description`
- `updated_by_user_id`
- `updated_at`

### Ví dụ dữ liệu
```json
{
  "id": "setting_001",
  "key": "GEMINI_API_KEY",
  "value_encrypted": "base64iv:base64tag:base64ciphertext",
  "is_secret": true,
  "description": "Gemini API key managed from admin settings",
  "updated_by_user_id": "cm1_admin_001",
  "updated_at": "2026-04-11T11:10:00.000Z",
  "created_at": "2026-04-11T11:10:00.000Z"
}
```

### Lưu ý quan trọng
Không bao giờ hiển thị raw key cho frontend. Frontend chỉ nên thấy masked value như:

```json
{
  "apiKeyMasked": "AIzaSy...9xK"
}
```

---

## 14. Bảng `experiment_runs`

### Khai báo
- `backend/prisma/schema.prisma:298`

### Dùng để làm gì?
Lưu một lần chạy benchmark/evaluation.

### Các cột quan trọng
- `name`
- `mode`
- `dataset_name`
- `status`
- `started_at`
- `finished_at`

### Ví dụ dữ liệu
```json
{
  "id": "exp_run_001",
  "name": "benchmark-rag-april",
  "mode": "RAG",
  "dataset_name": "anti_scam_eval_v1",
  "status": "COMPLETED",
  "started_at": "2026-04-11T08:00:00.000Z",
  "finished_at": "2026-04-11T08:03:00.000Z",
  "created_at": "2026-04-11T08:00:00.000Z"
}
```

---

## 15. Bảng `experiment_results`

### Khai báo
- `backend/prisma/schema.prisma:313`

### Dùng để làm gì?
Lưu từng kết quả cụ thể trong một run benchmark.

### Các cột quan trọng
- `run_id`
- `input_text`
- `ground_truth_label`
- `predicted_label`
- `predicted_score`
- `is_correct`
- `notes`

### Ví dụ dữ liệu
```json
{
  "id": "exp_result_001",
  "run_id": "exp_run_001",
  "input_text": "Tôi trúng thưởng nhưng phải đóng phí trước.",
  "ground_truth_label": "SCAM",
  "predicted_label": "SCAM",
  "predicted_score": 92.5,
  "is_correct": true,
  "notes": "Classic advance-fee scam pattern.",
  "created_at": "2026-04-11T08:00:05.000Z"
}
```

---

## 16. Quan hệ tổng quát giữa các bảng

Có thể hiểu như sau:

```text
User
 ├─ RefreshToken
 ├─ Conversation
 │   ├─ Message
 │   ├─ AnalysisResult
 │   └─ RetrievalLog
 ├─ ScamPhoneReport (reporter)
 ├─ ScamPhoneReport (reviewer nếu ADMIN)
 └─ ApprovedScamPhone (approvedBy nếu ADMIN)

KnowledgeDocument
 └─ KnowledgeChunk

ScamPhoneReport
 └─ có thể được liên kết sang ApprovedScamPhone sau khi được duyệt

ExperimentRun
 └─ ExperimentResult

SystemSetting
 └─ lưu cấu hình hệ thống như GEMINI_API_KEY
```

---

## 17. Nếu muốn hiểu chatbot từ database thì nên nhìn bảng nào trước?

## Để hiểu user/chat runtime
Xem theo thứ tự:
1. `users`
2. `conversations`
3. `messages`
4. `analysis_results`

## Để hiểu RAG/tri thức
Xem theo thứ tự:
1. `knowledge_documents`
2. `knowledge_chunks`
3. `retrieval_logs`

## Để hiểu anti-scam moderation
Xem theo thứ tự:
1. `scam_phone_reports`
2. `approved_scam_phones`

## Để hiểu benchmark
Xem theo thứ tự:
1. `experiment_runs`
2. `experiment_results`

## Để hiểu runtime config mới
Xem:
1. `system_settings`

---

## 18. Kết luận

Database của project này không chỉ dùng để lưu user và chat history. Nó còn là nền tảng cho:

- memory mức conversation
- structured analysis
- knowledge base cho RAG
- moderation cộng đồng
- approved scam phone deterministic evidence
- benchmark/evaluation
- runtime settings admin

Nếu muốn hiểu hệ thống bằng dữ liệu, thì `conversations`, `messages`, `analysis_results`, `knowledge_documents`, `scam_phone_reports` và `approved_scam_phones` là các bảng quan trọng nhất cần xem trước.
