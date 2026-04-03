# Analysis Flow - `POST /api/conversations/:id/messages`

## Mục tiêu
Tài liệu này mô tả chi tiết pipeline xử lý cho endpoint quan trọng nhất của backend chatbot:

- nhận message mới
- lấy context nhiều lượt
- truy hồi evidence
- gọi Gemini theo structured output
- lưu message và analysis
- trả kết quả chuẩn cho frontend

## 1. Input contract

### Path params
```json
{
  "id": "conv_001"
}
```

### Request body
```json
{
  "content": "Họ bảo tôi chuyển khoản trước để giữ chỗ nhận quà",
  "mode": "rag_context",
  "attachments": []
}
```

### Preconditions
- user đã được xác thực
- conversation thuộc quyền user hiện tại
- `content` không rỗng
- `mode` thuộc `prompt_only | rag | rag_context`

## 2. Pipeline chi tiết

### Bước 1. Validate request
Controller validate:
- `conversationId`
- body schema
- auth context

Nếu lỗi:
- trả `400` khi body sai
- trả `401` nếu chưa đăng nhập
- trả `403` nếu conversation không thuộc user

### Bước 2. Load conversation
Service lấy:
- conversation hiện tại
- trạng thái xóa mềm
- `lastMessageAt`
- `summary`
- `activeTopic`

Nếu không thấy:
- trả `404`

### Bước 3. Persist user message
Tạo bản ghi `messages`:
- `senderType = USER`
- `content`
- `messageOrder = lastOrder + 1`
- `inputType`
- `attachments`

Mục tiêu:
- đảm bảo request nào vào cũng có dấu vết message user
- dễ debug nếu provider hoặc retrieval lỗi ở bước sau

### Bước 4. Load context
Current-state: logic context đang nằm trong `MessageService`, chưa tách thành `ContextService` riêng.

Luồng hiện tại lấy:
- `3-5` message gần nhất
- `conversation.summary`
- `analysis_results` mới nhất của conversation

Quy tắc:
- `prompt_only`: chỉ lấy context tối thiểu
- `rag`: lấy context nhẹ
- `rag_context`: lấy đầy đủ context gần nhất + summary

### Bước 5. Prepare retrieval query
Nếu mode là `rag` hoặc `rag_context`:
- chuẩn hóa câu hỏi
- có thể ghép thêm `activeTopic`
- current-state: tách search terms để query DB bằng `contains`
- future-state: tạo query text cho embedding/vector retrieval

Nếu `prompt_only`:
- bỏ qua retrieval

### Bước 6. Retrieve evidence
Current-state, retrieval đang được thực hiện ngay trong `MessageRepository`:
1. chuẩn hóa keyword từ message + `activeTopic` + `summary`
2. query `knowledge_chunks` bằng `contains`
3. join metadata từ `knowledge_chunks` và `knowledge_documents`
4. sắp xếp theo độ khớp từ khóa và `trustScore`
5. cắt còn `2-3` evidence tốt nhất tùy mode

Future-state:
- embedding query
- search vector top-k
- rerank đầy đủ theo `semanticScore`, `trustScore`, `freshness`, `categoryFit`

Đồng thời ghi `retrieval_logs` để:
- benchmark retrieval
- debug tài liệu nào đã được đưa vào prompt

### Bước 7. Build prompt
`PromptService` dựng prompt gồm 4 phần:

1. system instruction
2. user situation hiện tại
3. context conversation gần nhất
4. evidence truy hồi được

Prompt cần ép model:
- không kết luận quá mức khi chưa đủ dữ liệu
- không bịa evidence
- luôn trả JSON theo schema
- đặt follow-up questions nếu thông tin còn thiếu

### Bước 8. Call Gemini
`GeminiService` gọi `GoogleGenAI.generateContent()` với:
- model cấu hình
- prompt dạng chat hoặc analysis
- `responseMimeType = "application/json"` khi cần structured output

Output mong muốn:
```json
{
  "summary": "string",
  "riskLevel": "LOW | MEDIUM | HIGH",
  "riskScore": 0,
  "confidenceNote": "string",
  "suspiciousSigns": ["string"],
  "evidence": [],
  "recommendations": ["string"],
  "followUpQuestions": ["string"],
  "activeTopic": "string|null"
}
```

### Bước 9. Validate model output
`Zod` validate lại output cuối cùng.

Rule:
- `riskScore` trong khoảng `0-100`
- mảng không được `null`
- `riskLevel` bắt buộc hợp lệ
- evidence chỉ được tham chiếu tới documents đã retrieval

Fallback:
- nếu parse lỗi, thử chuẩn hóa lại một lần
- nếu Gemini lỗi hoặc không sẵn sàng, current-state có thể fallback về analyzer nội bộ

### Bước 10. Persist assistant message
Sau khi output hợp lệ:
- sinh `assistantContent` từ `summary + recommendations`
- lưu một `messages` mới với `senderType = ASSISTANT`

### Bước 11. Persist analysis result
Tạo bản ghi `analysis_results` với:
- `conversationId`
- `userMessageId`
- `assistantMessageId`
- `mode`
- `riskLevel`
- `riskScore`
- `confidenceNote`
- `summary`
- `suspiciousSigns`
- `evidence`
- `recommendations`
- `followUpQuestions`
- `providerName`
- `modelName`
- `retrievalCount`
- `latencyMs`

### Bước 12. Update conversation
Cập nhật `conversations`:
- `summary`
- `activeTopic`
- `lastRiskLevel`
- `lastRiskScore`
- `lastMessageAt`

### Bước 13. Return API response
Response trả cho frontend gồm:
- `messageId`
- `assistantMessageId`
- `analysisId`
- `analysis`
- `usage`

## 3. Transaction strategy

### Nên bọc transaction cho các bước DB sau:
- lưu assistant message
- lưu analysis result
- cập nhật conversation

### Không nên để Gemini call nằm trong transaction
Lý do:
- inference latency cao
- giữ transaction quá lâu
- tăng lock contention không cần thiết

## 4. Error handling

### Validation error
- HTTP `400`
- code `VALIDATION_ERROR`

### Permission error
- HTTP `401` hoặc `403`

### Conversation not found
- HTTP `404`
- code `NOT_FOUND`

### Retrieval error
- nếu mode là `rag` hoặc `rag_context`, có thể fallback:
  - degrade xuống `prompt_only`
  - log warning rõ ràng

### Gemini error
- timeout, rate limit, schema mismatch
- trả `502` hoặc `500` tùy policy
- code `AI_PROVIDER_ERROR`

## 5. Observability
Những thông tin nên log:
- `requestId`
- `userId`
- `conversationId`
- `userMessageId`
- `mode`
- `retrievalCount`
- `retrievalLatencyMs`
- `modelLatencyMs`
- `totalLatencyMs`
- `riskLevel`
- `riskScore`

## 6. Testing priorities

Nguyên tắc thực hiện:
- sau khi hoàn thiện endpoint `POST /api/conversations/:id/messages`, phải verify endpoint này chạy đúng trước khi triển khai tiếp các chức năng downstream khác
- không coi bước thiết kế hoặc code là hoàn tất nếu chưa có verify thực tế
- verify cần bao gồm cả response API và dữ liệu được persist đúng

### Unit tests
- `PromptService`
- `ContextService`
- `AnalysisService`
- output schema validation

### Integration tests
- `POST /api/conversations/:id/messages` với `prompt_only`
- `POST /api/conversations/:id/messages` với `rag`
- `POST /api/conversations/:id/messages` với JSON output lỗi
- permission check theo conversation ownership
- verify dữ liệu `messages`, `analysis_results` và `conversations` sau mỗi request thành công

### Retrieval tests
- query trả đúng top-k
- filter metadata hoạt động đúng
- rerank không làm mất tài liệu quan trọng
