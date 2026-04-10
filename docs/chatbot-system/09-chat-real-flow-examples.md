# Luồng thực tế: từ lúc người dùng chat đến lúc nhận câu trả lời

## 1. Mục tiêu tài liệu

Tài liệu này giải thích chatbot theo cách **dễ hình dung nhất**:

- người dùng làm gì trên giao diện
- frontend gửi gì đi
- backend xử lý gì ở từng bước
- database lưu gì
- khi nào retrieval xảy ra
- khi nào grounding xảy ra
- khi nào deterministic override xảy ra
- frontend cuối cùng hiển thị gì

Khác với các tài liệu kỹ thuật khác trong thư mục này, file này đi theo kiểu **story flow thực tế**, có ví dụ gần với trải nghiệm dùng thật.

---

## 2. Bức tranh tổng quát trong 1 đoạn

Khi người dùng nhập một nội dung vào ô chat và bấm gửi, frontend sẽ gửi request tới backend. Backend lưu message người dùng, lấy context hội thoại, chọn mode thực tế để xử lý, truy hồi tri thức nếu cần, có thể tra cứu web nếu ở mode phù hợp, rồi gọi AI service để sinh kết quả phân tích. Sau đó backend lưu assistant message và analysis result vào database, trả response về frontend, và frontend hiển thị bong bóng trả lời cùng các thông tin phân tích như risk level, risk score, suspicious signs, recommendations và nguồn grounding nếu có.

---

## 3. Các thành phần chính tham gia trong một lượt chat

## 3.1 Frontend

- trang chat: `scam-detection-chat/src/pages/user/ChatPage.tsx:13`
- chat box: `scam-detection-chat/src/components/ChatBox.tsx:29`
- ô input + mode selector: `scam-detection-chat/src/components/InputBox.tsx:5`
- render bong bóng tin nhắn: `scam-detection-chat/src/components/MessageBubble.tsx:46`
- API client: `scam-detection-chat/src/services/api.ts:154`

## 3.2 Backend

- app routes: `backend/src/app.ts:67`
- message controller: `backend/src/modules/messages/message.controller.ts:33`
- message service: `backend/src/modules/messages/message.service.ts:348`
- analysis service: `backend/src/modules/analysis/analysis.service.ts:147`
- context service: `backend/src/modules/analysis/context.service.ts:7`
- prompt/retrieval preparation: `backend/src/modules/analysis/prompt.service.ts:29`

## 3.3 Database

- conversation/message/analysis: `backend/prisma/schema.prisma:105`
- knowledge base: `backend/prisma/schema.prisma:179`
- approved scam phone: `backend/prisma/schema.prisma:218`
- retrieval logs: `backend/prisma/schema.prisma:267`

---

## 4. Luồng số 1: người dùng ở chế độ khách (guest preview)

Đây là luồng đơn giản nhất.

## 4.1 Điều gì xảy ra trên giao diện?

Người dùng truy cập `/chat` mà chưa đăng nhập.

Frontend xác định:
- không có token
- đây là guest mode

Tại `ChatPage`:
- `scam-detection-chat/src/pages/user/ChatPage.tsx:18`
- `scam-detection-chat/src/pages/user/ChatPage.tsx:19`

Frontend hiển thị banner:
- `Chế độ khách. Lịch sử không được lưu.`
- `scam-detection-chat/src/pages/user/ChatPage.tsx:136`

## 4.2 Người dùng nhập nội dung

Ví dụ:

```text
Tin nhắn này nói tôi trúng thưởng và yêu cầu đóng phí trước để nhận quà.
```

Người dùng chọn mode, ví dụ:
- `RAG`
- hoặc `Auto`

## 4.3 Frontend gửi gì?

Trong `ChatBox.handleSendMessage(...)`:
- `scam-detection-chat/src/components/ChatBox.tsx:123`

Nếu là guest:
- gọi `previewAnalysis(text, mode)`
- `scam-detection-chat/src/components/ChatBox.tsx:135`
- `scam-detection-chat/src/services/api.ts:154`

Ví dụ request:

```http
POST /api/analysis/preview
Content-Type: application/json

{
  "content": "Tin nhắn này nói tôi trúng thưởng và yêu cầu đóng phí trước để nhận quà.",
  "mode": "rag"
}
```

## 4.4 Backend làm gì?

Backend đi vào:
- `backend/src/modules/analysis/analysis.controller.ts:19`
- `backend/src/modules/analysis/analysis.service.ts:375`

Vì đây là preview:
- không cần conversation đầy đủ
- không lưu message vào cùng một luồng như chat auth
- chỉ chạy phân tích rồi trả kết quả preview

## 4.5 Frontend hiển thị gì?

Frontend sẽ tạo một assistant message local từ `preview.analysis.summary` và các trường khác:
- `scam-detection-chat/src/components/ChatBox.tsx:137`

Người dùng thấy:
- câu tóm tắt
- risk score
- suspicious signs
- recommendation
- nguồn grounding nếu có

## 4.6 Điều gì không xảy ra trong guest mode?

- không tạo conversation bền vững
- không có URL `/chat/:id`
- không có lịch sử lưu lại cho lần sau
- reload trang là mất toàn bộ state guest hiện tại

---

## 5. Luồng số 2: người dùng đã đăng nhập, bắt đầu một cuộc chat mới

Đây là luồng quan trọng nhất của hệ thống.

## 5.1 Người dùng đang ở đâu?

User đã login và đang ở:
- `/chat`

Nếu user gửi tin nhắn đầu tiên mà chưa có conversation id, frontend sẽ tự tạo hội thoại mới.

Điểm này nằm ở:
- `scam-detection-chat/src/components/ChatBox.tsx:161`
- `scam-detection-chat/src/pages/user/ChatPage.tsx:148`

## 5.2 Ví dụ thực tế

User nhập:

```text
Số điện thoại 0987123456 này có phải lừa đảo không?
```

Mode chọn:

```text
Auto
```

## 5.3 Frontend làm gì từng bước?

### Bước A: append user message tạm thời lên UI

Trong `ChatBox`:
- `scam-detection-chat/src/components/ChatBox.tsx:130`

Frontend đẩy ngay message user lên màn hình để tạo cảm giác phản hồi tức thời.

### Bước B: nếu chưa có conversation thì tạo mới

- `scam-detection-chat/src/components/ChatBox.tsx:163`

Frontend gọi:
- `createConversation('Hội thoại mới')`

Sau khi tạo xong:
- set local `conversationId`
- tự điều hướng sang `/chat/:id`
- `scam-detection-chat/src/pages/user/ChatPage.tsx:151`

Đây là thay đổi mới đã được hoàn thiện để URL luôn đồng bộ với cuộc hội thoại.

### Bước C: gửi message thật lên backend

Frontend gọi:
- `sendMessage(activeConversationId, text, mode)`
- `scam-detection-chat/src/components/ChatBox.tsx:171`
- `scam-detection-chat/src/services/api.ts:180`

Ví dụ request:

```http
POST /api/conversations/<conversation_id>/messages
Authorization: Bearer <token>
Content-Type: application/json

{
  "content": "Số điện thoại 0987123456 này có phải lừa đảo không?",
  "mode": "auto",
  "attachments": []
}
```

---

## 6. Backend xử lý gì trong authenticated chat?

Luồng trung tâm nằm ở:
- `backend/src/modules/messages/message.service.ts:348`

Bạn có thể tưởng tượng backend làm 10 bước liên tiếp.

## 6.1 Bước 1: xác nhận conversation hợp lệ

Backend kiểm tra:
- conversation có tồn tại không
- conversation có thuộc về user đang đăng nhập không

Nếu không hợp lệ:
- trả lỗi 403 hoặc 404

## 6.2 Bước 2: lưu user message trước

Backend tạo bản ghi message người dùng vào DB trước khi làm gì tiếp.

Ý nghĩa:
- có log đầy đủ
- có thể debug chính xác user đã gửi gì
- nếu AI lỗi vẫn không mất request gốc

Repository liên quan:
- `backend/src/modules/messages/message.repository.ts:101`

## 6.3 Bước 3: kiểm tra đây có phải case hỏi về số điện thoại không

Vì chatbot của bạn là anti-scam assistant, đây là nhánh rất quan trọng.

Backend kiểm tra:
- có số điện thoại nào trong text không
- user có đang hỏi kiểu “số này có lừa đảo không?” hay không

Điểm chính:
- `backend/src/modules/messages/message.service.ts:194`
- `backend/src/modules/messages/message.service.ts:217`

Nếu match mạnh, backend sẽ truy vấn `ApprovedScamPhone`.

Điều này cực kỳ quan trọng vì đây là evidence nghiệp vụ mạnh hơn LLM.

## 6.4 Bước 4: load context hội thoại

Backend gọi:
- `backend/src/modules/analysis/context.service.ts:7`

Context gồm:
- recent messages
- summary của conversation
- active topic
- latest analysis summary nếu có

Nếu mode là `rag_context`:
- lấy nhiều recent messages hơn

## 6.5 Bước 5: resolve requested mode

User có thể chọn `auto`, nhưng backend sẽ quyết định mode thực sự để chạy.

Logic chính:
- `backend/src/modules/messages/message.service.ts:173`

Quy tắc cơ bản:
- nếu user chọn explicit mode như `rag`, `research` -> giữ nguyên
- nếu user chọn `auto` -> backend chọn `rag` hoặc `rag_context`

Ví dụ:
- câu hỏi mới độc lập -> `rag`
- follow-up phụ thuộc lịch sử -> `rag_context`

## 6.6 Bước 6: retrieval

Backend chuẩn bị retrieval snapshot bằng:
- `backend/src/modules/analysis/prompt.service.ts:29`

Tùy config runtime, retrieval có thể là:
- lexical
- semantic
- hybrid

Điểm chọn strategy:
- `backend/src/modules/retrieval/retrieval.service.ts:16`

Nếu query liên quan tới số điện thoại đã được approve, backend còn merge thêm deterministic evidence từ approved phone.

## 6.7 Bước 7: gọi analysis service

Backend gọi:
- `AnalysisService.analyze(...)`
- `backend/src/modules/messages/message.service.ts:418`

Bên trong `AnalysisService`:
1. detect small-talk
2. tính effective mode
3. đánh giá trust
4. nếu đủ điều kiện thì bật web grounding
5. gọi Gemini hoặc fallback local
6. normalize output cuối

File chính:
- `backend/src/modules/analysis/analysis.service.ts:147`

## 6.8 Bước 8: approved phone override nếu đủ mạnh

Nếu exact match từ approved phone quá rõ, backend có thể override analysis AI bằng analysis deterministic đáng tin hơn.

Điểm chính:
- `backend/src/modules/messages/message.service.ts:248`
- `backend/src/modules/messages/message.service.ts:429`

Đây là một trong những điểm mạnh nhất của chatbot hiện tại.

## 6.9 Bước 9: lưu assistant message và analysis result

Backend persist:
- assistant message
- analysis result
- update summary và active topic của conversation

## 6.10 Bước 10: trả response về frontend

Response thường chứa:
- assistantMessageId
- analysis
- usage metadata
- grounding metadata nếu có

---

## 7. Frontend hiển thị gì sau khi backend trả xong?

Sau khi `sendMessage(...)` xong, frontend gọi lại:
- `getMessages(activeConversationId)`
- `scam-detection-chat/src/components/ChatBox.tsx:172`

Sau đó map backend message sang UI:
- `scam-detection-chat/src/components/ChatBox.tsx:95`

Frontend sẽ render:
- nội dung assistant
- risk level
- risk score
- confidence note
- suspicious signs
- recommendations
- grounding sources nếu có

Điểm hiển thị chính nằm ở:
- `scam-detection-chat/src/components/MessageBubble.tsx:46`

---

## 8. Ví dụ thực tế số 1: case hỏi về số điện thoại

## User nói gì?

```text
Số 0987123456 này có phải lừa đảo không?
```

## Người dùng đang ở mode gì?

```text
Auto
```

## Điều gì có thể xảy ra trong backend?

1. frontend tạo/lấy conversation id
2. backend lưu user message
3. backend tách được số `0987123456`
4. backend kiểm tra approved phone registry
5. nếu có exact match trong `ApprovedScamPhone`:
   - tạo approved phone evidence
   - có thể override kết quả AI
6. backend trả kết quả mạnh, có trust cao hơn

## User nhận gì?

Ví dụ hiển thị:

```text
Kết luận: Số này đã xuất hiện trong dữ liệu nội bộ liên quan tới hành vi lừa đảo.
Mức độ rủi ro: HIGH
Khuyến nghị: Không gọi lại, không chuyển tiền, chặn số và báo cáo thêm nếu có.
```

## Điểm quan trọng

Đây không chỉ là “AI đoán”. Trong case này, kết quả có thể dựa trên dữ liệu đã được kiểm duyệt nội bộ.

---

## 9. Ví dụ thực tế số 2: case follow-up nhiều lượt

## Hội thoại

```text
User: Tôi nhận tin nhắn tự xưng ngân hàng, bắt bấm link để xác minh tài khoản.
Bot: Đây có dấu hiệu phishing.
User: Nếu tôi đã nhập OTP rồi thì sao?
```

## Điều gì xảy ra?

1. câu thứ hai là follow-up rất phụ thuộc ngữ cảnh trước đó
2. nếu mode user chọn là `auto`
3. backend có thể resolve sang `rag_context`
4. context service lấy recent messages
5. prompt phân tích sẽ chứa hội thoại trước đó
6. bot trả lời theo ngữ cảnh đầy đủ hơn

## Nếu không có context thì sao?

Câu “Nếu tôi đã nhập OTP rồi thì sao?” đứng riêng sẽ thiếu thông tin. Nhờ `rag_context`, chatbot hiểu đây là follow-up của một vụ việc đã được mô tả trước đó.

---

## 10. Ví dụ thực tế số 3: case research / grounding web

## User nói gì?

```text
Trang web này tự xưng là trung tâm hỗ trợ hoàn tiền, bạn kiểm tra giúp tôi có dấu hiệu đáng ngờ không?
```

Mode:

```text
Research
```

## Điều gì xảy ra?

1. frontend gửi mode `research`
2. backend lưu user message
3. backend load context
4. backend chạy retrieval nội bộ nếu cần
5. analysis service kiểm tra điều kiện grounding:
   - `ENABLE_WEB_GROUNDING=true`
   - mode là `research`
   - không phải small-talk
6. backend dùng grounding provider để truy vấn web
7. kết quả grounding được đưa vào prompt phân tích
8. assistant trả về summary + sources

## User thấy gì?

Ngoài kết luận, frontend có thể hiển thị:
- nguồn tham chiếu web
- truy vấn grounding đã dùng
- mức độ chắc chắn cao/thấp hơn tùy evidence

---

## 11. Ví dụ thực tế số 4: case small-talk

## User nói gì?

```text
Chào bạn
```

## Điều gì xảy ra?

1. frontend gửi request bình thường
2. backend vẫn đi qua flow phân tích
3. analysis service detect small-talk
4. effective mode có thể bị ép về `prompt_only`
5. không cần retrieval nặng, không cần grounding
6. bot trả câu trả lời nhẹ và nhanh

## Ý nghĩa

Hệ thống của bạn không phí tài nguyên retrieval/web grounding cho các câu xã giao không cần thiết.

---

## 12. Khi nào chatbot trả lời nhanh, khi nào chậm?

## Nhanh hơn khi:
- guest preview
- prompt_only
- small-talk
- không cần retrieval
- không cần grounding

## Chậm hơn khi:
- authenticated multi-turn
- phải load history
- retrieval nhiều bước
- hybrid retrieval
- grounding web
- model external timeout/retry

---

## 13. Nếu bot trả lời “lạ”, cần kiểm tra chỗ nào?

Hãy kiểm tra theo thứ tự sau:

1. user chọn mode gì?
2. backend resolve mode gì?
3. context hội thoại có đủ không?
4. retrieval có chạy không?
5. grounding có chạy không?
6. có approved phone override không?
7. có fallback local không?
8. analysis.evidence và usage metadata nói gì?

Các file cần xem:
- `backend/src/modules/messages/message.service.ts:348`
- `backend/src/modules/analysis/analysis.service.ts:147`
- `backend/src/modules/analysis/context.service.ts:7`
- `backend/src/modules/retrieval/retrieval.service.ts:16`
- `scam-detection-chat/src/components/ChatBox.tsx:123`

---

## 14. Luồng dữ liệu được lưu ở đâu?

Sau một lượt chat authenticated, thông thường sẽ có dữ liệu ở các bảng:

- `Conversation`
- `Message`
- `AnalysisResult`
- có thể thêm `RetrievalLog`

Schema liên quan:
- `backend/prisma/schema.prisma:105`
- `backend/prisma/schema.prisma:127`
- `backend/prisma/schema.prisma:147`
- `backend/prisma/schema.prisma:267`

Điều này giúp chatbot của bạn có khả năng:
- xem lại lịch sử
- benchmark
- truy vết phân tích
- hỗ trợ admin/forensics về sau

---

## 15. Tóm tắt cực ngắn theo kiểu dễ nhớ

Nếu phải nhớ hệ thống này chỉ trong 1 câu, hãy nhớ như sau:

```text
User nhập nội dung -> frontend gửi request -> backend lưu message -> lấy context -> chọn mode thực tế -> retrieval/grounding nếu cần -> AI phân tích -> có thể override bằng dữ liệu nội bộ -> lưu kết quả -> frontend render câu trả lời và phân tích.
```

---

## 16. Kết luận

Chatbot của bạn hoạt động theo kiểu **pipeline nhiều bước**, không phải “gửi prompt rồi chờ text trả về”.

Điểm quan trọng nhất cần hiểu là: câu trả lời cuối cùng của bot là kết quả của sự kết hợp giữa:

- nội dung user vừa nhập
- lịch sử hội thoại
- mode đang dùng
- retrieval nội bộ
- grounding web nếu có
- dữ liệu deterministic như approved phone
- AI provider hoặc fallback local

Hiểu được điều đó thì bạn sẽ hiểu vì sao chatbot trả lời như hiện tại, và cũng biết cần debug ở đâu khi kết quả chưa đúng kỳ vọng.
