# Analysis flow của endpoint chat chính

## 1. Mục tiêu

Tài liệu này mô tả pipeline kỹ thuật của endpoint quan trọng nhất trong chatbot runtime:

- `POST /api/conversations/:id/messages`

Mục tiêu của tài liệu là phản ánh **luồng code hiện tại**, không phải phiên bản kế hoạch cũ.

---

## 2. Input contract

## 2.1 Path params

```json
{
  "id": "conversation_id"
}
```

## 2.2 Request body

Ví dụ:

```json
{
  "content": "Họ bảo tôi chuyển khoản trước để giữ chỗ nhận quà",
  "mode": "research",
  "attachments": []
}
```

## 2.3 Các mode hợp lệ hiện tại

- `auto`
- `prompt_only`
- `rag`
- `rag_context`
- `research`

Khai báo tại:

- `backend/src/modules/messages/message.validation.ts:5`
- `backend/src/modules/analysis/analysis.types.ts:3`

## 2.4 Preconditions

- user đã xác thực
- conversation thuộc về user hiện tại
- `content` không rỗng
- body hợp lệ theo schema

---

## 3. Pipeline runtime hiện tại

Luồng tổng thể nằm ở:

- `backend/src/modules/messages/message.service.ts:348`

## Bước 1. Validate request và auth context

Controller parse path/body/auth context trước khi gọi service.

Các lỗi có thể gặp:

- `400` nếu body sai
- `401` nếu chưa đăng nhập
- `403` nếu conversation không thuộc user
- `404` nếu conversation không tồn tại

## Bước 2. Load conversation

Service kiểm tra conversation hiện tại.

Các trường conversation quan trọng về sau:

- `summary`
- `activeTopic`
- `lastMessageAt`

## Bước 3. Persist user message

Backend tạo bản ghi message của user trước.

Mục tiêu:

- luôn có dấu vết request trong DB
- hỗ trợ debug nếu các bước sau lỗi

Repository liên quan:

- `backend/src/modules/messages/message.repository.ts:101`

## Bước 4. Resolve approved phone intent

Backend trích xuất phone candidates và xác định xem đây có phải trường hợp nên tham chiếu approved phone registry hay không.

Các hàm quan trọng:

- `shouldReferenceApprovedPhone(...)`: `backend/src/modules/messages/message.service.ts:194`
- `createApprovedPhoneRetrievalSnapshot(...)`: `backend/src/modules/messages/message.service.ts:217`
- `createApprovedPhoneAnalysis(...)`: `backend/src/modules/messages/message.service.ts:248`

## Bước 5. Load context

Context được lấy qua service riêng:

- `backend/src/modules/analysis/context.service.ts:7`

Behavior hiện tại:

- `rag_context` lấy 4 recent messages
- mode khác lấy 2 recent messages
- luôn lấy latest analysis summary nếu có

Điều này có nghĩa file cũ từng mô tả “context còn nằm hết trong MessageService” không còn đúng với runtime hiện tại.

## Bước 6. Resolve requested mode

Service tính mode explicit thực tế từ request.

Logic chính:

- `resolveRequestedMode(...)`: `backend/src/modules/messages/message.service.ts:173`

Quy tắc:

- `research`, `prompt_only`, `rag`, `rag_context` giữ nguyên
- `auto` được route sang `rag` hoặc `rag_context`

## Bước 7. Prepare retrieval

Retrieval snapshot được chuẩn bị bởi:

- `backend/src/modules/analysis/prompt.service.ts:29`

Message flow gọi bước này tại:

- `backend/src/modules/messages/message.service.ts:404`

Snapshot retrieval có thể chứa:

- `searchTerms`
- `retrievedChunks`
- `retrievedEvidence`
- `queryText`
- `topK`
- `cacheHit`
- `strategy`

Type tại:

- `backend/src/modules/analysis/analysis.types.ts:58`

## Bước 8. Merge approved phone evidence nếu có

Nếu phone registry match, evidence deterministic nội bộ được merge vào retrieval snapshot.

Điều này giúp prompt/analysis có thêm tín hiệu mạnh từ business data.

## Bước 9. Call analysis service

Message flow gọi:

- `AnalysisService.analyze(...)`: `backend/src/modules/messages/message.service.ts:418`

Bên trong analysis service:

1. detect small-talk
2. decide effective mode
3. trust assessment
4. grounding nếu đủ điều kiện
5. Gemini analysis/chat hoặc fallback local
6. normalize analysis output

File chính:

- `backend/src/modules/analysis/analysis.service.ts:147`

## Bước 10. Approved phone override nếu cần

Ngay cả sau khi AI phân tích xong, hệ thống vẫn có thể override analysis bằng kết quả deterministic từ approved phone registry nếu exact match đủ mạnh.

Đây là lớp an toàn nghiệp vụ rất quan trọng.

## Bước 11. Persist assistant message

Sau khi có assistant content và analysis hợp lệ, backend lưu message assistant.

## Bước 12. Persist analysis result

Backend lưu `AnalysisResult` gồm các trường như:

- mode
- riskLevel
- riskScore
- confidenceNote
- summary
- suspiciousSigns
- evidence
- recommendations
- followUpQuestions
- provider/model metadata
- retrieval count
- latency

## Bước 13. Update conversation summary/state

Conversation được cập nhật các trường:

- `summary`
- `activeTopic`
- `lastRiskLevel`
- `lastRiskScore`
- `lastMessageAt`

## Bước 14. Return API response

Response trả về cho frontend gồm:

- `messageId`
- `assistantMessageId`
- `analysisId`
- `analysis`
- `usage`

---

## 4. Effective mode ở analysis layer

Ngoài requested mode ở message layer, analysis layer còn có `effectiveMode` riêng.

Theo logic hiện tại:

- nếu `params.mode === "auto"`:
  - small-talk -> `prompt_only`
  - không phải small-talk -> `rag`
- nếu mode explicit khác -> giữ nguyên

Điểm chính ở:

- `backend/src/modules/analysis/analysis.service.ts:157`

Điều này giải thích vì sao khi debug phải nhìn cả 2 lớp:

1. resolveRequestedMode ở message layer
2. effectiveMode ở analysis layer

---

## 5. Retrieval ở runtime hiện tại

Tài liệu cũ thường mô tả retrieval như thể chỉ là `contains()` keyword search. Điều đó hiện không còn đầy đủ.

Runtime hiện tại đã có:

- lexical retrieval
- semantic retrieval
- hybrid retrieval

Strategy được chọn bởi:

- `backend/src/modules/retrieval/retrieval.service.ts:16`

Tức là retrieval path phụ thuộc config runtime (`RETRIEVAL_STRATEGY`) hoặc strategy được chỉ định trong retrieval API.

---

## 6. Grounding ở runtime hiện tại

Grounding được bật khi:

- `ENABLE_WEB_GROUNDING=true`
- mode là `rag_context` hoặc `research`
- không phải small-talk

Điểm chính:

- `backend/src/modules/analysis/analysis.service.ts:177`

Provider hiện tại để tra cứu nguồn web là Serper.

---

## 7. Error handling thực tế cần chú ý

## 7.1 Validation/Auth errors

- `400`, `401`, `403`, `404`

## 7.2 Retrieval errors

- có thể dẫn đến degrade path hoặc kết quả evidence yếu hơn
- nên kiểm tra retrieval logs và strategy config

## 7.3 Provider/LLM errors

- timeout
- rate limit
- invalid JSON
- provider unavailable

Khi đó có thể xảy ra fallback local.

---

## 8. Observability: nên nhìn vào đâu

Khi debug một request, nên theo dõi:

- requestId
- userId
- conversationId
- requested mode
- effective mode
- retrieval count
- retrieval strategy
- grounding used/provider
- model latency
- total latency
- riskLevel / riskScore

Backend có pino-http request logging tại:

- `backend/src/app.ts:48`

---

## 9. Kết luận ngắn

Endpoint `POST /api/conversations/:id/messages` là trung tâm của chatbot runtime. Nó không chỉ làm một việc duy nhất, mà điều phối nhiều lớp:

- persistence
- context loading
- mode routing
- retrieval
- grounding
- AI analysis
- deterministic override
- conversation state update

Muốn hiểu chatbot hoạt động, đây là endpoint phải hiểu kỹ nhất.
