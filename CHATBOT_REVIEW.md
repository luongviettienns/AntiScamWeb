# Review kỹ thuật chatbot AntiScam AI

## 1. Tổng quan hệ thống

Chatbot hiện tại không phải là một chatbot LLM thuần túy chỉ nhận prompt và trả lời. Đây là một hệ thống **hybrid AI** kết hợp giữa:

- giao diện chat realtime ở frontend
- backend điều phối hội thoại và phân tích
- lưu trữ hội thoại, kết quả phân tích, tri thức và benchmark bằng MySQL/Prisma
- nhiều chế độ suy luận khác nhau: `prompt_only`, `rag`, `rag_context`, `research`, `auto`
- retrieval nhiều chiến lược: lexical, semantic, hybrid
- grounding từ web khi cần
- fallback nội bộ khi model ngoài không sẵn sàng hoặc lỗi
- cơ chế ưu tiên dữ liệu xác thực nội bộ như approved phone registry

Về bản chất, đây là một nền tảng phân tích rủi ro lừa đảo theo mô hình **retrieval-augmented conversational analysis system**.

---

## 2. Kiến trúc tổng thể

## 2.1 Frontend

Frontend được xây bằng React và tổ chức theo hướng SPA. Một số điểm chính:

- giao diện chat chính: `scam-detection-chat/src/pages/user/ChatPage.tsx:13`
- hộp chat điều phối chính: `scam-detection-chat/src/components/ChatBox.tsx:29`
- ô nhập và chọn mode: `scam-detection-chat/src/components/InputBox.tsx:5`
- render tin nhắn và thẻ phân tích: `scam-detection-chat/src/components/MessageBubble.tsx:46`
- lớp gọi API: `scam-detection-chat/src/services/api.ts:76`

Frontend hiện hỗ trợ:

- guest preview mode
- authenticated conversation mode
- history hội thoại
- benchmark UI cơ bản
- token refresh trong API wrapper

## 2.2 Backend

Backend là Node.js + Express, tổ chức theo module. Điểm vào chính:

- app composition: `backend/src/app.ts:32`
- server bootstrap: `backend/src/server.ts:5`

Các route chính được mount tại `backend/src/app.ts:67`:

- `/api/auth`
- `/api/analysis`
- `/api/benchmark`
- `/api/conversations`
- `/api/evaluations`
- `/api/knowledge`
- `/api/metrics`
- `/api/retrieval`
- `/api/scam-reports`

Middleware chính tại `backend/src/app.ts:34` và `backend/src/app.ts:45`:

- rate limiting cho auth/chat
- `helmet`
- `cors`
- `express.json`
- `pino-http`

## 2.3 Database

Hệ thống dùng MySQL qua Prisma.

- schema Prisma: `backend/prisma/schema.prisma:5`

Các model quan trọng:

- `User`: `backend/prisma/schema.prisma:73`
- `Conversation`: `backend/prisma/schema.prisma:105`
- `Message`: `backend/prisma/schema.prisma:127`
- `AnalysisResult`: `backend/prisma/schema.prisma:147`
- `KnowledgeDocument`: `backend/prisma/schema.prisma:179`
- `KnowledgeChunk`: `backend/prisma/schema.prisma:201`
- `ApprovedScamPhone`: `backend/prisma/schema.prisma:218`
- `ScamPhoneReport`: `backend/prisma/schema.prisma:240`
- `RetrievalLog`: `backend/prisma/schema.prisma:267`
- `ExperimentRun`, `ExperimentResult`: `backend/prisma/schema.prisma:284`

## 2.4 Tầng AI và retrieval

Hệ thống hiện có ba lớp suy luận/chứng cứ chính:

1. **Prompt-only / local analysis**
2. **RAG nội bộ từ knowledge base**
3. **Web grounding / research**

Ngoài ra còn có:

- Gemini cho sinh phân tích hoặc chat response: `backend/src/services/gemini.service.ts:331`
- embedding service: `backend/src/services/embedding.service.ts:75`
- vector store service: `backend/src/services/vector-store.service.ts:31`
- grounding provider Serper: `backend/src/services/grounding/serper-grounding.provider.ts:100`

---

## 3. Các module chức năng chính

## 3.1 Conversation và message

Luồng hội thoại được tổ chức quanh `Conversation` và `Message`.

- route conversation: `backend/src/modules/conversations/conversation.routes.ts:21`
- route messages dưới conversation: `backend/src/modules/conversations/conversation.routes.ts:27`
- controller xử lý message: `backend/src/modules/messages/message.controller.ts:33`
- service chính: `backend/src/modules/messages/message.service.ts:348`
- repository dữ liệu: `backend/src/modules/messages/message.repository.ts:39`

Chức năng:

- tạo hội thoại
- lưu message người dùng
- sinh assistant message
- lưu analysis result
- lấy lại history để render ở frontend

## 3.2 Analysis

Module analysis là lõi ra quyết định chuyên môn.

- route preview: `backend/src/modules/analysis/analysis.routes.ts:29`
- controller: `backend/src/modules/analysis/analysis.controller.ts:19`
- service điều phối: `backend/src/modules/analysis/analysis.service.ts:147`
- context loader: `backend/src/modules/analysis/context.service.ts:7`
- prompt/retrieval prep: `backend/src/modules/analysis/prompt.service.ts:29`
- type mode: `backend/src/modules/analysis/analysis.types.ts:3`

Module này xử lý:

- small-talk detection
- chọn mode hiệu lực
- trust assessment
- gọi model ngoài hoặc fallback local
- kết hợp retrieval evidence
- kết hợp grounding evidence
- sinh summary, risk score, suspicious signs, recommendations

## 3.3 Retrieval

Hệ thống có ba chiến lược retrieval chính:

- lexical: `backend/src/modules/retrieval/lexical-retrieval.strategy.ts:47`
- semantic: `backend/src/modules/retrieval/semantic-retrieval.strategy.ts:13`
- hybrid: `backend/src/modules/retrieval/hybrid-retrieval.strategy.ts:25`

Service điều phối retrieval:

- `backend/src/modules/retrieval/retrieval.service.ts:30`

Knowledge search thực tế lấy từ message repository:

- lexical DB search: `backend/src/modules/messages/message.repository.ts:282`
- semantic candidates: `backend/src/modules/messages/message.repository.ts:310`

## 3.4 Knowledge base

Knowledge base đóng vai trò nguồn tri thức nội bộ cho RAG.

- service quản lý: `backend/src/modules/knowledge/knowledge.service.ts:60`

Chức năng:

- tạo/cập nhật/xóa tài liệu tri thức
- chunk nội dung thành đoạn nhỏ
- đồng bộ vector index
- phục vụ retrieval

## 3.5 Scam report và approved phone

Đây là lớp dữ liệu nghiệp vụ rất quan trọng.

- route scam report: `backend/src/modules/scam-reports/scam-report.routes.ts:26`
- exact phone match trong chat flow: `backend/src/modules/messages/message.service.ts:381`

Khi người dùng hỏi về số điện thoại, hệ thống có thể ưu tiên dữ liệu deterministic từ `ApprovedScamPhone` thay vì chỉ dựa vào LLM.

## 3.6 Benchmark

- benchmark service: `backend/src/modules/benchmark/benchmark.service.ts:203`
- benchmark UI ở frontend: `scam-detection-chat/src/components/ChatBox.tsx:209`

Benchmark hỗ trợ so sánh các mode/phương án như:

- `prompt_only`
- `rag`
- `rag_context`
- `research`
- `semantic`
- `hybrid`

---

## 4. Các chế độ hoạt động của chatbot

Hệ thống hiện hỗ trợ các mode sau:

- `auto`
- `prompt_only`
- `rag`
- `rag_context`
- `research`

Khai báo type mode tại `backend/src/modules/analysis/analysis.types.ts:3`.

Validation request tại:

- `backend/src/modules/analysis/analysis.validation.ts:3`
- `backend/src/modules/messages/message.validation.ts:3`

## 4.1 `prompt_only`

Chế độ này bỏ qua retrieval hoặc dùng tối thiểu, thiên về phân tích trực tiếp từ nội dung đầu vào.

Phù hợp khi:

- input rõ ràng
- không cần knowledge base
- muốn phản hồi nhanh

## 4.2 `rag`

Chế độ này dùng retrieval nội bộ để kéo thêm chunk kiến thức liên quan.

Mapping mode tại `backend/src/modules/analysis/analysis.types.ts:98`.

Đây là mode phù hợp cho:

- kiểm tra nội dung nghi lừa đảo dựa trên tri thức nội bộ
- tra cứu pattern scam
- tăng grounding nội bộ so với prompt-only

## 4.3 `rag_context`

Đây là biến thể dùng retrieval nhưng ưu tiên ngữ cảnh hội thoại nhiều hơn.

Khác biệt kỹ thuật:

- context service lấy nhiều recent messages hơn: `backend/src/modules/analysis/context.service.ts:8`
- prompt dùng nhiều recent messages hơn ở `backend/src/modules/analysis/analysis.service.ts:222`
- có thể bật grounding khi đủ điều kiện ở `backend/src/modules/analysis/analysis.service.ts:177`

Phù hợp khi người dùng đang follow-up một vụ việc đã trao đổi trước đó.

## 4.4 `research`

Mode thiên về tra cứu web/grounding.

Điều kiện bật grounding:

- `ENABLE_WEB_GROUNDING=true`
- mode là `rag_context` hoặc `research`
- không phải small-talk

Xem tại `backend/src/modules/analysis/analysis.service.ts:177`.

## 4.5 `auto`

Đây là mode điều phối tự động.

Logic resolve mode nằm ở `backend/src/modules/messages/message.service.ts:173`.

Nguyên tắc:

- nếu user chọn explicit mode thì giữ nguyên
- nếu `auto`, hệ thống sẽ heuristic để quyết định `rag` hay `rag_context`
- nếu là follow-up mạnh thì nâng lên `rag_context`
- nếu không thì dùng `rag`

Heuristic follow-up nằm tại `backend/src/modules/messages/message.service.ts:126`.

---

## 5. Các kỹ thuật và thuật toán đang sử dụng

## 5.1 Heuristic mode selection

Đây không phải bộ phân loại ML độc lập mà là rule-based decision logic.

Hàm chính:

- `resolveRequestedMode(...)`: `backend/src/modules/messages/message.service.ts:173`
- `shouldUpgradeToContextMode(...)`: `backend/src/modules/messages/message.service.ts:126`
- `shouldUseLightweightMode(...)`: `backend/src/modules/messages/message.service.ts:86`

Ý nghĩa:

- phát hiện follow-up ngắn
- tận dụng recent history
- chọn `rag_context` khi câu hỏi phụ thuộc ngữ cảnh trước đó

Ví dụ:

```text
User 1: Tôi nhận tin nhắn tự xưng ngân hàng yêu cầu bấm link.
User 2: Nếu tôi đã bấm rồi thì sao?
```

Nếu mode là `auto`, câu hỏi thứ hai dễ được nâng sang `rag_context` vì nó không đủ nghĩa nếu tách riêng khỏi lịch sử.

## 5.2 Lexical retrieval

Lexical retrieval hoạt động bằng cách tìm chunk có chứa term phù hợp trong DB.

Điểm chính:

- search DB bằng `contains(term)`: `backend/src/modules/messages/message.repository.ts:282`
- scoring chunk: `backend/src/modules/retrieval/lexical-retrieval.strategy.ts:98`
- cache in-memory TTL 60s: `backend/src/modules/retrieval/lexical-retrieval.strategy.ts:13`

Đặc điểm kỹ thuật:

- nhanh, đơn giản
- phù hợp keyword match
- yếu với paraphrase hoặc diễn đạt gián tiếp

## 5.3 Semantic retrieval

Semantic retrieval dùng vector similarity.

Điểm chính:

- strategy: `backend/src/modules/retrieval/semantic-retrieval.strategy.ts:13`
- embedding query và chunk: `backend/src/services/embedding.service.ts:75`
- vector search: `backend/src/services/vector-store.service.ts:38`

Semantic retrieval tốt hơn lexical trong trường hợp:

- người dùng diễn đạt khác wording tài liệu
- có synonym hoặc cách diễn đạt mềm

## 5.4 Hybrid retrieval

Hybrid retrieval chạy lexical và semantic song song rồi rerank.

Điểm chính:

- chạy song song: `backend/src/modules/retrieval/hybrid-retrieval.strategy.ts:48`
- công thức rerank: `backend/src/modules/retrieval/hybrid-retrieval.strategy.ts:82`

Trọng số hiện tại:

- lexical: `0.25`
- semantic: `0.45`
- trust: `0.30`

Đây là một hướng thiết kế hợp lý vì:

- lexical mạnh ở exact phrase
- semantic mạnh ở meaning match
- trust bổ sung tín hiệu chất lượng nguồn

## 5.5 Embedding

Embedding service hỗ trợ 2 provider:

### a. Internal embedding

- tokenize: `backend/src/services/embedding.service.ts:9`
- term frequency: `backend/src/services/embedding.service.ts:16`

Đây là embedding nội bộ kiểu bag-of-words/TF đơn giản. Ưu điểm là nhẹ, rẻ, dễ chạy local. Nhược điểm là chất lượng semantic hạn chế.

### b. Gemini embedding

- gọi external embedding nếu cấu hình API key: `backend/src/services/embedding.service.ts:100`

Nếu dùng Gemini embedding thì chất lượng semantic retrieval sẽ tốt hơn internal embedding.

## 5.6 Vector store

`VectorStoreService` hỗ trợ 2 backend:

- internal cosine similarity local: `backend/src/services/vector-store.service.ts:38`
- Qdrant: `backend/src/services/vector-store.service.ts:54`

Qdrant hỗ trợ:

- ensure collection
- upsert chunks
- vector search

Điều này cho thấy code đã chuẩn bị khả năng mở rộng từ local prototype sang vector DB chuyên dụng.

## 5.7 Web grounding

Grounding provider hiện tại là Serper.

- provider: `backend/src/services/grounding/serper-grounding.provider.ts:100`

Quy trình kỹ thuật:

1. suy ra search query từ nội dung và intent
2. gọi Serper để lấy kết quả web
3. chuẩn hóa nguồn
4. tính trust/độ phù hợp
5. đưa vào analysis prompt như external evidence

Một số logic nhận diện intent và xây query ở `backend/src/services/grounding/serper-grounding.provider.ts:39`.

Đây là một dạng **tool-augmented retrieval** chứ không chỉ nội bộ knowledge base.

## 5.8 Trust scoring

Analysis không chỉ trả risk score mà còn đánh giá độ chắc chắn của chứng cứ.

Điểm chính:

- average trust: `backend/src/modules/analysis/analysis.service.ts:58`
- trust explanation và calibration: `backend/src/modules/analysis/analysis.service.ts:170`

Output liên quan:

- `analysisConfidence`
- `confidenceNote`
- `evidence`
- `recommendations`
- `followUpQuestions`

Ý nghĩa:

- nếu evidence yếu, hệ thống hạ độ chắc chắn
- đề xuất người dùng xác minh thêm
- giảm nguy cơ overclaim từ LLM

## 5.9 Short-term memory / conversation context

Hệ thống hiện có conversation-local memory.

Nguồn từ `ContextService.load()` tại `backend/src/modules/analysis/context.service.ts:7`.

Các thành phần context:

- recent messages
- latest analysis summary
- conversation summary
- active topic

Schema conversation cũng có:

- `summary`
- `activeTopic`
- `lastRiskLevel`
- `lastRiskScore`

ở `backend/prisma/schema.prisma:108`.

## 5.10 Deterministic override với approved phone

Đây là kỹ thuật rất quan trọng trong nghiệp vụ anti-scam.

Luồng:

1. tách phone candidates
2. kiểm tra user có đang hỏi về số điện thoại không
3. tra approved phone registry
4. đưa evidence này vào retrieval snapshot
5. có thể override kết quả AI bằng analysis deterministic nếu exact match mạnh

Các điểm chính ở `backend/src/modules/messages/message.service.ts:381` và `backend/src/modules/messages/message.service.ts:429`.

Ưu điểm:

- tăng độ tin cậy
- giải thích được
- giảm lệ thuộc hoàn toàn vào model

## 5.11 Validation bằng Zod

Request được validate bằng Zod ở cả preview và message create:

- `backend/src/modules/analysis/analysis.validation.ts:3`
- `backend/src/modules/messages/message.validation.ts:3`

Điều này giúp:

- chặn mode không hợp lệ
- chuẩn hóa schema request
- giảm lỗi runtime do input sai

## 5.12 Benchmark kỹ thuật

Benchmark service nằm tại `backend/src/modules/benchmark/benchmark.service.ts:203`.

Các metric hiện có gồm:

- accuracy
- confusion matrix
- retrieval hit rate
- topic match rate
- trust-weighted accuracy

Điều này cho thấy hệ thống đã nghĩ đến đánh giá chất lượng đa chiều, không chỉ accuracy thuần.

---

## 6. Luồng hoạt động kỹ thuật end-to-end

## 6.1 Guest preview flow

Luồng guest là luồng stateless, không lưu conversation đầy đủ.

### Bước 1: user nhập nội dung và chọn mode

- input selector: `scam-detection-chat/src/components/InputBox.tsx:5`

### Bước 2: frontend gọi preview API

- `ChatBox.handleSendMessage(...)`: `scam-detection-chat/src/components/ChatBox.tsx:123`
- guest branch: `scam-detection-chat/src/components/ChatBox.tsx:135`
- API call: `scam-detection-chat/src/services/api.ts:154`

Ví dụ request:

```http
POST /api/analysis/preview
Content-Type: application/json

{
  "content": "Tin nhắn này nói tôi trúng thưởng và yêu cầu đóng phí trước.",
  "mode": "rag"
}
```

### Bước 3: backend validate và phân tích

- controller validate: `backend/src/modules/analysis/analysis.controller.ts:19`
- service preview: `backend/src/modules/analysis/analysis.service.ts:375`

### Bước 4: frontend render assistant preview

- map preview thành bot message: `scam-detection-chat/src/components/ChatBox.tsx:137`

Đặc điểm:

- không tạo conversation chính thức
- không lưu full history conversation
- phù hợp dùng thử nhanh

## 6.2 Authenticated conversation flow

Đây là luồng đầy đủ nhất của chatbot.

### Bước 1: gửi message

- frontend gọi `sendMessage(...)`: `scam-detection-chat/src/services/api.ts:180`
- ChatBox xử lý auth flow: `scam-detection-chat/src/components/ChatBox.tsx:161`

Ví dụ request:

```http
POST /api/conversations/:id/messages
Authorization: Bearer <token>
Content-Type: application/json

{
  "content": "Số điện thoại 09xxxxxxx này có phải lừa đảo không?",
  "mode": "auto",
  "attachments": []
}
```

### Bước 2: controller parse request

- `backend/src/modules/messages/message.controller.ts:33`

### Bước 3: persist user message

- `MessageService.createMessage()`: `backend/src/modules/messages/message.service.ts:348`
- lưu user message với retry tránh conflict order: `backend/src/modules/messages/message.repository.ts:101`

### Bước 4: approved phone pre-check

- extract phone candidates: `backend/src/modules/messages/message.service.ts:382`
- check registry: `backend/src/modules/messages/message.service.ts:383`

### Bước 5: load context

- context service: `backend/src/modules/analysis/context.service.ts:7`
- gọi load context trong message flow: `backend/src/modules/messages/message.service.ts:387`

### Bước 6: resolve effective mode

- `resolveRequestedMode(...)`: `backend/src/modules/messages/message.service.ts:173`
- invoked trong flow: `backend/src/modules/messages/message.service.ts:391`

### Bước 7: retrieval

- prepare retrieval snapshot: `backend/src/modules/analysis/prompt.service.ts:29`
- gọi từ message flow: `backend/src/modules/messages/message.service.ts:404`
- merge approved-phone evidence nếu có: `backend/src/modules/messages/message.service.ts:413`

### Bước 8: analysis

- gọi `AnalysisService.analyze(...)`: `backend/src/modules/messages/message.service.ts:418`

Bên trong `AnalysisService.analyze(...)`:

1. detect small-talk: `backend/src/modules/analysis/analysis.service.ts:156`
2. tính effective mode: `backend/src/modules/analysis/analysis.service.ts:157`
3. trust assessment: `backend/src/modules/analysis/analysis.service.ts:170`
4. bật grounding nếu đủ điều kiện: `backend/src/modules/analysis/analysis.service.ts:177`
5. nếu Gemini hoạt động thì dùng Gemini chat/analysis: `backend/src/modules/analysis/analysis.service.ts:182` và `backend/src/modules/analysis/analysis.service.ts:212`
6. nếu lỗi thì fallback local: `backend/src/modules/analysis/analysis.service.ts:273`

### Bước 9: deterministic override nếu exact phone match mạnh

- `backend/src/modules/messages/message.service.ts:429`

### Bước 10: persist assistant message + analysis

- `backend/src/modules/messages/message.service.ts:450`
- repository persist bundle: `backend/src/modules/messages/message.repository.ts:398`

### Bước 11: frontend reload history để đồng bộ

- `scam-detection-chat/src/components/ChatBox.tsx:171`
- render message bubble qua `mapBackendMessageToUi(...)`: `scam-detection-chat/src/components/ChatBox.tsx:95`

---

## 7. Ví dụ kỹ thuật cụ thể

## 7.1 Ví dụ mode auto chuyển sang rag_context

Giả sử người dùng chat như sau:

```text
User: Tôi nhận tin nhắn nói tài khoản ngân hàng bị khóa.
Bot: Đây có thể là phishing. Bạn không nên bấm link.
User: Nếu tôi đã nhập OTP rồi thì sao?
```

Câu hỏi thứ ba phụ thuộc mạnh vào ngữ cảnh của câu đầu. Với `auto`, hệ thống có thể:

- load recent messages
- nhận diện đây là follow-up ngắn
- nâng mode từ `rag` lên `rag_context`

Từ đó bot sẽ trả lời dựa trên cả ngữ cảnh trước đó, thay vì chỉ nhìn riêng câu “Nếu tôi đã nhập OTP rồi thì sao?”.

## 7.2 Ví dụ prompt_only

Input:

```text
Người này nói tôi trúng thưởng nhưng cần đóng 500k tiền thủ tục trước.
```

Với `prompt_only`, hệ thống có thể chỉ dùng nội dung trực tiếp để suy luận:

- có dấu hiệu “trúng thưởng”
- yêu cầu trả tiền trước
- pattern phổ biến của advance-fee scam

Không cần retrieval nếu input đã quá rõ.

## 7.3 Ví dụ rag

Input:

```text
Người này gửi link đăng nhập giống ngân hàng và nói cần xác minh tài khoản.
```

Với `rag`, hệ thống có thể:

- truy vấn knowledge base với các terms như `ngân hàng`, `xác minh tài khoản`, `link đăng nhập`
- lấy ra knowledge chunks về phishing giả mạo ngân hàng
- đưa evidence nội bộ vào prompt phân tích

Kết quả sẽ có grounding nội bộ mạnh hơn prompt-only.

## 7.4 Ví dụ research/web grounding

Input:

```text
Tôi thấy một website lạ tự xưng là trung tâm hỗ trợ hoàn tiền. Có thông tin gì về website này không?
```

Với `research` và `ENABLE_WEB_GROUNDING=true`, hệ thống có thể:

- sinh search query phù hợp
- tra Serper/web
- thu thập nguồn bên ngoài
- dùng nguồn ngoài để tăng độ chắc chắn hoặc cảnh báo thêm

## 7.5 Ví dụ approved phone deterministic override

Input:

```text
Số 09xxxxxx này có phải số lừa đảo không?
```

Nếu số này đã có exact match trong `ApprovedScamPhone`, hệ thống có thể:

- bỏ qua phần không chắc chắn từ AI
- trả kết quả mạnh hơn dựa trên dữ liệu nội bộ đã duyệt
- tăng trust và explainability

Đây là một chiến lược rất phù hợp với bài toán chống lừa đảo.

---

## 8. Ví dụ response phân tích

Một response create message điển hình có thể có cấu trúc gần như sau:

```json
{
  "messageId": "msg_user_1",
  "assistantMessageId": "msg_bot_1",
  "analysisId": "analysis_1",
  "analysis": {
    "summary": "Nội dung có nhiều dấu hiệu lừa đảo kiểu yêu cầu chuyển tiền/xác minh khẩn cấp.",
    "riskLevel": "HIGH",
    "riskScore": 92,
    "analysisConfidence": 0.88,
    "confidenceNote": "Có nhiều dấu hiệu trùng với mẫu phishing và ép thao tác khẩn cấp.",
    "userExplanation": "Tin nhắn tạo cảm giác khẩn cấp và yêu cầu thao tác nhạy cảm.",
    "internalExplanation": "Matched known phishing indicators from knowledge base.",
    "suspiciousSigns": [
      "Tạo áp lực thời gian",
      "Yêu cầu nhấp link lạ",
      "Mạo danh tổ chức tài chính"
    ],
    "recommendations": [
      "Không bấm vào đường link",
      "Liên hệ trực tiếp ngân hàng qua kênh chính thức",
      "Đổi mật khẩu nếu đã nhập thông tin"
    ],
    "followUpQuestions": [
      "Bạn đã nhấp vào link chưa?",
      "Bạn đã cung cấp OTP hoặc mật khẩu chưa?"
    ]
  },
  "usage": {
    "retrievalCount": 3,
    "latencyMs": 620,
    "model": "gemini",
    "grounding": {
      "used": true,
      "provider": "serper",
      "searchQueries": [
        "ngân hàng phishing xác minh tài khoản",
        "mạo danh ngân hàng otp lừa đảo"
      ],
      "sources": []
    }
  }
}
```

---

## 9. Nhận xét kỹ thuật khách quan

## 9.1 Điểm mạnh

### a. Kiến trúc nhiều lớp khá tốt

Hệ thống không bị dồn toàn bộ logic vào controller hay một service duy nhất. Các phần chính được tách tương đối rõ:

- message
- analysis
- retrieval
- knowledge
- benchmark
- grounding
- embedding
- vector store

Điều này giúp bảo trì, mở rộng và review tốt hơn.

### b. Không phụ thuộc hoàn toàn vào LLM

Đây là điểm rất quan trọng. Hệ thống có:

- local fallback
- deterministic approved phone override
- retrieval nội bộ
- trust scoring

Nhờ đó kết quả không hoàn toàn phụ thuộc vào một lời gọi model ngoài.

### c. Có tư duy RAG tương đối đầy đủ

Hệ thống đã có:

- lexical retrieval
- semantic retrieval
- hybrid reranking
- vector store abstraction
- web grounding
- benchmark

Đây là mức độ khá tốt cho một đồ án/nghiên cứu ứng dụng.

### d. Có định hướng explainability

Output không chỉ có kết luận mà còn có:

- suspicious signs
- recommendations
- confidence note
- evidence
- follow-up questions

Điều này phù hợp với bài toán phân tích lừa đảo.

### e. Tận dụng dữ liệu nghiệp vụ nội bộ

Approved phone registry là một lớp tri thức nghiệp vụ rất giá trị và có tính thực chiến cao.

## 9.2 Điểm yếu và hạn chế

### a. Mode selection còn heuristic

Logic `auto -> rag/rag_context` hiện là rule-based. Điều này ổn cho prototype nhưng chưa đủ mạnh khi input đa dạng.

### b. Semantic retrieval còn phụ thuộc embedding đơn giản

Nếu đang dùng internal embedding thì semantic quality vẫn còn hạn chế, nhất là với tiếng Việt đa biến thể.

### c. Lexical search chưa phải search engine chuyên dụng

Việc dùng `contains(term)` trong DB phù hợp prototype nhưng không lý tưởng khi knowledge base lớn.

### d. Frontend chưa expose hết năng lực backend

Backend đã có `rag_context` nhưng frontend chat hiện không cho user chọn trực tiếp mode này trong dropdown tại `scam-detection-chat/src/components/InputBox.tsx:5`.

### e. Auth flow chưa stream response

Hiện tại frontend gửi message rồi gọi lại history, chưa có streaming token-by-token hoặc chunk-by-chunk. UX vì vậy chưa tối ưu khi latency cao.

### f. Benchmark chưa hoàn toàn end-to-end

Benchmark có ích nhưng chưa phản ánh toàn bộ production path nếu không chạy đủ full LLM + grounding + persistence + UI timing.

## 9.3 Rủi ro kỹ thuật

### a. Hallucination

Dù có trust layer, phần summary và recommendation vẫn có thể bị model diễn giải quá mức.

### b. Trust score hiện mang tính handcrafted

Việc chấm trust và rerank hiện vẫn là heuristic thủ công, cần dữ liệu thực nghiệm để calibration tốt hơn.

### c. Cache in-memory không phù hợp multi-instance

Lexical retrieval cache bằng `Map` local process tại `backend/src/modules/retrieval/lexical-retrieval.strategy.ts:13`, không phù hợp nếu scale nhiều instance.

### d. Rủi ro XSS ở frontend nếu sanitize chưa chặt

`MessageBubble` dùng `rehypeRaw` tại `scam-detection-chat/src/components/MessageBubble.tsx:87`. Nếu nội dung sinh ra không được sanitize chặt, đây là bề mặt cần chú ý.

---

## 10. Đánh giá mức độ trưởng thành kỹ thuật

Nếu nhìn theo góc độ kỹ thuật, chatbot này ở mức:

- **tốt hơn một chatbot CRUD + LLM wrapper thông thường**
- **đã có nền tảng nghiên cứu nghiêm túc cho anti-scam assistant**
- **vẫn còn tính prototype ở vài lớp quan trọng**

Cụ thể:

### Mạnh ở:

- tổ chức hệ thống
- RAG đa chiến lược
- deterministic business rule
- benchmark và retrieval logging
- trust-aware analysis

### Chưa mạnh ở:

- semantic quality nếu dùng embedding nội bộ
- mode selection thông minh
- streaming UX
- search engine ở quy mô lớn
- calibration bằng dữ liệu thực

---

## 11. Gợi ý cải thiện kỹ thuật

## 11.1 Ngắn hạn

1. expose đầy đủ mode frontend, đặc biệt `rag_context`
2. thêm streaming response cho chat
3. tăng sanitize cho render markdown/html
4. thêm metrics rõ hơn cho grounding success rate và retrieval precision
5. viết thêm test cho mode selection và approved phone override

## 11.2 Trung hạn

1. thay lexical DB `contains` bằng BM25/OpenSearch/Meilisearch/Typesense
2. dùng embedding model tốt hơn cho tiếng Việt
3. chuyển cache retrieval sang Redis nếu scale nhiều instance
4. bổ sung citation/source attribution rõ hơn ở UI
5. chuẩn hóa evaluation dataset anti-scam thực tế

## 11.3 Dài hạn

1. thêm long-term memory hoặc entity memory
2. dùng classifier riêng cho mode selection
3. calibration layer cho `riskScore` và `analysisConfidence`
4. async indexing pipeline cho knowledge base
5. production-grade observability cho retrieval và model quality

---

## 12. Kết luận cuối cùng

Chatbot hiện tại là một hệ thống **phân tích lừa đảo dựa trên hội thoại có tăng cường tri thức**. Giá trị kỹ thuật chính của hệ thống nằm ở chỗ nó không chỉ gọi model để trả lời, mà đã xây dựng được một pipeline tương đối hoàn chỉnh gồm:

- quản lý hội thoại
- context loading
- mode selection
- retrieval đa chiến lược
- web grounding
- trust scoring
- deterministic business override
- benchmark đánh giá

Đây là một nền tảng khá tốt cho đồ án, nghiên cứu hoặc sản phẩm thử nghiệm trong miền anti-scam. Nếu tiếp tục đầu tư đúng hướng vào retrieval chất lượng cao, semantic embedding, calibration, streaming UX và production search, hệ thống này có thể tiến gần hơn đến một trợ lý phân tích lừa đảo thực chiến.
