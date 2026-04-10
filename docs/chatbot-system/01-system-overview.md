# Tổng quan hệ thống chatbot hiện tại

## 1. Bản chất hệ thống

Chatbot hiện tại không phải là chatbot LLM thuần túy. Đây là một hệ thống **hybrid AI** kết hợp nhiều lớp xử lý:

- frontend chat để người dùng nhập nội dung và xem phân tích
- backend xử lý hội thoại, phân tích rủi ro và lưu lịch sử
- knowledge base nội bộ cho retrieval
- web grounding khi cần tra cứu thêm nguồn ngoài
- deterministic business logic cho các trường hợp đặc thù như số điện thoại đã được admin duyệt
- fallback nội bộ khi provider AI ngoài lỗi hoặc không khả dụng

Về bản chất, hệ thống này là một **retrieval-augmented conversational anti-scam assistant**.

---

## 2. Kiến trúc tổng thể

## 2.1 Frontend

Frontend được xây dựng bằng React.

Các điểm quan trọng:

- trang chat chính: `scam-detection-chat/src/pages/user/ChatPage.tsx:13`
- component chat điều phối chính: `scam-detection-chat/src/components/ChatBox.tsx:29`
- input box và mode selector: `scam-detection-chat/src/components/InputBox.tsx:5`
- hiển thị tin nhắn và thẻ phân tích: `scam-detection-chat/src/components/MessageBubble.tsx:46`
- API wrapper: `scam-detection-chat/src/services/api.ts:76`

Frontend hiện hỗ trợ:

- guest preview
- conversation cho user đăng nhập
- history hội thoại
- benchmark UI cơ bản
- chọn mode chat ở dropdown

## 2.2 Backend

Backend là ứng dụng Express theo kiến trúc module.

Entry point:

- app creation: `backend/src/app.ts:32`
- server bootstrap: `backend/src/server.ts:5`

Các API chính được mount ở `backend/src/app.ts:67`:

- `/api/auth`
- `/api/analysis`
- `/api/benchmark`
- `/api/conversations`
- `/api/evaluations`
- `/api/knowledge`
- `/api/metrics`
- `/api/retrieval`
- `/api/scam-reports`

Middleware chính:

- rate limit cho auth/chat: `backend/src/app.ts:34`
- `helmet`, `cors`, `express.json`, `pino-http`: `backend/src/app.ts:45`

## 2.3 Database

Hệ thống dùng MySQL thông qua Prisma.

Schema chính nằm tại:

- `backend/prisma/schema.prisma:5`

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

---

## 3. Các lớp xử lý AI chính

## 3.1 LLM / Gemini

Gemini được dùng cho:

- structured analysis output
- chat response khi appropriate
- grounding-enhanced analysis khi có nguồn ngoài

Tích hợp chính nằm ở:

- `backend/src/services/gemini.service.ts:331`

## 3.2 Local fallback

Khi provider AI lỗi hoặc không sẵn sàng, hệ thống có thể fallback sang phân tích nội bộ.

Điểm điều phối chính:

- `backend/src/modules/analysis/analysis.service.ts:147`

## 3.3 Retrieval nội bộ

Hệ thống retrieval hiện tại không chỉ có lexical mà còn đã có semantic và hybrid ở runtime:

- lexical: `backend/src/modules/retrieval/lexical-retrieval.strategy.ts:47`
- semantic: `backend/src/modules/retrieval/semantic-retrieval.strategy.ts:13`
- hybrid: `backend/src/modules/retrieval/hybrid-retrieval.strategy.ts:25`
- retrieval service chọn strategy: `backend/src/modules/retrieval/retrieval.service.ts:16`

## 3.4 Grounding từ web

Grounding hiện có provider Serper.

- provider: `backend/src/services/grounding/serper-grounding.provider.ts:100`
- điều kiện bật grounding: `backend/src/modules/analysis/analysis.service.ts:177`

---

## 4. Các module chatbot chính

## 4.1 Message/conversation runtime

Luồng chat chính đi qua:

- routes conversation: `backend/src/modules/conversations/conversation.routes.ts:21`
- message controller: `backend/src/modules/messages/message.controller.ts:33`
- message service: `backend/src/modules/messages/message.service.ts:348`
- message repository: `backend/src/modules/messages/message.repository.ts:39`

## 4.2 Analysis runtime

Lõi phân tích nằm ở:

- analysis routes: `backend/src/modules/analysis/analysis.routes.ts:29`
- analysis service: `backend/src/modules/analysis/analysis.service.ts:147`
- context service: `backend/src/modules/analysis/context.service.ts:7`
- prompt service: `backend/src/modules/analysis/prompt.service.ts:29`
- analysis types: `backend/src/modules/analysis/analysis.types.ts:3`

## 4.3 Knowledge base

Knowledge runtime nằm ở:

- `backend/src/modules/knowledge/knowledge.service.ts:60`

Vai trò:

- lưu tài liệu tri thức
- chunk nội dung
- index vector
- phục vụ retrieval

## 4.4 Scam report và approved phone registry

Các route và repository này hỗ trợ logic nghiệp vụ anti-scam rất quan trọng:

- route scam report: `backend/src/modules/scam-reports/scam-report.routes.ts:26`
- approved phone được dùng trong chat flow: `backend/src/modules/messages/message.service.ts:217`

## 4.5 Benchmark và evaluation

- benchmark service: `backend/src/modules/benchmark/benchmark.service.ts:203`
- benchmark UI: `scam-detection-chat/src/components/ChatBox.tsx:209`

---

## 5. Các mode của chatbot

Các request mode hiện tại ở backend:

- `auto`
- `prompt_only`
- `rag`
- `rag_context`
- `research`

Khai báo tại:

- `backend/src/modules/analysis/analysis.types.ts:3`

Mapping sang analysis mode nội bộ tại:

- `backend/src/modules/analysis/analysis.types.ts:98`

Ý nghĩa ngắn gọn:

- `prompt_only`: phân tích trực tiếp từ input
- `rag`: retrieval nội bộ + phân tích
- `rag_context`: retrieval + context hội thoại sâu hơn
- `research`: thiên về grounding/web evidence hơn
- `auto`: backend tự chọn mode explicit phù hợp

---

## 6. Vì sao chatbot này khác chatbot thường

Điểm khác biệt chính:

1. Không chỉ gọi model rồi trả câu trả lời.
2. Có retrieval nhiều chiến lược.
3. Có memory ngữ cảnh hội thoại ngắn hạn.
4. Có grounding từ web.
5. Có deterministic override cho approved phone.
6. Có benchmark để so sánh phương án.
7. Có persistence đầy đủ cho conversation/message/analysis.

Điều đó làm hệ thống này gần với một **AI decision support system** hơn là chatbot hỏi đáp đơn giản.

---

## 7. Hạn chế hiện tại cần nhớ khi đọc hệ thống

Dù kiến trúc tương đối tốt, vẫn có vài điểm cần lưu ý:

- mode selection hiện chủ yếu heuristic/rule-based
- chất lượng semantic retrieval phụ thuộc embedding provider/config
- nếu dùng internal embedding thì semantic quality còn hạn chế
- frontend chưa khai thác hết mọi năng lực backend ở tất cả màn hình
- benchmark chưa đồng nghĩa với production quality tuyệt đối

---

## 8. Đọc tiếp tài liệu nào sau file này

Sau khi đọc file này, nên đọc tiếp theo thứ tự:

1. `02-operation-guide.md`
2. `03-modes-and-routing.md`
3. `04-analysis-flow.md`
4. `05-rag-retrieval-techniques.md`
5. `06-api-contracts.md`
6. `07-grounding-setup.md`
