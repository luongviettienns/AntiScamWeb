# API contracts chatbot hiện tại

## 1. Ghi chú phạm vi

Tài liệu này tổng hợp các contract API chatbot quan trọng để hiểu hệ thống runtime hiện tại.

Lưu ý:

- Đây là tài liệu mô tả ở mức thực dụng để onboard và debug.
- Source of truth cuối cùng vẫn là code route/controller/schema.
- Khi có khác biệt nhỏ giữa ví dụ trong tài liệu và implementation chi tiết, hãy ưu tiên source code.

Các nguồn tham chiếu chính:

- app routes: `backend/src/app.ts:67`
- message validation: `backend/src/modules/messages/message.validation.ts:3`
- analysis validation: `backend/src/modules/analysis/analysis.validation.ts:3`
- frontend api client: `scam-detection-chat/src/services/api.ts:154`

---

## 2. Response envelope

Hệ thống backend dùng response envelope chuẩn hóa.

Ví dụ success:

```json
{
  "success": true,
  "data": {},
  "meta": {},
  "error": null
}
```

Ví dụ error:

```json
{
  "success": false,
  "data": null,
  "meta": {},
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request body",
    "details": []
  }
}
```

---

## 3. Các endpoint chatbot quan trọng

## 3.1 Auth

### `POST /api/auth/register`

Mục đích:

- tạo tài khoản mới

### `POST /api/auth/login`

Mục đích:

- đăng nhập và nhận token

### `GET /api/auth/me`

Mục đích:

- lấy thông tin user hiện tại

---

## 3.2 Conversations

### `POST /api/conversations`

Mục đích:

- tạo hội thoại mới

Ví dụ request:

```json
{
  "title": "Kiểm tra tin nhắn nghi lừa đảo"
}
```

### `GET /api/conversations`

Mục đích:

- lấy danh sách hội thoại của user

### `GET /api/conversations/:id`

Mục đích:

- lấy metadata của một conversation

### `PATCH /api/conversations/:id`

Mục đích:

- sửa tiêu đề conversation

### `DELETE /api/conversations/:id`

Mục đích:

- xóa conversation

---

## 3.3 Messages

### `POST /api/conversations/:id/messages`

Đây là endpoint chat quan trọng nhất.

Ví dụ request:

```json
{
  "content": "Họ bảo tôi chuyển khoản trước để giữ chỗ nhận quà",
  "mode": "research",
  "attachments": []
}
```

### `mode` hỗ trợ hiện tại

- `auto`
- `prompt_only`
- `rag`
- `rag_context`
- `research`

Lưu ý: tài liệu cũ thường thiếu `auto`.

### Ví dụ response

```json
{
  "success": true,
  "data": {
    "messageId": "msg_101",
    "assistantMessageId": "msg_102",
    "analysisId": "analysis_001",
    "analysis": {
      "summary": "Tình huống có dấu hiệu yêu cầu chuyển tiền trước để nhận lợi ích không rõ ràng.",
      "riskLevel": "HIGH",
      "riskScore": 89,
      "confidenceNote": "Mức cảnh báo cao nhưng vẫn cần xác minh thêm danh tính người gửi và bằng chứng giao dịch.",
      "suspiciousSigns": [
        "Yêu cầu chuyển tiền trước",
        "Tạo lý do nhận quà hoặc giữ chỗ",
        "Có dấu hiệu thúc ép hành động nhanh"
      ],
      "evidence": [],
      "recommendations": [
        "Không chuyển tiền",
        "Xác minh danh tính người gửi",
        "Giữ lại bằng chứng hội thoại"
      ],
      "followUpQuestions": [
        "Bạn đã chuyển tiền chưa?"
      ]
    },
    "usage": {
      "retrievalCount": 3,
      "model": "gemini",
      "latencyMs": 1840,
      "grounding": {
        "used": true,
        "provider": "serper",
        "searchQueries": [
          "xac minh giao dich bat thuong"
        ],
        "sources": []
      }
    }
  }
}
```

### `GET /api/conversations/:id/messages`

Mục đích:

- lấy lịch sử message trong conversation

Response thường chứa:

- message user
- message assistant
- analysis metadata trên assistant message
- usage metadata nếu có

---

## 3.4 Analysis preview

### `POST /api/analysis/preview`

Endpoint này được frontend guest mode dùng để preview phân tích.

Frontend gọi tại:

- `scam-detection-chat/src/services/api.ts:154`

Ví dụ request:

```json
{
  "content": "Tin nhắn này nói tôi trúng thưởng và yêu cầu đóng phí trước.",
  "mode": "rag"
}
```

Ví dụ response logic:

- trả `analysis`
- trả `usage`
- không cần tạo conversation đầy đủ như auth chat flow

---

## 3.5 Retrieval API

### `POST /api/retrieval/search`

Mục đích:

- test/search retrieval độc lập với chat flow
- dùng để phân tích retrieval strategy và kết quả evidence

Service chính:

- `backend/src/modules/retrieval/retrieval.service.ts:30`

Payload có thể gồm:

- `query`
- `topK`
- `strategy`
- filters theo source type/category

Response kết quả có thể chứa:

- title
- snippet
- semanticScore
- finalScore
- sourceType
- trustScore
- retrievalMethod
- matchedTerms

---

## 3.6 Benchmark API

### `POST /api/benchmark` hoặc route benchmark liên quan

Mục đích:

- chạy benchmark và so sánh giữa các mode/strategy

Frontend benchmark UI ở:

- `scam-detection-chat/src/components/ChatBox.tsx:209`

Các mode/option benchmark nhìn thấy ở UI:

- `compare`
- `prompt_only`
- `rag`
- `rag_context`

---

## 3.7 Knowledge API

### `/api/knowledge`

Mục đích:

- quản lý tài liệu tri thức
- hỗ trợ retrieval runtime

Chức năng backend gồm:

- tạo/sửa/xóa document
- chunk content
- đồng bộ vector index

---

## 3.8 Scam report API

### `/api/scam-reports`

Mục đích:

- nhận báo cáo lừa đảo từ cộng đồng
- hỗ trợ admin moderation
- làm nguồn dữ liệu cho approved scam phone và các luồng liên quan

---

## 4. Field nào quan trọng nhất để debug chatbot

Khi nhìn vào response của chat, nên chú ý:

### `analysis.summary`
- tóm tắt kết luận

### `analysis.riskLevel`
- `LOW | MEDIUM | HIGH`

### `analysis.riskScore`
- điểm rủi ro

### `analysis.confidenceNote`
- độ chắc chắn và lý do ngắn gọn

### `analysis.evidence`
- chứng cứ nội bộ hoặc nguồn grounding

### `analysis.recommendations`
- khuyến nghị cho user

### `analysis.followUpQuestions`
- câu hỏi follow-up nếu còn thiếu dữ liệu

### `usage.retrievalCount`
- có retrieval hay không

### `usage.grounding`
- có grounding hay không
- provider nào
- query nào đã được dùng

---

## 5. Lưu ý quan trọng khi dùng tài liệu này

1. Một số ví dụ response trong tài liệu là ví dụ minh họa theo runtime hiện tại, không phải dump nguyên xi từ mọi môi trường.
2. Khả năng grounding/retrieval cụ thể phụ thuộc config runtime.
3. Nếu cần xác thực tuyệt đối field-level, hãy kiểm tra route/controller/schema tương ứng trong code.

---

## 6. Kết luận ngắn

Bộ API chatbot hiện tại không chỉ có chat message đơn thuần, mà đã bao gồm:

- auth
- preview analysis
- conversation/message runtime
- retrieval API riêng
- benchmark
- knowledge management
- scam report pipeline

Điều này phản ánh đúng bản chất hệ thống là một nền tảng anti-scam có chatbot là trung tâm, chứ không phải một endpoint chat cô lập.
