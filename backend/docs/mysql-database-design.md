# MySQL Database Design

## Mục tiêu
Tài liệu này mô tả database MySQL dành riêng cho backend chatbot theo thiết kế mới, đồng bộ với:

- `BACKEND_API_PLAN.md`
- `backend/prisma/schema.prisma`
- `backend/contracts/chatbot-api-contracts.md`

## File khởi tạo chính
- `backend/prisma/mysql-bootstrap.sql`

File này dùng để:
- tạo database `AntiScamDB`
- tạo toàn bộ bảng lõi cho chatbot backend
- thêm index cần thiết
- seed 2 tài khoản mẫu

## Nhóm bảng chính

### Auth
- `users`
- `refresh_tokens`

### Chat core
- `conversations`
- `messages`
- `analysis_results`

### Knowledge và retrieval
- `knowledge_documents`
- `knowledge_chunks`
- `retrieval_logs`

### Evaluation
- `experiment_runs`
- `experiment_results`

## Vì sao không dùng trực tiếp `AntiScam.sql`
`AntiScam.sql` hiện tại:
- thiên về SQL Server syntax
- mô hình hóa rộng cho nhiều nghiệp vụ khác nhau
- chưa khớp với pipeline hội thoại nhiều lượt, structured analysis và RAG hiện tại

Schema mới tập trung đúng backend chatbot:
- chuẩn MySQL 8
- bám sát Prisma models
- có JSON columns cho output AI
- có bảng log retrieval để benchmark

## Mapping quan trọng

### `users`
Lưu tài khoản và phân quyền `USER` / `ADMIN`.

### `conversations`
Đại diện cho một session chat logic theo user.

### `messages`
Lưu từng lượt chat với `sender_type`.

### `analysis_results`
Lưu structured output của AI analysis hiện tại:
- `risk_level`
- `risk_score`
- `summary`
- `suspicious_signs_json`
- `evidence_json`
- `recommendations_json`
- `follow_up_questions_json`

Mode lưu trong `analysis_results.mode` hiện hỗ trợ:
- `PROMPT_ONLY`
- `RAG`
- `RAG_CONTEXT`
- `RESEARCH`

Trong runtime hiện tại, `provider_name` thường là:
- `google` khi chạy qua Gemini
- `internal` khi fallback sang analyzer nội bộ

### `knowledge_documents`
Lưu tài liệu nguồn đã chuẩn hóa.

### `knowledge_chunks`
Lưu chunk text và `vector_ref` để map sang vector store ngoài MySQL.

### `retrieval_logs`
Lưu dấu vết retrieval để debug và benchmark.

### `experiment_runs`
Lưu các lượt benchmark/evaluation theo mode phân tích, hiện cũng hỗ trợ `RESEARCH`.

## Cách dùng

### Tạo database
Chạy:

```sql
SOURCE backend/prisma/mysql-bootstrap.sql;
```

Hoặc copy toàn bộ file vào MySQL Workbench rồi execute.

### Sau khi tạo DB
Đặt `DATABASE_URL` trong `backend/.env` theo đúng tài khoản MySQL thật của bạn.

Ví dụ:

```env
DATABASE_URL="mysql://your_user:your_password@localhost:3306/AntiScamDB"
```

## Lưu ý triển khai
- Seed password trong SQL chỉ là placeholder, không dùng cho production.
- `vector_ref` chỉ là reference sang vector store, không lưu vector thật trong MySQL.
- Các cột JSON được dùng để giữ output AI linh hoạt nhưng vẫn có cấu trúc.
- Nếu muốn migrate bằng Prisma về sau, schema SQL này nên giữ đồng bộ với `backend/prisma/schema.prisma`.
- Với thay đổi enum mode gần đây, cần giữ đồng bộ cả:
  - `backend/prisma/schema.prisma`
  - `backend/prisma/mysql-bootstrap.sql`
  - file alter thủ công như `backend/prisma/2026-04-03-add-research-mode.sql` nếu DB đã tồn tại

## Bước tiếp theo hợp lý
1. Tạo database bằng `backend/prisma/mysql-bootstrap.sql`
2. Cập nhật `backend/.env` với credential MySQL thật
3. Verify `POST /api/conversations`
4. Verify `GET /api/conversations`
5. Sau khi pass mới tiếp tục `POST /api/conversations/:id/messages`
