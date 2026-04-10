# Serper Grounding Setup

## Mục tiêu
Tài liệu này giúp bạn tự test grounding chat end-to-end chỉ bằng cách cấu hình API key ở backend rồi chạy backend và frontend.

Lưu ý quan trọng:
- `SERPER_API_KEY` là server-side key, không nhập trực tiếp ở frontend.
- Frontend chỉ gọi backend; backend mới là nơi dùng `Serper.dev` và `Gemini`.

## 1. Cấu hình backend
Mở `backend/.env` và bảo đảm có các biến sau:

```env
GEMINI_API_KEY=your_gemini_api_key
ENABLE_WEB_GROUNDING=true
GROUNDING_PROVIDER=serper
SERPER_API_KEY=your_serper_api_key
SERPER_SEARCH_TIMEOUT_MS=10000
SERPER_MAX_RESULTS=5
RESEARCH_MAX_SOURCES=5
```

Nếu bạn muốn chỉ test chatbot grounding, không cần bật Google native grounding:

```env
ENABLE_GOOGLE_GROUNDING=false
```

## 2. Chạy backend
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

## 3. Chạy frontend
Tại thư mục `scam-detection-chat`:

```bash
npm install
npm run build
npm run dev
```

Nếu cần chỉ rõ backend URL, cấu hình:

```env
VITE_API_BASE_URL=http://127.0.0.1:4000
```

## 4. Cách test grounding trên giao diện chat
1. Mở frontend chat.
2. Chọn mode `Research` hoặc `RAG Context`.
3. Gửi nội dung cần kiểm chứng web, ví dụ:
   - `Họ gửi cho tôi link xác minh tài khoản ngân hàng này có đáng tin không?`
   - `Tin nhắn yêu cầu chuyển tiền cọc trước để nhận quà có phải lừa đảo không?`
   - `Hãy kiểm tra giúp tôi website ngân hàng này có dấu hiệu giả mạo không.`
4. Kiểm tra phản hồi:
   - bot trả phân tích structured
   - có phần nguồn tham chiếu nếu grounding hoạt động
   - nguồn hiển thị domain, trust score và excerpt
5. Reload lại giao diện chat.
6. Xác nhận lịch sử vẫn còn metadata grounding ở message assistant.

## 5. Cách test nhanh qua API
Tạo conversation:

```bash
curl -X POST http://127.0.0.1:4000/api/conversations ^
  -H "Content-Type: application/json" ^
  -H "Authorization: Bearer <access_token>" ^
  -d "{\"title\":\"Test grounding\"}"
```

Gửi message ở mode `research`:

```bash
curl -X POST http://127.0.0.1:4000/api/conversations/<conversation_id>/messages ^
  -H "Content-Type: application/json" ^
  -H "Authorization: Bearer <access_token>" ^
  -d "{\"content\":\"Kiem tra giup toi link ngan hang nay\",\"mode\":\"research\",\"attachments\":[]}"
```

Kiểm tra các trường:
- `data.analysis`
- `data.usage.grounding.used`
- `data.usage.grounding.provider`
- `data.usage.grounding.sources`

## 6. Checklist pass/fail
Pass khi:
- backend khởi động được với `SERPER_API_KEY`
- gửi `mode=research` không lỗi
- response có `usage.grounding`
- frontend hiển thị nguồn grounding
- reload vẫn không mất nguồn trong lịch sử

Fail thường gặp:
- thiếu `SERPER_API_KEY`
- thiếu `GEMINI_API_KEY`
- backend URL frontend đang trỏ sai
- Serper timeout hoặc quota

## 7. Regression checklist sau mỗi thay đổi
- `backend`: `npm run typecheck`
- `backend`: chạy focused tests quanh grounding
- `frontend`: `npm run build`
- test tay lại 1 case `research`
- reload chat và kiểm tra nguồn còn hiển thị
