# Operation guide: cách hiểu chatbot đang hoạt động

## 1. Mục tiêu tài liệu

Tài liệu này giúp bạn hiểu chatbot **theo cách hệ thống thực sự chạy**, thay vì chỉ nhìn theo kiến trúc tổng quát.

Nó tập trung vào 5 câu hỏi:

1. User gửi gì vào?
2. Backend quyết định chạy mode nào?
3. Hệ thống có retrieval hay grounding không?
4. Kết quả phân tích được tạo ra như thế nào?
5. Muốn debug một câu trả lời thì phải nhìn vào đâu?

---

## 2. Từ input đến response: bản rút gọn nhất

```text
User nhập nội dung
  -> frontend gửi request kèm mode
  -> backend lưu user message
  -> backend load context hội thoại
  -> backend resolve requested mode thành mode thực tế
  -> backend retrieval evidence nếu cần
  -> backend có thể thêm approved-phone evidence
  -> backend gọi analysis service
  -> analysis service có thể dùng Gemini, grounding, fallback
  -> backend lưu assistant message + analysis result
  -> frontend tải lại history và render kết quả
```

Luồng chính nằm ở:

- frontend chat flow: `scam-detection-chat/src/components/ChatBox.tsx:123`
- backend message flow: `backend/src/modules/messages/message.service.ts:348`
- analysis runtime: `backend/src/modules/analysis/analysis.service.ts:147`

---

## 3. Frontend thực sự làm gì

## 3.1 Input và mode selection

Người dùng nhập nội dung ở:

- `scam-detection-chat/src/components/InputBox.tsx:12`

Danh sách mode UI hiện tại nằm tại:

- `scam-detection-chat/src/components/InputBox.tsx:5`

Frontend không tự phân tích nội dung. Nó chỉ:

- nhận text
- nhận mode user chọn
- gửi request tới backend

## 3.2 Guest flow và authenticated flow

Trong `ChatBox`, có hai nhánh:

- guest preview: `scam-detection-chat/src/components/ChatBox.tsx:135`
- authenticated conversation: `scam-detection-chat/src/components/ChatBox.tsx:161`

### Guest preview

- gọi `previewAnalysis(content, mode)`
- không tạo conversation chính thức
- không lưu hội thoại đầy đủ như auth flow

### Authenticated flow

- nếu chưa có conversation thì tạo mới
- gửi message vào conversation
- sau đó gọi lại `getMessages()` để đồng bộ lịch sử

API wrappers ở:

- `scam-detection-chat/src/services/api.ts:154`
- `scam-detection-chat/src/services/api.ts:180`

---

## 4. Backend thực sự làm gì khi nhận 1 message

Luồng quan trọng nhất là `createMessage(...)` trong:

- `backend/src/modules/messages/message.service.ts:348`

Bạn có thể hiểu nó như một orchestrator nhiều bước.

## 4.1 Bước 1: kiểm tra conversation

Backend xác nhận conversation tồn tại và thuộc về user.

Nếu không hợp lệ thì trả lỗi sớm.

## 4.2 Bước 2: lưu user message trước

Hệ thống persist user message trước khi làm retrieval hay gọi AI.

Ý nghĩa:

- luôn có dấu vết request để debug
- nếu AI fail vẫn còn message user trong DB

## 4.3 Bước 3: kiểm tra approved phone shortcut

Nếu nội dung giống kiểu hỏi về số điện thoại, backend sẽ tách phone candidates và kiểm tra registry nội bộ.

Các điểm chính:

- detect phone candidates: `backend/src/modules/messages/message.service.ts:194`
- build approved phone snapshot: `backend/src/modules/messages/message.service.ts:217`
- build approved phone analysis: `backend/src/modules/messages/message.service.ts:248`

Đây là một nhánh rất quan trọng để hiểu behavior của chatbot trong domain anti-scam.

## 4.4 Bước 4: load context

Context được load bởi:

- `backend/src/modules/analysis/context.service.ts:7`

Behavior hiện tại:

- `rag_context` lấy 4 recent messages
- mode khác lấy 2 recent messages
- đồng thời lấy latest analysis summary

Vì vậy chatbot hiện có **short-term memory**, nhưng chưa phải long-term semantic memory.

## 4.5 Bước 5: resolve requested mode

Mode user gửi lên không phải lúc nào cũng là mode hiệu lực cuối cùng.

Logic ở:

- `resolveRequestedMode(...)`: `backend/src/modules/messages/message.service.ts:173`
- `shouldUpgradeToContextMode(...)`: `backend/src/modules/messages/message.service.ts:126`
- `shouldUseLightweightMode(...)`: `backend/src/modules/messages/message.service.ts:86`

Nguyên tắc quan trọng:

- nếu user chọn explicit `research`, `prompt_only`, `rag`, `rag_context` thì backend giữ nguyên
- nếu user chọn `auto`, backend quyết định dùng `rag` hoặc `rag_context`
- small-talk có thể bị ép về `prompt_only` ở analysis layer

Đây là chỗ rất quan trọng nếu bạn muốn hiểu vì sao cùng một input nhưng mode thực tế có thể khác mode hiển thị trên UI.

## 4.6 Bước 6: retrieval

Backend chuẩn bị retrieval thông qua:

- `backend/src/modules/analysis/prompt.service.ts:29`

Strategy retrieval được chọn qua:

- `backend/src/modules/retrieval/retrieval.service.ts:16`

Các strategy hiện có:

- lexical
- semantic
- hybrid

Điều này có nghĩa là retrieval runtime hiện tại **không còn chỉ là lexical-only**.

## 4.7 Bước 7: analysis

Sau khi có context + retrieval snapshot, backend gọi:

- `AnalysisService.analyze(...)`: `backend/src/modules/analysis/analysis.service.ts:147`

Bên trong có các quyết định quan trọng:

1. phát hiện small-talk
2. quyết định effective mode
3. tính trust assessment
4. bật grounding nếu đủ điều kiện
5. dùng Gemini hoặc fallback local
6. chuẩn hóa output analysis

## 4.8 Bước 8: approved phone override nếu cần

Ngay cả sau khi AI đã phân tích, hệ thống vẫn có thể override kết quả nếu approved phone exact match đủ mạnh.

Đây là một quyết định kỹ thuật rất tốt cho domain anti-scam vì nó ưu tiên dữ liệu nội bộ đã duyệt.

## 4.9 Bước 9: persist assistant message + analysis

Cuối cùng backend lưu:

- assistant message
- analysis result
- conversation summary / active topic / risk snapshot mới

Rồi trả response cho frontend.

---

## 5. Khi nào retrieval xảy ra?

Retrieval không xảy ra trong mọi trường hợp.

## Có retrieval khi:

- mode là `rag`
- mode là `rag_context`
- mode là `research` và pipeline cần thêm evidence nội bộ
- `auto` resolve sang mode có retrieval

## Không retrieval hoặc retrieval rất ít khi:

- `prompt_only`
- small-talk
- trường hợp deterministic override mạnh

Muốn hiểu một câu trả lời có retrieval hay không, hãy nhìn:

- `usage.retrievalCount`
- `analysis.evidence`
- logs retrieval nếu có

---

## 6. Khi nào grounding xảy ra?

Grounding chỉ xảy ra khi đủ điều kiện runtime.

Điều kiện chính ở:

- `backend/src/modules/analysis/analysis.service.ts:177`

Cần đồng thời:

- `ENABLE_WEB_GROUNDING=true`
- mode là `rag_context` hoặc `research`
- không phải small-talk

Điều này có nghĩa:

- chọn `research` chưa chắc đã grounding nếu config không bật
- chọn `rag` sẽ không tự nhiên đi ra web grounding trong nhánh này

---

## 7. Khi nào Gemini được dùng và khi nào fallback?

Gemini là provider chính cho structured analysis.

Nhưng hệ thống có fallback khi:

- provider timeout
- provider unavailable
- invalid JSON
- lỗi không xác định

Fallback reason được định nghĩa tại:

- `backend/src/modules/analysis/analysis.types.ts:91`

Nếu muốn hiểu một response có phải do fallback tạo ra không, bạn nên xem:

- `usage.model`
- log analysis/provider
- dấu hiệu output có thiên về deterministic/local hay không

---

## 8. Cách đọc một response để hiểu chatbot đã làm gì

Khi nhận một response, hãy đọc theo thứ tự:

## 8.1 `analysis.summary`

Đây là kết luận dễ đọc cho người dùng.

## 8.2 `analysis.riskLevel` và `analysis.riskScore`

Cho biết mức độ rủi ro.

## 8.3 `analysis.confidenceNote`

Đây là trường quan trọng để hiểu hệ thống tự đánh giá độ chắc chắn như thế nào.

## 8.4 `analysis.suspiciousSigns`

Giúp hiểu hệ thống đang dựa trên pattern gì.

## 8.5 `analysis.evidence`

Cho biết chatbot có dựa vào chunk nội bộ hay nguồn grounding nào hay không.

## 8.6 `usage`

Đây là phần hữu ích nhất để debug pipeline.

Cần chú ý:

- `retrievalCount`
- `model`
- `latencyMs`
- `grounding.used`
- `grounding.provider`
- `grounding.searchQueries`
- `grounding.sources`

---

## 9. Cách debug một câu trả lời “sai” hoặc “lạ”

Nếu chatbot trả lời không như kỳ vọng, nên kiểm tra theo trình tự sau.

## 9.1 Người dùng đang ở mode nào?

- mode chọn trên UI
- mode request gửi lên API
- mode effective thực tế trong backend

## 9.2 Có context đủ không?

- recent messages có đủ không
- conversation summary có đúng không
- active topic có bị trống hoặc lệch không

## 9.3 Retrieval có chạy không?

- `retrievalCount` bằng bao nhiêu
- evidence lấy ra có đúng tài liệu mong muốn không
- strategy hiện tại là lexical / semantic / hybrid

## 9.4 Grounding có bật không?

- config có bật `ENABLE_WEB_GROUNDING` không
- mode có cho phép grounding không
- provider có timeout không

## 9.5 Có bị fallback không?

- provider model có lỗi không
- output có giống local analyzer không

## 9.6 Có nhánh approved phone override không?

- nội dung có chứa đúng 1 số điện thoại không
- người dùng có đang hỏi kiểu “số này có lừa đảo không” không
- exact match registry có xảy ra không

---

## 10. Những hiểu nhầm thường gặp khi đọc hệ thống

## Hiểu nhầm 1: Chọn mode ở UI là đủ để biết backend chạy gì

Không đúng. Backend còn có bước resolve/effective mode.

## Hiểu nhầm 2: Có RAG tức là lúc nào cũng truy vấn vector DB

Không đúng. Strategy retrieval phụ thuộc config và implementation runtime.

## Hiểu nhầm 3: Có `research` thì chắc chắn chatbot ra web

Không đúng. Còn phụ thuộc biến môi trường và nhánh runtime.

## Hiểu nhầm 4: Kết quả HIGH luôn do AI suy ra

Không đúng. Có trường hợp deterministic override từ approved phone.

## Hiểu nhầm 5: Chatbot có memory dài hạn mạnh

Hiện tại chủ yếu là conversation-local short-term memory.

---

## 11. Nếu muốn hiểu hệ thống thật sâu thì cần xem thêm gì

Ngoài code và tài liệu, để hiểu chatbot ở mức vận hành thực tế bạn còn nên xem:

1. file `.env` runtime
2. knowledge base thật đang nạp
3. một số retrieval logs thực tế
4. prompt mẫu thực tế gửi cho model
5. vài conversation mẫu nhiều lượt
6. benchmark dataset
7. test cases quan trọng

---

## 12. Kết luận ngắn

Muốn hiểu chatbot này, đừng chỉ nhìn “model là gì”. Hãy nhìn cả pipeline:

- input
- mode routing
- context
- retrieval
- grounding
- deterministic override
- analysis
- persistence

Chỉ khi nhìn toàn bộ pipeline đó, bạn mới hiểu vì sao chatbot trả lời như hiện tại.
