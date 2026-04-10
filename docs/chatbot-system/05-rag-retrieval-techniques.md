# Kỹ thuật RAG, retrieval và evidence trong chatbot

## 1. Mục tiêu tài liệu

Tài liệu này mô tả **đúng các kỹ thuật retrieval và evidence hiện có trong code runtime hiện tại**.

Nó trả lời các câu hỏi:

- chatbot đang dùng lexical, semantic hay hybrid?
- embedding dùng kiểu gì?
- vector store đang dùng thế nào?
- evidence được chấm điểm ra sao?
- web grounding nằm ở đâu?

---

## 2. Kết luận ngắn gọn

Chatbot hiện tại đã có retrieval runtime theo ba hướng:

- lexical retrieval
- semantic retrieval
- hybrid retrieval

Điểm chọn strategy nằm ở:

- `backend/src/modules/retrieval/retrieval.service.ts:16`

Vì vậy, mô tả “chatbot hiện chỉ có keyword retrieval” không còn đúng hoàn toàn với code hiện tại.

Mô tả đúng hơn là:

```text
Chatbot có lớp retrieval đa chiến lược, trong đó strategy runtime phụ thuộc config và từng nhánh gọi.
```

---

## 3. Lexical retrieval

## 3.1 File chính

- `backend/src/modules/retrieval/lexical-retrieval.strategy.ts:47`

## 3.2 Cách hoạt động

Lexical retrieval:

- build search terms từ nội dung user + activeTopic + summary
- query knowledge chunks từ DB
- score theo keyword relevance
- tính trust breakdown
- tạo retrieved evidence

Knowledge search từ repository:

- `backend/src/modules/messages/message.repository.ts:282`

## 3.3 Cache

Lexical retrieval hiện có cache in-memory TTL ngắn.

Điều này giúp giảm chi phí query lặp lại trong phạm vi một process.

Hạn chế:

- không phải distributed cache
- không tối ưu cho multi-instance

## 3.4 Ưu và nhược điểm

### Ưu điểm

- đơn giản
- nhanh
- tốt cho exact phrase hoặc keyword match

### Nhược điểm

- yếu với paraphrase
- yếu với diễn đạt mềm, biến thể ngôn ngữ
- không thực sự “semantic”

---

## 4. Semantic retrieval

## 4.1 File chính

- `backend/src/modules/retrieval/semantic-retrieval.strategy.ts:13`

## 4.2 Cách hoạt động

Semantic retrieval:

- lấy candidate chunks
- embed query
- embed chunk/candidate hoặc dùng vector đã có
- search theo vector similarity

Embedding service:

- `backend/src/services/embedding.service.ts:75`

Vector store service:

- `backend/src/services/vector-store.service.ts:31`

## 4.3 Embedding provider

Hệ thống hỗ trợ ít nhất hai hướng embedding:

### Internal embedding

- tokenize và term frequency logic nằm ở `backend/src/services/embedding.service.ts:9`
- phù hợp làm fallback hoặc prototype

### Gemini embedding

- dùng external provider nếu có config phù hợp
- chất lượng semantic tốt hơn internal embedding

## 4.4 Nhận xét thực tế

Semantic retrieval đã có trong code runtime, nhưng chất lượng thực tế còn phụ thuộc mạnh vào:

- provider embedding đang dùng
- dữ liệu chunk
- vector store provider
- config runtime

---

## 5. Hybrid retrieval

## 5.1 File chính

- `backend/src/modules/retrieval/hybrid-retrieval.strategy.ts:25`

## 5.2 Cách hoạt động

Hybrid retrieval chạy lexical và semantic song song:

- lexical snapshot
- semantic snapshot
- merge evidence
- dedupe
- rerank

Điểm quan trọng ở:

- chạy song song: `backend/src/modules/retrieval/hybrid-retrieval.strategy.ts:48`
- rerank formula: `backend/src/modules/retrieval/hybrid-retrieval.strategy.ts:82`

## 5.3 Trọng số rerank hiện tại

Công thức hiện tại:

- lexical score: `0.25`
- semantic score: `0.45`
- final trust score: `0.30`

Đây là một thiết kế cân bằng giữa:

- exact keyword relevance
- semantic similarity
- độ tin cậy nguồn

## 5.4 Ý nghĩa

Nếu semantic khớp tốt nhưng nguồn yếu, trust sẽ kéo xuống.
Nếu lexical tốt nhưng semantic rất kém, hybrid có thể không xếp top quá cao.

Đây là hướng hợp lý cho bài toán anti-scam vì không nên chỉ tối ưu “match câu chữ”.

---

## 6. Retrieval strategy được chọn như thế nào

Strategy được chọn trong:

- `backend/src/modules/retrieval/retrieval.service.ts:16`

Quy tắc:

- nếu config là `semantic` -> dùng semantic strategy
- nếu config là `hybrid` -> dùng hybrid strategy
- còn lại -> lexical strategy

Điều này có nghĩa cùng một codebase nhưng behavior retrieval thực tế sẽ phụ thuộc config runtime.

---

## 7. Retrieval snapshot là gì

Type `RetrievalSnapshot` được khai báo tại:

- `backend/src/modules/analysis/analysis.types.ts:58`

Nó chứa:

- `searchTerms`
- `retrievedChunks`
- `retrievedEvidence`
- `queryText`
- `topK`
- `cacheHit`
- `strategy`

Đây là cấu trúc trung gian rất quan trọng giữa retrieval layer và analysis layer.

Nói cách khác, analysis không truy vấn knowledge trực tiếp. Nó nhận một snapshot đã được retrieval chuẩn bị sẵn.

---

## 8. Trust scoring và evidence quality

Hệ thống không chỉ quan tâm “có tìm thấy chunk hay không”, mà còn quan tâm chunk đó đáng tin cậy tới đâu.

Các điểm liên quan:

- trust assessment trong analysis: `backend/src/modules/analysis/analysis.service.ts:58`
- trust breakdown/retrieval scoring ở các strategy retrieval

Evidence có thể chứa các trường như:

- `trustScore`
- `finalTrustScore`
- `trustReasons`
- `lexicalScore`
- `semanticScore`
- `rerankScore`
- `matchedTerms`

Điều này rất quan trọng cho anti-scam vì:

- không phải nguồn nào cũng đáng tin như nhau
- kết luận rủi ro cần phụ thuộc cả vào chất lượng nguồn

---

## 9. Grounding từ web

Grounding khác với retrieval nội bộ.

## 9.1 Retrieval nội bộ

- lấy từ knowledge base trong hệ thống

## 9.2 Grounding

- lấy nguồn bên ngoài từ web
- hiện có provider Serper

Provider chính:

- `backend/src/services/grounding/serper-grounding.provider.ts:100`

Điều kiện bật grounding nằm tại:

- `backend/src/modules/analysis/analysis.service.ts:177`

Grounding thường được dùng khi:

- mode là `research`
- hoặc `rag_context` cần thêm evidence ngoài
- hệ thống không phải small-talk
- runtime config cho phép

---

## 10. Approved phone evidence không phải retrieval thường

Một điểm kỹ thuật quan trọng là approved phone evidence.

Nó không phải retrieval từ knowledge chunks thông thường, mà là evidence deterministic từ business registry.

Các điểm chính:

- snapshot: `backend/src/modules/messages/message.service.ts:217`
- override analysis: `backend/src/modules/messages/message.service.ts:248`

Đây là một “evidence channel” riêng, có trust cực cao nếu exact match.

---

## 11. Những gì hệ thống đã có và chưa có

## 11.1 Đã có

- lexical retrieval
- semantic retrieval
- hybrid retrieval
- embedding service
- vector store abstraction
- grounding provider
- trust-aware evidence
- approved phone deterministic evidence

## 11.2 Chưa chắc đã luôn hoạt động ở mọi môi trường

- grounding thật sự còn phụ thuộc API keys/config
- semantic/hybrid hiệu quả còn phụ thuộc runtime config
- quality vector search còn phụ thuộc provider và dữ liệu đã index

## 11.3 Chưa phải production retrieval stack hoàn chỉnh ở mọi mặt

Dù code đã có semantic/hybrid, hệ thống vẫn có thể cần cải thiện thêm ở:

- calibration retrieval quality
- search engine chuyên dụng cho sparse retrieval lớn
- distributed caching
- observability sâu hơn cho retrieval quality
- evaluation dataset tốt hơn

---

## 12. Cách tự kiểm tra retrieval đang chạy kiểu gì

Bạn có thể kiểm tra theo các cách sau:

1. xem config `RETRIEVAL_STRATEGY`
2. xem logs retrieval API/search logs
3. gọi retrieval API và xem `effectiveStrategy`
4. xem `snapshot.strategy` hoặc metadata trong log
5. so sánh behavior giữa lexical/semantic/hybrid trên cùng query

Điểm code quan trọng:

- `backend/src/modules/retrieval/retrieval.service.ts:39`
- `backend/src/modules/retrieval/retrieval.service.ts:68`

---

## 13. Kết luận ngắn

Hệ thống retrieval hiện tại đã vượt qua mức “keyword search gắn vào prompt” đơn giản. Nó đã có kiến trúc retrieval nhiều chiến lược và có nền móng để phát triển tiếp theo hướng production-grade RAG.

Tuy nhiên, hiệu quả thực tế vẫn phụ thuộc vào:

- config runtime
- dữ liệu knowledge base
- provider embedding/vector store
- cách đánh giá benchmark

Nếu muốn hiểu vì sao chatbot trả lời tốt hay kém ở một case cụ thể, retrieval layer là một trong những nơi phải kiểm tra đầu tiên.
