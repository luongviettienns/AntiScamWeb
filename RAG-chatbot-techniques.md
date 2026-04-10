# Phân tích kỹ thuật chatbot hiện tại của project

## Mục tiêu tài liệu

Tài liệu này **không mô tả RAG nói chung**, mà mô tả **đúng những gì chatbot trong project hiện đang làm theo source code thực tế**.

Phạm vi phân tích gồm:
- kiến trúc runtime của chatbot
- pipeline xử lý một tin nhắn
- các thuật toán / heuristic / kỹ thuật đang dùng
- cơ chế retrieval hiện tại
- cách dùng Gemini, grounding, fallback, memory
- những gì project **đã có** và **chưa có**

---

## 1. Kết luận ngắn gọn

Chatbot hiện tại của project là một hệ thống:
- frontend chat + backend conversation/message API
- LLM chính là **Google Gemini**
- có **rule-based local analyzer** làm fallback
- có **retrieval nội bộ dạng lexical / keyword search** trên `knowledge_chunks`
- có **web grounding** tùy chọn qua Serper hoặc Google grounding
- có **conversation memory mức nhẹ** qua recent messages + summary + active topic
- có **domain shortcut** cho `approved scam phone`

Điểm rất quan trọng:

**Chatbot hiện tại chưa dùng vector database / embedding retrieval / semantic search thật trong runtime.**

Nói cách khác, phần “RAG” hiện tại của project là kiểu:

```text
Keyword retrieval + trust scoring + prompt augmentation + Gemini analysis
```

chứ chưa phải:

```text
Embedding + vector search + reranker + LLM
```

---

## 2. Kiến trúc tổng thể của chatbot

## 2.1 Frontend

Frontend chat nằm ở:
- `scam-detection-chat/src/pages/user/ChatPage.tsx:146`
- `scam-detection-chat/src/components/ChatBox.tsx:107`
- `scam-detection-chat/src/services/api.ts:150`

Vai trò:
- hiển thị giao diện chat
- tạo conversation nếu cần
- gửi message tới backend
- lấy message history
- hỗ trợ cả guest preview và logged-in chat

## 2.2 Backend API

Các route chính được mount ở:
- `backend/src/app.ts:67`

Các nhóm route liên quan chatbot:
- `/api/conversations` → conversation runtime
- `/api/analysis/preview` → preview analysis cho guest hoặc preview mode
- `/api/retrieval/search` → retrieval API riêng

Route nested message thực tế:
- `backend/src/modules/conversations/conversation.routes.ts:27`
- `backend/src/modules/messages/message.routes.ts:16`
- `backend/src/modules/messages/message.routes.ts:17`

Tức là chatbot runtime chính đi qua:

```text
POST /api/conversations/:id/messages
GET  /api/conversations/:id/messages
```

---

## 3. Pipeline xử lý một message của chatbot

Luồng quan trọng nhất nằm ở:
- `backend/src/modules/messages/message.service.ts:345`

Đây là pipeline thật khi user gửi một message vào chatbot.

## 3.1 Các bước chính

Theo `createMessage(...)` tại `backend/src/modules/messages/message.service.ts:345-522`, pipeline gồm:

1. tìm conversation của user
2. persist user message vào DB
3. detect số điện thoại đáng kiểm tra
4. load context hội thoại
5. resolve mode thực tế
6. prepare retrieval
7. merge thêm approved phone evidence nếu có
8. gọi analysis service
9. nếu cần thì fallback sang approved-phone analysis deterministic
10. persist assistant message + analysis bundle
11. trả kết quả về client

## 3.2 Dạng pipeline trực quan

```text
User message
  -> find conversation
  -> save user message
  -> detect approved-phone intent
  -> load context
  -> resolve mode
  -> retrieval
  -> analysis (Gemini hoặc fallback)
  -> approved-phone override nếu cần
  -> save assistant + analysis
  -> return response
```

## 3.3 Những biến quan trọng trong pipeline

Trong file `backend/src/modules/messages/message.service.ts:345-522` có các bước được đặt tên rõ:
- `find_conversation`
- `create_user_message`
- `resolve_approved_phone`
- `load_context`
- `prepare_retrieval`
- `analyze`
- `persist_analysis_bundle`

Điều này cho thấy chatbot đang được thiết kế theo kiểu **multi-step orchestration** khá rõ ràng.

---

## 4. Chatbot đang dùng những mode nào?

Chatbot có nhiều mode request/analysis khác nhau.

Các mode được dùng trong runtime gồm:
- `auto`
- `prompt_only`
- `rag`
- `rag_context`
- `research`

Dấu hiệu thấy trong:
- `backend/src/modules/messages/message.service.ts:385-398`
- `backend/src/modules/analysis/analysis.service.ts:108-113`

## 4.1 Ý nghĩa thực tế của từng mode

### `prompt_only`
- không retrieval
- chỉ dùng prompt + nội dung user
- hợp với small talk hoặc fallback deterministic

Thấy rõ trong:
- `backend/src/modules/retrieval/lexical-retrieval.strategy.ts:55-65`

### `rag`
- có retrieval nội bộ
- nhưng retrieval tương đối gọn
- không kéo nhiều context conversation như `rag_context`

### `rag_context`
- có retrieval
- load nhiều recent messages hơn
- có thể bật web grounding
- dùng khi cần giữ mạch hội thoại và thêm ngữ cảnh

Thấy trong:
- `backend/src/modules/analysis/context.service.ts:7-19`
- `backend/src/modules/retrieval/lexical-retrieval.strategy.ts:84-85`

### `research`
- dùng khi cần web grounding / external sources mạnh hơn
- logic grounding nằm trong analysis layer

---

## 5. Thuật toán chọn mode thực tế

Chatbot không luôn dùng mode người dùng gửi lên một cách cứng nhắc. Nó có bước **resolve mode**.

Phần này nằm ở:
- `backend/src/modules/messages/message.service.ts:388-398`

Ngoài ra còn có heuristic nâng/hạ mode trong:
- `backend/src/modules/messages/message.service.ts:83-121`
- `backend/src/modules/messages/message.service.ts:123-168`
- `backend/src/modules/messages/message.service.ts:170-189`

## 5.1 Bản chất thuật toán

Đây là một **heuristic mode selection algorithm**.

Đầu vào:
- mode user yêu cầu
- nội dung hiện tại
- conversation summary
- active topic
- recent messages

Đầu ra:
- mode thực tế để chạy (`requestedMode` / `effectiveMode`)

## 5.2 Ý tưởng kỹ thuật

Hệ thống sẽ:
- tăng mức ngữ cảnh nếu là follow-up question hoặc cần giữ mạch hội thoại
- giảm xuống lightweight mode nếu input ngắn, đơn giản
- chuyển sang `prompt_only` nếu small talk

Đây không phải thuật toán ML, mà là **rule/heuristic-based routing**.

---

## 6. Memory hiện tại của chatbot

Memory hiện tại nằm ở:
- `backend/src/modules/analysis/context.service.ts:7-19`

## 6.1 Chatbot nhớ những gì?

Khi load context, hệ thống lấy:
- recent messages
- latest analysis summary

Cụ thể:
- `rag_context` lấy nhiều recent messages hơn (`4`)
- mode khác lấy ít hơn (`2`)

Thể hiện tại:
- `backend/src/modules/analysis/context.service.ts:8-10`

Ngoài ra conversation còn có:
- `summary`
- `activeTopic`
- risk snapshot gần nhất

Những dữ liệu này được dùng lại tại:
- `backend/src/modules/messages/message.service.ts:391-408`
- `backend/src/services/gemini.service.ts:155-172`

## 6.2 Đây là loại memory gì?

Đây là **light conversation memory**.

Không phải:
- vector memory
- long-term user memory
- semantic memory store
- summarization memory nhiều tầng

Mà là memory kiểu:
- recent turns
- summary ngắn
- active topic
- latest analysis context

## 6.3 Ưu điểm
- đơn giản
- đủ cho multi-turn chat mức cơ bản
- dễ kiểm soát token

## 6.4 Hạn chế
- không có memory dài hạn thực thụ
- không có semantic retrieval từ lịch sử chat
- không có personalized memory sâu

---

## 7. Retrieval hiện tại của chatbot là gì?

Đây là phần quan trọng nhất để hiểu chatbot của bạn.

## 7.1 Retrieval strategy đang dùng

Retrieval runtime hiện tại dùng:
- `LexicalRetrievalStrategy`

Tại:
- `backend/src/modules/retrieval/lexical-retrieval.strategy.ts:47-149`

Nó được gọi từ:
- `backend/src/modules/analysis/prompt.service.ts:14-54`
- `backend/src/modules/messages/message.service.ts:400-413`

## 7.2 Kết luận kỹ thuật

Retrieval hiện tại là:

**Lexical retrieval / keyword retrieval**

Không phải:
- dense retrieval
- embedding retrieval
- vector search
- hybrid retrieval dense+sparse

## 7.3 Pipeline retrieval

Trong `backend/src/modules/retrieval/lexical-retrieval.strategy.ts:55-147`, pipeline retrieval là:

1. nếu mode là `prompt_only` thì bỏ retrieval
2. build search terms từ content + activeTopic + summary
3. kiểm tra cache
4. query `searchKnowledgeChunks(...)`
5. sort lại chunk theo lexical score
6. tính trust breakdown cho từng chunk
7. tạo `retrievedEvidence`
8. log retrieval nếu có logWriter

---

## 8. Thuật toán build search terms

Thuật toán này nằm ở:
- `backend/src/modules/retrieval/retrieval-strategy.ts:31-50`

## 8.1 Chuẩn hóa text

Hàm `normalizeForSearch` tại `backend/src/modules/retrieval/retrieval-strategy.ts:24-29` làm:
- Unicode normalize NFD
- bỏ dấu tiếng Việt bằng regex `[ - ]`? Không, thực tế là `[00-6f]` theo source hiển thị ký tự unicode range `\u0300-\u036f`
- chuyển về lowercase

Bản chất:
- giúp search không bị lệ thuộc dấu
- ví dụ `lừa đảo` và `lua dao` dễ gần nhau hơn

## 8.2 Tách term

`buildTermsFromText` tại `backend/src/modules/retrieval/retrieval-strategy.ts:31-40`:
- split theo ký tự không phải `[a-z0-9_]`
- trim token
- chỉ giữ token có độ dài `>= 3`
- unique bằng `Set`
- lấy tối đa `10` term

### Đây là thuật toán gì?
Đây là một dạng **token-based lexical query construction**.

Không dùng stemming, lemmatization, BM25 indexing, embedding, mà chỉ dùng token extraction đơn giản.

## 8.3 Ghép thêm context hội thoại

`buildConversationTerms(...)` tại `backend/src/modules/retrieval/retrieval-strategy.ts:42-50` sẽ merge:
- content hiện tại
- activeTopic
- summary

Sau đó thêm một danh sách `priorityTerms`:
- `lua`
- `dao`
- `otp`
- `chuyen`
- `tien`
- `tai`
- `khoan`
- `link`
- `ngan`
- `hang`

### Ý nghĩa
Đây là một **domain heuristic** cho bài toán scam detection.

Nó giúp query giữ lại các token đặc trưng trong miền lừa đảo tài chính.

---

## 9. Thuật toán retrieval scoring

Có hai lớp scoring chính.

## 9.1 Lexical score

`scoreRetrievedChunk(...)` ở:
- `backend/src/modules/retrieval/retrieval-strategy.ts:53-59`

### Công thức
Nó tạo một chuỗi searchable từ:
- chunk content
- document title
- category
- sourceName

Sau đó:
- đếm số search term xuất hiện trong searchable text
- nhân `matchCount * 10`
- cộng thêm `document.trustScore`

Tức là gần đúng:

```text
lexicalScore = matchCount * 10 + documentTrustScore
```

### Bản chất
Đây là một **heuristic lexical relevance score**.

Nó không phải BM25.
Không có TF-IDF đầy đủ.
Không có inverted index ranking phức tạp.

Nó là score thủ công khá đơn giản nhưng dễ kiểm soát.

---

## 9.2 Trust breakdown

Hàm `computeTrustBreakdown(...)` nằm ở:
- `backend/src/modules/retrieval/retrieval-strategy.ts:61-98`

Đây là một trong những phần “thuật toán” rõ nhất trong chatbot hiện tại.

### 4 thành phần điểm
1. `sourceTrustScore`
2. `freshnessScore`
3. `matchScore`
4. `contextFitScore`

### Công thức tổng hợp

Theo `backend/src/modules/retrieval/retrieval-strategy.ts:79-80`:

```text
finalTrustScore = 0.45 * sourceTrustScore
                + 0.15 * freshnessScore
                + 0.25 * matchScore
                + 0.15 * contextFitScore
```

### Giải thích từng thành phần

#### 1. `sourceTrustScore`
Lấy trực tiếp từ `chunk.document.trustScore`.

Ý nghĩa:
- document đến từ nguồn đáng tin thì được ưu tiên

#### 2. `freshnessScore`
Nếu document có `publishedAt`, điểm tươi mới giảm dần theo thời gian.

Trong source:
- tính theo chênh lệch thời gian so với hiện tại
- scale theo khoảng 3 năm
- floor tối thiểu khoảng `0.4`
- nếu không có ngày thì mặc định `0.6`

Ý nghĩa:
- tài liệu mới hơn được tin cậy hơn một chút

#### 3. `matchScore`
Dựa trên mức độ match giữa lexical score và số lượng search terms.

Ý nghĩa:
- chunk match được nhiều term hơn thì liên quan hơn

#### 4. `contextFitScore`
Nếu `activeTopic` khớp với `document.category` thì cho điểm cao (`1`), nếu không thì thấp hơn (`0.65`).

Ý nghĩa:
- retrieval không chỉ match từ khóa mà còn xét độ phù hợp với chủ đề hội thoại hiện tại

### Nhận xét
Đây là **trust-aware ranking heuristic**.

Nó là một kỹ thuật hay trong chatbot domain-specific vì:
- tránh lệ thuộc keyword match đơn thuần
- phản ánh chất lượng nguồn
- phản ánh độ mới
- phản ánh ngữ cảnh chủ đề

---

## 10. Thuật toán final result scoring

Trong `toSearchResultItems(...)` tại:
- `backend/src/modules/retrieval/retrieval-strategy.ts:116-147`

Hệ thống tính:
- `semanticScore`
- `finalScore`

Nhưng cần lưu ý:

**`semanticScore` ở đây không phải semantic embedding score thật.**

Nó được tính từ lexical score đã normalize:
- `backend/src/modules/retrieval/retrieval-strategy.ts:125-127`

### Công thức

```text
semanticScore = lexicalScore / normalized_term_factor
finalScore = 0.55 * semanticScore + 0.45 * finalTrustScore
```

### Ý nghĩa thực tế
Tên biến là `semanticScore`, nhưng về bản chất vẫn là lexical-derived score.

Tức là retrieval hiện tại **không có semantic search thật** dù tên biến dễ gây hiểu nhầm.

---

## 11. Retrieval cache

Retrieval cache nằm ở:
- `backend/src/modules/retrieval/lexical-retrieval.strategy.ts:13-45`

## 11.1 Thuật toán cache

- dùng `Map` in-memory
- key gồm `mode | activeTopic | searchTerms`
- TTL = `60_000 ms`

Theo source:
- `backend/src/modules/retrieval/lexical-retrieval.strategy.ts:20`

### Ý nghĩa
Đây là **short-term retrieval memoization**.

Nó giúp:
- giảm truy vấn lặp lại
- giảm tải DB
- tăng tốc cho câu hỏi giống nhau hoặc follow-up gần nhau

### Hạn chế
- cache in-memory nên mất khi restart server
- không chia sẻ giữa nhiều instance
- chưa phải distributed cache như Redis

---

## 12. Knowledge base và thuật toán chunking

Knowledge ingestion nằm ở:
- `backend/src/modules/knowledge/knowledge.service.ts:4-23`

## 12.1 Chatbot lưu tri thức ở đâu?

Tri thức nội bộ được lưu ở các bảng như:
- `KnowledgeDocument`
- `KnowledgeChunk`

Schema nằm tại:
- `backend/prisma/schema.prisma:176-213`

## 12.2 Thuật toán chunking hiện tại

Hàm `chunkContent(content)` làm:
1. bỏ `\r`
2. trim nội dung
3. split theo paragraph rỗng `\n\s*\n`
4. nếu không có paragraph thì dùng cả document làm 1 chunk
5. mỗi chunk cắt tối đa `4000` ký tự
6. lưu metadata gồm `length`

Thể hiện tại:
- `backend/src/modules/knowledge/knowledge.service.ts:4-23`

### Bản chất kỹ thuật
Đây là **paragraph-based chunking with hard truncation**.

Không phải:
- semantic chunking
- structure-aware chunking nâng cao
- parent-child chunking
- token-aware chunking

### Ưu điểm
- đơn giản
- dễ triển khai
- hợp với tài liệu text thường

### Nhược điểm
- nếu paragraph quá dài có thể mất ngữ cảnh khi cắt ở 4000 ký tự
- chưa tối ưu cho PDF, bảng, code block, heading hierarchy

---

## 13. Database retrieval thực tế đang chạy như thế nào?

Subagent xác nhận và codebase cho thấy runtime dùng query kiểu `contains` trên MySQL/Prisma, không phải vector DB.

Các vị trí quan trọng:
- `backend/src/modules/messages/message.repository.ts:276-321`
- `backend/src/modules/retrieval/retrieval.repository.ts:10-27`

### Ý nghĩa
Project hiện đang làm retrieval bằng:
- database query text search thủ công
- lexical term matching
- trust-based sorting

Chưa có:
- Pinecone
- Qdrant
- FAISS
- Chroma
- Milvus
- Elasticsearch BM25 đầy đủ

---

## 14. Prompting strategy của chatbot

Phần prompt quan trọng nằm ở:
- `backend/src/services/gemini.service.ts:154-249`

## 14.1 Prompt context builder

`buildPromptContext(...)` tại `backend/src/services/gemini.service.ts:154-174` ghép vào prompt:
- mode phân tích
- prompt profile
- conversation summary
- active topic
- adaptation reasons
- recent messages
- retrieved evidence
- external grounding sources
- nội dung user vừa gửi

### Ý nghĩa
Prompt của chatbot không chỉ có query hiện tại, mà là **augmented prompt** gồm:
- history ngắn
- retrieved evidence
- web grounding
- state của conversation

---

## 14.2 Chat mode prompt

`buildChatPrompt(...)` tại `backend/src/services/gemini.service.ts:176-195`

### Kỹ thuật đang dùng
Prompt quy định rõ:
- trả lời như chatbot bình thường
- không dùng JSON
- không biến mọi câu trả lời thành cảnh báo lừa đảo
- không suy diễn rủi ro nếu chưa có dấu hiệu
- thêm nhãn nội bộ `ACTIVE_TOPIC: ...`

### Đây là kỹ thuật gì?
Đây là **instruction-based response shaping**.

Mục tiêu:
- tách hành vi chat thông thường khỏi hành vi risk analysis
- tránh bot quá “ám ảnh scam” trong mọi câu trả lời

---

## 14.3 Analysis mode prompt

`buildAnalysisPrompt(...)` tại `backend/src/services/gemini.service.ts:197-249`

Prompt bắt buộc model:
- trả về đúng một JSON hợp lệ
- không markdown
- không bịa nguồn
- chỉ đưa evidence thật sự đã cung cấp
- nếu là hội thoại bình thường thì riskLevel = LOW
- riskScore LOW nằm khoảng thấp
- suspiciousSigns và evidence phải rỗng nếu chỉ là small talk

Schema đầu ra gồm:
- `summary`
- `riskLevel`
- `riskScore`
- `confidenceNote`
- `suspiciousSigns`
- `evidence`
- `recommendations`
- `followUpQuestions`
- `activeTopic`

### Đây là kỹ thuật gì?
Đây là **structured generation with schema-constrained prompting**.

Mục tiêu:
- dễ parse
- dễ persist vào DB
- dễ audit
- giảm tự do phát sinh output sai format

---

## 15. Adaptive prompting

Adaptive prompting nằm ở:
- `backend/src/modules/analysis/adaptive-prompt.service.ts:84-169`

Subagent xác nhận service này điều chỉnh prompt theo:
- small talk
- follow-up
- evidence count
- average trust
- approved registry evidence
- research mode
- direct intent
- active topic

## 15.1 Ý nghĩa kỹ thuật

Đây là **rule-based prompt adaptation**.

Thay vì một prompt cố định, chatbot chọn prompt profile theo tình huống.

Ví dụ về các chiều điều chỉnh:
- `evidencePolicy`: strict / fallback / balanced
- `riskPosture`: urgent / conservative / balanced
- `responseDepth`: brief / detailed

### Tại sao quan trọng?
Vì chatbot chống lừa đảo cần:
- mạnh tay khi dấu hiệu rõ
- thận trọng khi bằng chứng yếu
- không overclaim

---

## 16. Thuật toán đánh giá trust của evidence

Trong `backend/src/modules/analysis/analysis.service.ts:56-84`, có hàm `assessTrust(...)`.

## 16.1 Cách tính
Nó lấy `finalTrustScore` hoặc `trustScore` của từng evidence, sau đó tính trung bình.

### Ngưỡng phân loại
- `>= 0.85` → `strong`
- `>= 0.60` → `moderate`
- còn lại → `weak`

Theo source:
- `backend/src/modules/analysis/analysis.service.ts:63-83`

## 16.2 Ý nghĩa
Đây là **evidence strength classification**.

Nó được dùng để điều chỉnh cách bot trả lời:
- trust mạnh → có thể khuyến nghị rõ hơn
- trust yếu → phải thận trọng, thêm câu hỏi làm rõ

---

## 17. Analysis engine: Gemini + fallback local rule engine

Analysis chính nằm ở:
- `backend/src/modules/analysis/analysis.service.ts:99-296`

## 17.1 Luồng phân tích

Service bắt đầu bằng local analysis:
- `analyzeMessageContent(...)`
- model mặc định ban đầu là `local-rule-engine-v1`
- provider mặc định là `internal`

Sau đó nếu Gemini được cấu hình, nó sẽ cố chuyển qua Gemini.

## 17.2 Small talk path

Nếu là small talk và Gemini khả dụng:
- gọi `generateChatReply(...)`
- trả về low-risk chat analysis

Thấy ở:
- `backend/src/modules/analysis/analysis.service.ts:134-148`

Nếu lỗi:
- fallback sang local chat fallback

### Kỹ thuật
Đây là **intent-sensitive model routing**.

Chat thường không đi qua analysis prompt nặng như suspicious content.

---

## 17.3 Normal analysis path

Nếu không phải small talk và Gemini khả dụng:
- build provider input
- có thể gọi grounding trước
- gọi Gemini standard analysis hoặc grounded analysis
- parse và nhận structured output

Thấy ở:
- `backend/src/modules/analysis/analysis.service.ts:164-225`

### Đây là kỹ thuật gì?
Đây là **LLM-centered risk analysis with optional retrieval augmentation**.

---

## 18. Rule-based local analyzer

File quan trọng:
- `backend/src/modules/messages/message.analysis.ts:102-185`

Ngoài ra small-talk detection tại:
- `backend/src/modules/messages/message.analysis.ts:86-100`

## 18.1 Rule-based analyzer làm gì?

Nó dùng các pattern/heuristic để:
- phát hiện dấu hiệu high risk / medium risk
- phát hiện intent liên quan scam
- gán active topic
- sinh recommendations cơ bản
- sinh follow-up questions

## 18.2 Đây là thuật toán gì?

Đây là **rule-based classification engine**.

Không phải ML classifier, mà là:
- regex / keyword patterns
- heuristic scoring
- domain rules

## 18.3 Vai trò cực kỳ quan trọng

Nó là fallback khi:
- Gemini timeout
- Gemini invalid JSON
- Gemini 503
- provider error khác

Thấy trong:
- `backend/src/modules/analysis/analysis.service.ts:225-249`

### Ý nghĩa
Chatbot không chết hoàn toàn nếu LLM lỗi.

Đây là một quyết định kiến trúc tốt cho hệ anti-scam.

---

## 19. Structured JSON generation với Gemini

Trong `gemini.service.ts`, chatbot ép model trả về JSON.

Các vị trí quan trọng:
- `backend/src/services/gemini.service.ts:448-513`
- `backend/src/services/gemini.service.ts:515-599`

Subagent xác nhận thêm:
- có `responseMimeType = "application/json"`
- có parse JSON thủ công
- có retry logic
- invalid JSON sẽ bị xem là lỗi provider path

## 19.1 Đây là kỹ thuật gì?

Đây là **schema-oriented LLM integration**.

Lợi ích:
- output ổn định
- dễ ghi DB
- dễ audit analysis
- dễ hiển thị frontend

---

## 20. Retry và timeout strategy của Gemini

Theo subagent và source:
- timeout theo config
- retry count theo env
- retry khi timeout hoặc provider unavailable
- sleep tăng theo số attempt

Vị trí quan trọng:
- `backend/src/services/gemini.service.ts:298-321`
- `backend/src/services/gemini.service.ts:361-415`

## 20.1 Đây là thuật toán gì?

Đây là **bounded retry with backoff-like delay**.

Không phải exponential backoff phức tạp hoàn chỉnh, nhưng là một dạng retry tăng dần thời gian chờ.

### Mục tiêu
- tăng ổn định khi provider tạm lỗi
- tránh fail ngay ở lỗi nhất thời

---

## 21. Grounding / web research

Grounding là một nhánh rất quan trọng của chatbot hiện tại.

Các file liên quan:
- `backend/src/services/grounding/serper-grounding.provider.ts:39-207`
- `backend/src/services/grounding/grounding-utils.ts:69-164`
- `backend/src/modules/analysis/analysis.service.ts:129-132`
- `backend/src/modules/analysis/analysis.service.ts:181-223`

## 21.1 Khi nào grounding được bật?

Điều kiện trong `analysis.service.ts:129-132`:
- `ENABLE_WEB_GROUNDING = true`
- mode là `rag_context` hoặc `research`
- không phải small talk

## 21.2 Serper grounding làm gì?

Theo subagent, provider này:
- derive intent-based search queries
- dùng retrieval titles như query seeds
- fallback generic query từ normalized content
- gọi Serper.dev
- normalize source
- loại domain low-quality
- rank source theo trust

## 21.3 Thuật toán query derivation

Trong `serper-grounding.provider.ts:39-98`, chatbot sinh search queries dựa trên:
- intent của nội dung user
- retrieval titles đã có
- content hiện tại

Đây là một dạng **query expansion / search query derivation heuristic**.

## 21.4 Thuật toán source filtering

`grounding-utils.ts:131-142` loại các nguồn chất lượng thấp như:
- studocu
- researchgate
- academia
- pdfcoffee
- scribd
- coursehero

Đây là **domain-based source filtering**.

## 21.5 Thuật toán source trust inference

Theo subagent, `grounding-utils.ts:69-164` suy ra:
- source type
- trust score
- preferred ranking bonus

Đây là **heuristic source quality ranking**.

### Ý nghĩa
Grounding của chatbot không chỉ web search thuần, mà có thêm lớp lọc chất lượng nguồn.

---

## 22. Kỹ thuật backfill evidence

Trong `analysis.service.ts:253-260`, nếu:
- analysis có `riskLevel != LOW`
- nhưng model không trả evidence
- và retrieval có evidence

thì hệ thống sẽ **backfill evidence từ retrieval** vào output cuối.

### Đây là kỹ thuật gì?
Đây là **post-generation evidence recovery**.

Mục tiêu:
- tránh output rủi ro cao nhưng không có bằng chứng
- tăng grounding tối thiểu cho response

---

## 23. Kỹ thuật confidence adjustment theo trust

Ở `backend/src/modules/analysis/analysis.service.ts:262-284`, chatbot điều chỉnh `confidenceNote`, `recommendations`, `followUpQuestions` dựa vào strength của evidence.

## 23.1 Nếu trust yếu
Nó sẽ:
- thêm giải thích là evidence còn hạn chế
- thêm khuyến nghị xác minh thêm nguồn
- thêm follow-up question xin link/số điện thoại/screenshot

## 23.2 Nếu trust mạnh
- tăng confidenceNote theo hướng rõ ràng hơn

### Đây là kỹ thuật gì?
Đây là **confidence-aware response calibration**.

Rất phù hợp với chatbot anti-scam vì cần tránh overclaim khi bằng chứng yếu.

---

## 24. Approved scam phone shortcut

Đây là một kỹ thuật đặc thù rất quan trọng của chatbot.

Các vị trí chính:
- `backend/src/modules/messages/message.service.ts:378-382`
- `backend/src/modules/messages/message.service.ts:410-412`
- `backend/src/modules/messages/message.service.ts:426-442`

Subagent còn xác nhận logic chi tiết ở các đoạn:
- `backend/src/modules/messages/message.service.ts:191-212`
- `backend/src/modules/messages/message.service.ts:214-285`
- `backend/src/modules/messages/message.service.ts:307-328`

## 24.1 Nó hoạt động như thế nào?

1. extract số điện thoại từ nội dung user
2. kiểm tra user có đang hỏi theo intent phù hợp không
3. tìm exact/normalized match trong `approved_scam_phones`
4. nếu match thì merge internal evidence vào retrieval
5. nếu kết quả AI không đủ tốt thì override bằng deterministic approved-phone analysis

## 24.2 Đây là thuật toán gì?

Đây là **rule-based high-confidence domain override**.

Về bản chất:
- nếu có một nguồn nội bộ cực mạnh, hệ thống ưu tiên nguồn đó hơn LLM
- LLM không được phép làm yếu đi một kết luận nội bộ chắc chắn

## 24.3 Tại sao rất quan trọng?

Đây là cơ chế giúp chatbot:
- ổn định hơn
- ít hallucination hơn
- đặc biệt mạnh với case kiểm tra số điện thoại lừa đảo đã duyệt

---

## 25. Retrieval logging và observability

Retrieval có log vào DB.

Dấu hiệu tại:
- `backend/src/modules/retrieval/lexical-retrieval.strategy.ts:124-145`
- `backend/src/modules/messages/message.repository.ts:323-341`
- `backend/prisma/schema.prisma:264-279`

## 25.1 Ý nghĩa
Đây là **retrieval observability**.

Có thể dùng cho:
- debug chatbot trả lời sai
- kiểm tra query nào lấy nguồn nào
- đánh giá hiệu quả retrieval

Ngoài ra còn có logging step-based ở:
- `backend/src/modules/messages/message.service.ts:503-519`

---

## 26. Các thuật toán và kỹ thuật đang có thật trong chatbot

Đây là danh sách tổng hợp ngắn gọn.

## 26.1 Nhóm orchestration
- multi-step message pipeline
- heuristic mode routing
- context loading theo mode
- persistence của analysis bundle

## 26.2 Nhóm retrieval
- lexical keyword retrieval
- token extraction
- Vietnamese accent-insensitive normalization
- domain priority terms
- top-k retrieval
- in-memory cache TTL 60s
- trust-aware ranking
- context-fit scoring

## 26.3 Nhóm generation
- Gemini chat mode
- Gemini structured analysis mode
- prompt augmentation bằng context + evidence + grounding
- adaptive prompting
- JSON-structured output

## 26.4 Nhóm safety / reliability
- small-talk detection
- rule-based local fallback engine
- retry/timeout strategy
- evidence backfill
- confidence calibration theo trust
- approved-phone deterministic override
- low-quality source filtering

## 26.5 Nhóm memory
- recent message memory
- latest analysis summary memory
- conversation summary + active topic

## 26.6 Nhóm grounding
- query derivation cho web search
- source normalization
- source-type inference
- trust-based source ranking
- low-quality domain filtering

---

## 27. Những gì chatbot hiện tại chưa có

Phần này rất quan trọng để hiểu đúng mức độ kỹ thuật hiện tại.

## 27.1 Chưa có embedding runtime thật

Dù schema có dấu hiệu để dành như `vectorRef`, runtime hiện tại chưa cho thấy embedding pipeline đang chạy thật.

Theo subagent:
- `backend/prisma/schema.prisma:203-205`

## 27.2 Chưa có vector DB runtime

Không thấy code runtime cho:
- Pinecone
- Qdrant
- FAISS
- Chroma
- Milvus

Retrieval hiện tại vẫn là text contains + heuristic ranking.

## 27.3 Chưa có semantic retrieval thật

Dù có biến tên `semanticScore`, thực chất score này được suy ra từ lexical score.

## 27.4 Chưa có reranker model riêng

Không có:
- cross-encoder reranker
- BGE reranker
- Cohere reranker
- LLM reranker riêng

## 27.5 Chưa có hybrid retrieval thật

Không có dense + sparse fusion.
Hiện tại chỉ có lexical retrieval + trust scoring.

## 27.6 Chưa có query rewriting bằng LLM

Không thấy query rewrite stage độc lập trước retrieval.

## 27.7 Chưa có decomposition / agentic retrieval

Không thấy:
- multi-query retrieval
- sub-question decomposition
- planner-executor retrieval loop

## 27.8 Chưa có long-term memory engine

Không có memory store nâng cao ngoài recent context + summary.

---

## 28. Đánh giá kiến trúc hiện tại

## 28.1 Điểm mạnh

### 1. Pipeline rõ ràng
`MessageService` orchestration khá sạch, dễ debug, dễ mở rộng.

### 2. Có fallback nhiều lớp
Nếu Gemini lỗi, bot vẫn hoạt động nhờ local rule engine.

### 3. Có trust-aware reasoning
Retrieval không chỉ match keyword mà còn xét trust, freshness, context fit.

### 4. Có prompt adaptation
Bot không dùng một prompt duy nhất cho mọi trường hợp.

### 5. Có approved-phone deterministic path
Đây là điểm rất thực dụng và giá trị cho domain anti-scam.

### 6. Có grounding web
Cho phép mở rộng ngoài tri thức nội bộ khi cần.

## 28.2 Điểm yếu / giới hạn

### 1. Retrieval còn khá cơ bản
Keyword retrieval dễ miss nếu user paraphrase nhiều.

### 2. Chunking còn đơn giản
Paragraph split + hard truncation chưa tối ưu.

### 3. Không có semantic search thật
Nên độ phủ tri thức có thể chưa tốt với câu hỏi diễn đạt đa dạng.

### 4. Memory còn mỏng
Chỉ đủ multi-turn cơ bản.

### 5. Chưa có reranking model
Ranking hiện tại là heuristic, chưa có ML reranker để tăng precision.

---

## 29. Nếu mô tả chatbot này bằng một câu kỹ thuật

Có thể mô tả chatbot hiện tại như sau:

**Đây là một chatbot anti-scam dùng Gemini làm LLM chính, được tăng cường bằng lexical retrieval trên knowledge base nội bộ, trust-aware heuristic ranking, web grounding tùy chọn, local rule-engine fallback và conversation memory mức nhẹ.**

---

## 30. Tóm tắt thuật toán theo từng lớp

## 30.1 Lớp query understanding
- small-talk detection heuristic
- mode routing heuristic
- phone intent detection
- token extraction từ content + summary + topic

## 30.2 Lớp retrieval
- accent-insensitive normalization
- lexical search terms extraction
- text `contains` retrieval trên knowledge chunks
- top-k selection
- scoreRetrievedChunk heuristic
- trust breakdown weighted scoring
- cache TTL 60s

## 30.3 Lớp grounding
- derive search queries
- search Serper
- source filtering
- source trust inference
- ranking external sources

## 30.4 Lớp generation
- prompt context building
- adaptive prompt profile
- Gemini chat or analysis path
- JSON schema-constrained output

## 30.5 Lớp reliability
- retry / timeout
- local rule-engine fallback
- evidence backfill
- confidence calibration
- approved-phone deterministic override

---

## 31. Các file quan trọng nhất cần đọc nếu muốn hiểu chatbot

Nếu cần hiểu nhanh toàn bộ chatbot của project, nên đọc theo thứ tự này:

1. `backend/src/modules/messages/message.service.ts:345-522`
   - pipeline chính

2. `backend/src/modules/analysis/analysis.service.ts:99-296`
   - logic phân tích, Gemini, fallback, grounding

3. `backend/src/modules/retrieval/lexical-retrieval.strategy.ts:55-147`
   - retrieval runtime

4. `backend/src/modules/retrieval/retrieval-strategy.ts:24-148`
   - normalize, term building, scoring, trust formula

5. `backend/src/services/gemini.service.ts:154-249`
   - prompt templates

6. `backend/src/modules/messages/message.analysis.ts:86-185`
   - small talk + rule engine fallback

7. `backend/src/modules/knowledge/knowledge.service.ts:4-23`
   - chunking hiện tại

8. `backend/src/modules/analysis/context.service.ts:7-19`
   - memory hiện tại

---

## 32. Kết luận cuối cùng

Nếu câu hỏi là:

**"Chatbot của tôi hiện đang dùng những thuật toán và kỹ thuật gì?"**

thì câu trả lời chính xác là:

### Chatbot hiện đang dùng
- heuristic mode routing
- small-talk detection
- rule-based local risk analysis
- lexical retrieval trên knowledge chunks
- text normalization bỏ dấu tiếng Việt
- token extraction từ content + summary + activeTopic
- trust-aware ranking với công thức weighted score
- retrieval cache in-memory TTL 60 giây
- paragraph-based chunking
- prompt augmentation với history + evidence + grounding
- adaptive prompting
- Gemini structured JSON analysis
- retry / timeout / fallback
- web grounding qua Serper hoặc Google grounding
- confidence calibration theo trust strength
- deterministic override cho approved scam phone

### Chatbot hiện chưa dùng
- embedding retrieval runtime thật
- vector database runtime thật
- dense retrieval
- semantic search thật
- reranker model riêng
- hybrid retrieval dense+sparse
- decomposition / multi-query / agentic RAG
- long-term memory nâng cao

---

## 33. Nhận định thực dụng cho project

Project hiện tại đã có một kiến trúc chatbot khá ổn để demo và phát triển tiếp, nhưng nếu muốn nâng cấp theo hướng học thuật hoặc production mạnh hơn, các bước hợp lý nhất sẽ là:

1. thêm embedding + vector retrieval thật
2. nâng lexical retrieval thành hybrid retrieval
3. thêm reranker model
4. cải thiện chunking theo heading/semantic boundaries
5. thêm query rewrite cho multi-turn chat
6. mở rộng conversation memory

Nhưng ở **trạng thái hiện tại**, chatbot của bạn nên được mô tả là:

**LLM + lexical RAG + grounding + heuristic trust scoring + fallback engine**, chứ không phải full semantic RAG.
