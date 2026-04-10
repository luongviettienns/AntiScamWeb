# Modes và routing của chatbot

## 1. Các mode hiện tại

Các request mode chính thức của backend là:

- `auto`
- `prompt_only`
- `rag`
- `rag_context`
- `research`

Khai báo tại:

- `backend/src/modules/analysis/analysis.types.ts:3`

Mapping sang analysis mode tại:

- `backend/src/modules/analysis/analysis.types.ts:98`

---

## 2. Ý nghĩa của từng mode

## 2.1 `auto`

Đây là mode điều phối tự động.

Ý tưởng:

- frontend hoặc client không cần quyết định quá chi tiết
- backend tự chọn mode explicit phù hợp hơn dựa trên context và nội dung hiện tại

Logic chính:

- `resolveRequestedMode(...)`: `backend/src/modules/messages/message.service.ts:173`

Khi `auto`:

- nếu câu hiện tại giống follow-up có ngữ cảnh -> `rag_context`
- nếu không -> `rag`

## 2.2 `prompt_only`

Đây là mode nhẹ nhất.

Đặc điểm:

- ít hoặc không retrieval
- phân tích trực tiếp từ nội dung đầu vào
- phù hợp với small-talk hoặc tình huống đơn giản

## 2.3 `rag`

Đây là mode retrieval nội bộ tiêu chuẩn.

Đặc điểm:

- dùng retrieval từ knowledge base
- không nhấn mạnh ngữ cảnh hội thoại sâu bằng `rag_context`
- phù hợp với câu hỏi độc lập hoặc một lượt

## 2.4 `rag_context`

Đây là mode retrieval + ngữ cảnh hội thoại sâu hơn.

Đặc điểm:

- retrieval nội bộ
- lấy nhiều recent messages hơn
- phù hợp cho follow-up multi-turn
- có thể là mode phù hợp để bật grounding nếu config cho phép

## 2.5 `research`

Mode thiên về tra cứu và xác minh nhiều hơn.

Đặc điểm:

- có thể dùng retrieval nội bộ
- phù hợp khi cần grounding/web evidence
- phụ thuộc config runtime để thực sự gọi web grounding

---

## 3. Requested mode vs effective mode

Muốn debug chatbot đúng cách, bạn phải phân biệt:

- **requested mode**: mode client gửi lên
- **effective mode**: mode backend thực sự dùng ở một phần runtime

Ví dụ:

- client gửi `auto`
- backend resolve thành `rag_context`
- analysis layer lại có thể ép về `prompt_only` nếu phát hiện small-talk

Điều này có nghĩa:

- mode hiển thị ở UI không phải lúc nào cũng là mode phân tích cuối cùng
- muốn hiểu chính xác, phải nhìn cả message flow và analysis flow

---

## 4. Logic resolve mode hiện tại

Logic chính nằm tại:

- `backend/src/modules/messages/message.service.ts:173`

Quy tắc hiện tại:

```ts
if (requestedMode là research | prompt_only | rag | rag_context) {
  return requestedMode;
}

if (auto và nên nâng lên context mode) {
  return rag_context;
}

return rag;
```

Nghĩa là:

- explicit mode được giữ nguyên
- chỉ `auto` mới bị route sang `rag` hoặc `rag_context`

---

## 5. Heuristic nâng từ `rag` sang `rag_context`

Heuristic nằm ở:

- `backend/src/modules/messages/message.service.ts:126`

Điều kiện chính:

- phải có context hội thoại hoặc summary/topic đủ mạnh
- nội dung hiện tại ngắn hoặc mang dấu hiệu follow-up
- có các marker như:
  - `vậy`
  - `như trên`
  - `còn nếu`
  - `link đó`
  - `số đó`
  - `tin nhắn đó`
  - ...

Ý nghĩa:

Nếu người dùng đang hỏi tiếp theo một ngữ cảnh trước đó, backend sẽ ưu tiên `rag_context`.

Ví dụ:

```text
User: Tôi nhận tin nhắn giả mạo ngân hàng.
User: Nếu tôi đã nhập OTP rồi thì sao?
```

Câu sau không đủ nghĩa nếu tách khỏi ngữ cảnh, nên dễ được xem là follow-up.

---

## 6. Heuristic lightweight mode cho `rag_context`

Logic tại:

- `backend/src/modules/messages/message.service.ts:86`

Nếu request là `rag_context` nhưng:

- nội dung rất ngắn
- không có dấu hiệu follow-up mạnh
- không có active topic
- không có conversation summary

thì hệ thống có thể xem đây là trường hợp không cần ngữ cảnh sâu.

Điều này nhằm giảm overhead không cần thiết.

---

## 7. Small-talk override

Ngoài routing ở message layer, analysis layer còn có thể ép về mode nhẹ hơn khi phát hiện small-talk.

Điểm chính ở:

- `backend/src/modules/analysis/analysis.service.ts:157`

Nếu là small-talk:

- effective mode có thể về `prompt_only`

Điều này hợp lý vì:

- chào hỏi hoặc câu xã giao không cần retrieval hay grounding
- giảm latency và chi phí

---

## 8. Sự khác nhau thực tế giữa các mode

| Mode | Retrieval | Context hội thoại | Grounding tiềm năng | Mục tiêu chính |
| --- | --- | --- | --- | --- |
| `prompt_only` | thấp/không | thấp | không đáng kể | phản hồi nhanh, input đơn giản |
| `rag` | có | vừa | thường không | phân tích có knowledge nội bộ |
| `rag_context` | có | cao hơn | có thể có | follow-up và nhiều ngữ cảnh |
| `research` | có thể có | tùy | mạnh nhất nếu bật | xác minh/tra cứu thêm nguồn ngoài |
| `auto` | do backend quyết định | do backend quyết định | do mode resolve ra | routing thông minh hơn |

---

## 9. Frontend hiện expose mode nào

Dropdown mode hiện tại ở frontend nằm tại:

- `scam-detection-chat/src/components/InputBox.tsx:5`

Các mode hiển thị hiện tại ở UI chat chính:

- `auto`
- `prompt_only`
- `rag`
- `research`

Điều này có nghĩa:

- backend có `rag_context`
- nhưng người dùng chat chính hiện không chọn trực tiếp `rag_context` từ dropdown này
- `rag_context` chủ yếu được kích hoạt qua logic backend khi dùng `auto`, hoặc qua nhánh khác nếu có client explicit khác

---

## 10. Cách chọn mode khi dùng hệ thống

## Nên dùng `auto` khi:

- muốn chatbot tự quyết định
- user phổ thông sử dụng
- không muốn quan tâm kỹ thuật nội bộ

## Nên dùng `prompt_only` khi:

- cần phản hồi nhanh
- nội dung đã rất rõ
- test baseline không retrieval

## Nên dùng `rag` khi:

- muốn dựa vào tri thức nội bộ
- câu hỏi tương đối độc lập
- cần evidence từ knowledge base

## Nên dùng `rag_context` khi:

- đang debug follow-up multi-turn
- muốn xem tác động của history rõ hơn
- có client/backend test trực tiếp

## Nên dùng `research` khi:

- cần xác minh bằng nguồn ngoài
- muốn kiểm tra grounding
- đang test Serper/Gemini grounding flow

---

## 11. Những lỗi hiểu mode thường gặp

### Lỗi 1: `auto` là một mode phân tích cố định

Sai. `auto` là mode điều phối, không phải mode phân tích nội bộ cố định.

### Lỗi 2: explicit `rag` sẽ bị tự nâng lên `rag_context`

Theo logic hiện tại, explicit `rag` được giữ nguyên ở `resolveRequestedMode(...)`.

### Lỗi 3: `research` luôn tốt hơn `rag`

Không hẳn. `research` chỉ hữu ích hơn khi web grounding thực sự hoạt động và bài toán cần nguồn ngoài.

### Lỗi 4: `rag_context` lúc nào cũng tốt hơn `rag`

Không hẳn. Nếu câu hỏi độc lập, `rag` có thể đủ tốt và rẻ hơn.

---

## 12. Kết luận ngắn

Muốn hiểu mode của chatbot, cần nhớ 3 tầng:

1. mode user chọn ở UI
2. mode backend resolve ở message layer
3. effective mode ở analysis layer

Nếu không tách ba tầng này, rất dễ hiểu sai cách chatbot đang vận hành.
