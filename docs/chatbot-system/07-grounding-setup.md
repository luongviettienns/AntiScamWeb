# Grounding setup và cách test thực tế

## 1. Mục tiêu

Tài liệu này hướng dẫn cách cấu hình và test grounding của chatbot theo runtime hiện tại.

Grounding ở đây là việc backend dùng nguồn ngoài từ web để tăng evidence cho analysis.

Hiện provider chính trong code là Serper.

---

## 2. Điều kiện để grounding hoạt động

Grounding không tự động chạy trong mọi request.

Theo runtime hiện tại, grounding chỉ xảy ra khi đồng thời thỏa:

- `ENABLE_WEB_GROUNDING=true`
- mode là `rag_context` hoặc `research`
- request không bị phân loại là small-talk

Điểm logic chính:

- `backend/src/modules/analysis/analysis.service.ts:177`

---

## 3. Cấu hình backend

Mở `backend/.env` và bảo đảm các biến cốt lõi như sau:

```env
GEMINI_API_KEY=your_gemini_api_key
ENABLE_WEB_GROUNDING=true
GROUNDING_PROVIDER=serper
SERPER_API_KEY=your_serper_api_key
SERPER_SEARCH_TIMEOUT_MS=10000
SERPER_MAX_RESULTS=5
RESEARCH_MAX_SOURCES=5
```

Nếu chỉ test grounding bằng Serper, thường không cần bật Google native grounding.

Ví dụ:

```env
ENABLE_GOOGLE_GROUNDING=false
```

---

## 4. Chạy backend

Tại thư mục `backend`:

```bash
npm install
npm run prisma:generate
npm start
```

Backend mặc định chạy ở:

```text
http://127.0.0.1:4000
```

---

## 5. Chạy frontend

Tại thư mục `scam-detection-chat`:

```bash
npm install
npm run build
npm run dev
```

Nếu cần chỉ rõ backend URL:

```env
VITE_API_BASE_URL=http://127.0.0.1:4000
```

---

## 6. Cách test trên giao diện chat

1. Mở giao diện chat.
2. Chọn mode phù hợp:
   - `Research`
   - hoặc luồng có thể đi vào `rag_context`
3. Gửi nội dung cần kiểm chứng web.

Ví dụ:

- `Họ gửi cho tôi link xác minh tài khoản ngân hàng này có đáng tin không?`
- `Tin nhắn yêu cầu chuyển tiền cọc trước để nhận quà có phải lừa đảo không?`
- `Hãy kiểm tra giúp tôi website ngân hàng này có dấu hiệu giả mạo không.`

4. Kiểm tra phản hồi:
   - có structured analysis
   - có `usage.grounding.used = true` nếu grounding chạy
   - có nguồn tham chiếu hoặc metadata grounding
5. Reload lại giao diện chat.
6. Xác nhận metadata grounding vẫn còn trong lịch sử assistant message.

---

## 7. Cách test nhanh qua API

### Bước 1: tạo conversation

```bash
curl -X POST http://127.0.0.1:4000/api/conversations ^
  -H "Content-Type: application/json" ^
  -H "Authorization: Bearer <access_token>" ^
  -d "{\"title\":\"Test grounding\"}"
```

### Bước 2: gửi message ở mode `research`

```bash
curl -X POST http://127.0.0.1:4000/api/conversations/<conversation_id>/messages ^
  -H "Content-Type: application/json" ^
  -H "Authorization: Bearer <access_token>" ^
  -d "{\"content\":\"Kiem tra giup toi link ngan hang nay\",\"mode\":\"research\",\"attachments\":[]}"
```

### Bước 3: kiểm tra response

Cần nhìn vào:

- `data.analysis`
- `data.usage.grounding.used`
- `data.usage.grounding.provider`
- `data.usage.grounding.searchQueries`
- `data.usage.grounding.sources`

---

## 8. Cách biết grounding có thực sự chạy hay không

Không nên chỉ nhìn mode. Hãy kiểm tra các trường thực tế:

- `usage.grounding.used`
- `usage.grounding.provider`
- `usage.grounding.searchQueries`
- `usage.grounding.sources`

Nếu `used = false`, có thể do:

- config chưa bật
- request bị xem là small-talk
- provider lỗi/timeout
- mode không thuộc nhánh grounding

---

## 9. Những lỗi thường gặp

## 9.1 Thiếu API key

- thiếu `SERPER_API_KEY`
- thiếu `GEMINI_API_KEY`

## 9.2 Frontend trỏ sai backend

- `VITE_API_BASE_URL` không đúng

## 9.3 Timeout hoặc quota

- Serper timeout
- Gemini quota/rate limit

## 9.4 Chọn mode đúng nhưng vẫn không grounding

Nguyên nhân có thể là:

- `ENABLE_WEB_GROUNDING=false`
- request bị phân loại là small-talk
- provider grounding lỗi

---

## 10. Regression checklist sau mỗi thay đổi

Sau khi sửa phần grounding, nên chạy lại:

- `backend`: `npm run typecheck`
- `frontend`: `npm run build`
- test tay ít nhất 1 case `research`
- reload lại chat và kiểm tra metadata grounding còn hiển thị

Nếu có test tập trung cho grounding thì nên chạy thêm các test đó.

---

## 11. Kết luận ngắn

Grounding là một năng lực mạnh của chatbot, nhưng nó là tính năng **có điều kiện**, không phải lúc nào cũng chạy. Muốn debug đúng, phải nhìn cả:

- config runtime
- mode request
- effective mode
- small-talk detection
- metadata `usage.grounding`
