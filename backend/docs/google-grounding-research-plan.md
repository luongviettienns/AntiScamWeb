# Google Grounding And Research Integration Plan

## 1. Mục tiêu

Tài liệu này mô tả kế hoạch triển khai đầy đủ cho 2 hướng mở rộng chatbot hiện tại:

- `search grounding`: dùng Google Search grounding trong `@google/genai` để lấy thêm nguồn web thời gian thực.
- `research`: sản phẩm hóa một chế độ chatbot riêng có khả năng kiểm chứng bằng nguồn web, hiển thị rõ hơn cho người dùng và có khả năng đánh giá riêng.

Mục tiêu của lộ trình này là:

- tận dụng kiến trúc backend hiện có thay vì làm lại flow chat
- giữ an toàn cho contract và dữ liệu đang chạy
- triển khai theo từng phase nhỏ, rollback được
- ưu tiên giá trị thực tế cho bài toán anti-scam: có nguồn, có đánh giá nguồn, có fallback an toàn

## 2. Trạng thái hiện tại

### Đã có sẵn

- backend đã gom gọi Gemini vào `backend/src/services/gemini.service.ts`
- flow chat runtime rõ ràng: `message -> analysis -> GeminiService`
- output phân tích đã có `evidence`, `recommendations`, `followUpQuestions`
- DB đã có chỗ lưu `analysis_results`, `retrieval_logs`, `knowledge_documents`, `knowledge_chunks`
- frontend đã có chọn mode cơ bản và luồng gửi chat hoạt động ổn
- grounded Gemini path đã tồn tại trong backend:
  - `GeminiService` đã có `analyzeMessageWithGrounding(...)`
  - Google Search tool đã được gọi qua `tools: [{ googleSearch: {} }]`
  - `groundingMetadata` đã được parse và merge vào `analysis.evidence`
  - `AnalysisService` đã có retry từ grounded sang Gemini thường, rồi mới fallback local rule engine

### Hạn chế hiện tại

- mode frontend và contract sản phẩm ban đầu mới xoay quanh `prompt_only`, `rag`, `rag_context`
- trước khi mở rộng branch hiện tại, `research` chưa được chuẩn hóa xuyên suốt từ API đến persistence
- UI chưa hiển thị citation/source từ web
- benchmark và evaluation ban đầu chưa đo grounded/research mode đầy đủ
- trust scoring hiện chủ yếu phục vụ retrieval nội bộ, chưa tối ưu sâu cho nguồn web

### Gap còn thiếu để thành sản phẩm hoàn chỉnh

- chuẩn hóa `research` mode từ validation, controller, service đến persistence
- tách rõ response metadata cho grounded sources thay vì chỉ trộn vào `analysis.evidence`
- persist `RESEARCH` nhất quán trong DB thay vì dựa vào alias mode cũ
- mở rộng benchmark/evaluation để so sánh `research` với `rag_context`
- chốt strategy rollout giữa feature flag grounding và public-facing research mode

## 3. Phạm vi sản phẩm

### In scope

- thêm Google Search grounding cho Gemini
- dùng grounded result để enrich `analysis.evidence`
- bổ sung logging và fallback cho grounded path
- mở rộng dần thành mode `research`
- hiển thị nguồn cho người dùng ở phase sau
- benchmark và hardening ở phase cuối

### Out of scope cho lộ trình này

- deep research nhiều bước kiểu planner-agent hoàn chỉnh
- queue/background crawling riêng
- vector search semantic thực thụ cho web documents
- workflow moderation/citation review riêng cho admin

## 4. Nguyên tắc triển khai

1. Không phá flow chat hiện tại nếu chưa cần.
2. Không đổi schema DB sớm nếu có thể tránh.
3. Search grounding phải có fallback về Gemini thường, sau đó mới fallback về local rule engine.
4. Chỉ mở `research` mode ra UI sau khi grounded path backend đủ ổn định.
5. Nguồn web phải được chuẩn hóa và chấm trust tối thiểu trước khi hiển thị nổi bật cho người dùng.

## 5. Kiến trúc mục tiêu

### Kiến trúc sau Phase 1

- frontend vẫn gửi `prompt_only`, `rag`, `rag_context`
- backend tự quyết định bật grounding cho `rag_context` khi có cờ cấu hình
- Gemini grounded response được map vào `analysis.evidence`

### Kiến trúc sau Phase 2

- frontend có thể gửi `mode = research`
- backend có nhánh `research` rõ ràng trong `AnalysisService`
- DB persist được `RESEARCH`
- response có metadata rõ hơn về grounded sources

### Kiến trúc sau Phase 3

- UI hiển thị nguồn tốt hơn
- benchmark có mode `research`
- logging/metrics theo dõi grounded effectiveness
- trust scoring nguồn web tốt hơn

## 6. Phase 1 - Search Grounding MVP

### Mục tiêu

- tích hợp Google Search grounding vào backend
- chưa cần mở mode `research` cho người dùng cuối
- chỉ enrich grounded evidence vào flow `rag_context`
- không đổi schema DB

### Trạng thái

- `implemented` ở mức backend MVP trong branch hiện tại
- phần còn thiếu chủ yếu là productize `research` mode, persistence, contract và benchmark

### Công việc chính

1. Thêm cấu hình env:
   - `ENABLE_GOOGLE_GROUNDING`
   - `GEMINI_RESEARCH_MODEL`
   - `RESEARCH_MAX_SOURCES`

2. Mở rộng `GeminiService`:
   - thêm `analyzeMessageWithGrounding(...)`
   - gọi `generateContent` với `tools: [{ googleSearch: {} }]`
   - parse `groundingMetadata`
   - merge nguồn grounded vào `analysis.evidence`

3. Mở rộng `AnalysisService`:
   - chỉ bật grounding khi:
     - `ENABLE_GOOGLE_GROUNDING = true`
     - `effectiveMode === rag_context`
     - không phải small talk
   - nếu grounded path lỗi thì retry bằng Gemini thường
   - nếu Gemini thường lỗi thì fallback local rule engine như cũ

4. Logging:
   - `grounded`
   - `sourceCount`
   - `webSearchQueries`
   - `groundedAttempted`

5. Test:
   - grounded path chạy đúng
   - fallback từ grounded sang Gemini thường chạy đúng
   - typecheck pass

### File chính

- `backend/src/config/env.ts`
- `backend/.env.example`
- `backend/src/services/gemini.service.ts`
- `backend/src/modules/analysis/analysis.service.ts`
- `backend/src/modules/analysis/analysis.service.test.ts`

### Kết quả mong đợi

- chatbot `rag_context` có thể lấy thêm nguồn web
- `analysis.evidence` có nguồn grounded
- chưa bắt buộc có `research` mode chính thức ở API trong phase này
- rollout có thể bật/tắt bằng env flag

### Rủi ro

- metadata grounding không phải lúc nào cũng đầy đủ
- latency tăng so với `rag_context` cũ
- trust scoring nguồn web mới chỉ ở mức heuristic cơ bản

### Điều kiện hoàn thành

- backend grounded call hoạt động ổn
- fallback path hoạt động
- typecheck pass
- test service pass

## 7. Phase 2 - Research Mode API And Backend

### Mục tiêu

- biến grounding capability thành một chế độ sản phẩm rõ ràng: `research`
- chuẩn hóa nhánh xử lý này từ request đến persistence

### Trạng thái

- `in_progress` trong branch hiện tại
- backend đang được mở rộng để:
  - nhận `mode = research`
  - persist `RESEARCH`
  - trả về `usage.grounding`
  - benchmark/evaluate được research mode

### Công việc chính

1. Mở rộng mode type:
   - `ChatRequestMode` thêm `research`
   - `AnalysisMode` thêm `RESEARCH`

2. Cập nhật validation và controller:
   - `message.validation.ts`
   - `message.controller.ts`
   - preview API nếu muốn hỗ trợ research preview

3. Cập nhật `AnalysisService`:
   - thêm routing riêng cho `research`
   - tách rõ logic `grounded rag_context` và `research`
   - quyết định fallback cho research

4. Cập nhật `MessageService`:
   - cho phép nhận `mode = research`
   - persist mode đúng
   - không auto downgrade research như `rag_context -> rag`

5. Cập nhật `GeminiService`:
   - bổ sung prompt profile riêng cho research
   - có thể giữ chung grounded provider path nhưng khác policy/prompt

6. Cập nhật contract docs:
   - request cho `POST /messages` nhận `research`
   - response example cho research
   - thêm `usage.grounding` gồm `used`, `searchQueries`, `sources`

7. Cập nhật tests:
   - validation test
   - contract test cho research
   - service tests cho routing research

### Cân nhắc DB

Nếu muốn persist `RESEARCH` đúng chuẩn trong bảng `analysis_results`, cần:

- thêm `RESEARCH` vào enum `AnalysisMode` trong Prisma schema
- migrate MySQL enum
- regenerate Prisma client

Nếu muốn rollout nhanh hơn mà chưa sửa schema, có thể tạm dùng `RAG_CONTEXT` trong DB cho phase chuyển tiếp, nhưng đây chỉ nên là giải pháp rất ngắn hạn.

### File chính dự kiến

- `backend/src/modules/analysis/analysis.types.ts`
- `backend/src/modules/messages/message.validation.ts`
- `backend/src/modules/messages/message.controller.ts`
- `backend/src/modules/messages/message.service.ts`
- `backend/src/modules/analysis/analysis.service.ts`
- `backend/src/services/gemini.service.ts`
- `backend/contracts/chatbot-api-contracts.md`
- `backend/prisma/schema.prisma`

### Kết quả mong đợi

- API hỗ trợ `research`
- backend xử lý research như một mode chính thức
- dữ liệu được persist nhất quán
- response trả về đủ metadata grounding để UI/benchmark dùng lại

### Rủi ro

- đụng migration enum trong DB
- contract test cũ phải cập nhật
- nếu prompt không tách rõ, research và grounded `rag_context` dễ bị chồng chéo trách nhiệm

### Điều kiện hoàn thành

- request `mode = research` qua API thành công
- mode được persist đúng trong DB
- contract tests pass

## 8. Phase 3 - Frontend Research UX

### Mục tiêu

- cho phép người dùng chọn mode `research`
- hiển thị nguồn/citation rõ ràng để người dùng thấy giá trị của research mode

### Công việc chính

1. Cập nhật `InputBox.jsx`:
   - thêm nút `Research`
   - mô tả mode rõ ràng hơn

2. Cập nhật `ChatBox.jsx`:
   - giữ mode hiện tại rõ ràng trong UI
   - có thể hiển thị badge `Grounded` hoặc `Research`

3. Cập nhật `MessageBubble.jsx`:
   - render tóm tắt source
   - hiển thị top sources
   - cho phép click link nguồn

4. Cân chỉnh UX:
   - tránh làm bubble quá nặng
   - chỉ hiển thị 2-3 nguồn đầu tiên
   - giữ mobile friendly

### File chính dự kiến

- `scam-detection-chat/src/components/InputBox.jsx`
- `scam-detection-chat/src/components/ChatBox.jsx`
- `scam-detection-chat/src/components/MessageBubble.jsx`
- nếu cần: `scam-detection-chat/src/services/api.js`

### Kết quả mong đợi

- người dùng chọn được research mode
- thấy rõ bằng chứng và nguồn
- trải nghiệm chatbot tốt hơn, dễ giải thích hơn

### Rủi ro

- UI dễ bị rối nếu đưa quá nhiều source
- cần cân bằng giữa readability và thông tin kiểm chứng

### Điều kiện hoàn thành

- chọn được `Research`
- message bot hiển thị nguồn grounded/research ổn định

## 9. Phase 4 - Trust Scoring And Evidence Quality

### Mục tiêu

- tăng độ tin cậy của research mode cho bài toán anti-scam
- không chỉ có nguồn, mà còn đánh giá được mức độ đáng tin của nguồn

### Công việc chính

1. Thiết kế heuristic/domain policy:
   - `OFFICIAL`
   - `NEWS`
   - `COMMUNITY`
   - `UNKNOWN`

2. Chấm trust score theo domain:
   - domain chính phủ, ngân hàng, cơ quan chính thức
   - báo chí lớn
   - forum, social, nguồn không xác minh

3. Chuẩn hóa evidence schema tốt hơn:
   - `title`
   - `sourceName`
   - `sourceUrl`
   - `excerpt`
   - `trustScore`
   - `sourceType`
   - `searchQuery`
   - `grounded`

4. Cập nhật prompt policy:
   - nếu nguồn yếu, giảm confidence
   - nếu nguồn mâu thuẫn, yêu cầu follow-up thay vì kết luận mạnh

### Kết quả mong đợi

- anti-scam analysis ít phụ thuộc mù quáng vào web result
- grounded evidence có giá trị hơn cho quyết định rủi ro

### Rủi ro

- heuristic domain không bao phủ hết
- dễ cần tinh chỉnh nhiều lần khi test thực tế

### Điều kiện hoàn thành

- evidence source type/trust score có tính nhất quán
- confidenceNote phản ánh đúng độ mạnh của nguồn

## 10. Phase 5 - Benchmark, Metrics, And Evaluation

### Mục tiêu

- đo được research/grounding có thực sự cải thiện chất lượng hay không

### Công việc chính

1. Mở rộng benchmark:
   - thêm mode `research`
   - hoặc thêm biến thể `rag_context_grounded`

2. Bổ sung metrics:
   - grounded hit rate
   - average source count
   - latency increase
   - trust-weighted accuracy

3. Bổ sung evaluation scenarios:
   - yêu cầu xác minh website ngân hàng
   - kiểm tra domain lạ
   - kiểm tra cảnh báo scam mới có tính thời sự
   - trường hợp grounded source yếu hoặc nhiễu

4. Logging vận hành:
   - source domains
   - fallback rate
   - provider timeout rate

### File chính dự kiến

- `backend/src/modules/benchmark/benchmark.service.ts`
- datasets benchmark/evaluation
- metrics controller/repository nếu cần mở rộng

### Kết quả mong đợi

- có dữ liệu định lượng để quyết định bật research rộng hơn
- tránh triển khai xong nhưng không chứng minh được hiệu quả

### Điều kiện hoàn thành

- benchmark chạy được cho grounded/research mode
- có metrics so sánh với mode cũ

## 11. Phase 6 - Hardening And Rollout

### Mục tiêu

- chuẩn bị cho rollout thực tế hoặc demo ổn định

### Công việc chính

1. Rate limit / quota awareness cho grounded mode
2. Cấu hình rollout bằng env flag
3. Theo dõi timeout và provider availability
4. Chốt default mode policy:
   - chỉ user chọn research
   - hoặc auto bật với một số case cần dữ liệu mới
5. Chuẩn bị rollback plan:
   - tắt `ENABLE_GOOGLE_GROUNDING`
   - giữ nguyên flow Gemini thường

### Kết quả mong đợi

- grounded/research mode có thể bật tắt an toàn
- không làm hỏng chat core khi provider chậm hoặc lỗi

### Điều kiện hoàn thành

- rollout plan rõ
- rollback plan rõ
- vận hành thử ổn định

## 12. Backlog Ưu Tiên

### Ưu tiên cao

- hoàn thiện Phase 2 `research mode`
- chốt migration enum `RESEARCH` và regenerate Prisma client
- chuẩn hóa `usage.grounding` và evidence schema cho grounded mode

### Ưu tiên trung bình

- frontend hiển thị sources
- trust scoring tốt hơn
- benchmark grounded/research

### Ưu tiên thấp hơn

- auto-routing sang research theo heuristic
- tối ưu citation UX
- advanced evaluation dashboards

## 13. Ước lượng thời gian

### Đã làm

- Phase 1: khoảng `1.5 - 2 ngày công`

### Còn lại

- Phase 2: `1 - 2 ngày công`
- Phase 3: `0.5 - 1.5 ngày công`
- Phase 4: `1 - 2 ngày công`
- Phase 5: `1 - 2 ngày công`
- Phase 6: `0.5 - 1 ngày công`

### Tổng phần còn lại

- khoảng `4 - 8.5 ngày công` tùy mức độ polish

## 14. Tiêu chí nghiệm thu tổng thể

Lộ trình này được xem là hoàn tất khi:

1. chatbot hỗ trợ grounded analysis ổn định
2. có mode `research` riêng từ API đến UI
3. người dùng nhìn thấy và dùng được nguồn kiểm chứng
4. hệ thống đánh giá được độ mạnh của nguồn web ở mức hợp lý
5. benchmark và metrics chứng minh được hiệu quả so với mode cũ
6. rollout và rollback đều an toàn

## 15. Khuyến nghị thực thi

Thứ tự nên đi tiếp:

1. chốt thiết kế Phase 2 `research mode`
2. triển khai API/backend cho `research`
3. sau đó mới làm frontend source UX
4. cuối cùng mới đầu tư benchmark và hardening sâu

Lý do:

- grounded engine backend đã có nền tảng
- bước tiếp theo có giá trị nhất là mở thành mode sản phẩm rõ ràng
- UI và benchmark nên làm sau khi shape dữ liệu backend đã ổn định
