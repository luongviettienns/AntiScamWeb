# Bộ tài liệu hiểu hệ thống chatbot

Thư mục này chứa bộ tài liệu **đã được rà soát và cập nhật theo source code hiện tại** để giúp bạn hiểu chatbot của project theo đúng runtime thực tế.

## Nên đọc theo thứ tự

1. `01-system-overview.md`
   - Tổng quan hệ thống chatbot hiện tại
   - Kiến trúc frontend/backend/database
   - Các module chính

2. `02-operation-guide.md`
   - Hướng dẫn hiểu chatbot đang hoạt động như thế nào
   - Luồng end-to-end từ input tới response
   - Cách đọc mode, retrieval, grounding, fallback, logs

3. `03-modes-and-routing.md`
   - Giải thích các mode: `auto`, `prompt_only`, `rag`, `rag_context`, `research`
   - Giải thích routing heuristic và effective mode

4. `04-analysis-flow.md`
   - Pipeline kỹ thuật của endpoint chat chính
   - Chi tiết create message, load context, retrieval, analysis, persistence

5. `05-rag-retrieval-techniques.md`
   - Phân tích các kỹ thuật retrieval thực tế đang dùng
   - lexical, semantic, hybrid, embedding, vector store, trust scoring

6. `06-api-contracts.md`
   - Các contract API chatbot quan trọng

7. `07-grounding-setup.md`
   - Cấu hình và test grounding với Serper/Gemini

8. `08-admin-gemini-key-spec.md`
   - Spec triển khai chi tiết tính năng admin đổi `GEMINI_API_KEY`

9. `09-chat-real-flow-examples.md`
   - Giải thích chi tiết luồng thực tế từ lúc người dùng chat đến khi nhận câu trả lời, kèm ví dụ cụ thể

10. `10-database-tables-explained.md`
   - Giải thích từng bảng trong database, mục đích lưu trữ và ví dụ dữ liệu thực tế

11. `11-understanding-the-codebase.md`
   - Hướng dẫn cách đọc và hiểu codebase dự án theo module, flow và file quan trọng

12. `12-full-project-review.md`
   - Review tổng thể chi tiết toàn bộ dự án, nhấn mạnh mạnh vào backend và database

## Lưu ý quan trọng

- Bộ tài liệu này được viết để phản ánh **trạng thái code hiện tại**, không phải roadmap cũ.
- Một số file tài liệu cũ ở repo gốc hoặc `backend/docs/` có thể mang tính lịch sử, kế hoạch hoặc đã lệch một phần so với runtime hiện tại.
- Khi có mâu thuẫn giữa tài liệu cũ và bộ tài liệu này, hãy ưu tiên bộ tài liệu trong thư mục này và kiểm tra lại source code.

## Nguồn chính để đối chiếu

- Backend app routes: `backend/src/app.ts:32`
- Chat message flow: `backend/src/modules/messages/message.service.ts:173`
- Analysis service: `backend/src/modules/analysis/analysis.service.ts:147`
- Analysis/context types: `backend/src/modules/analysis/analysis.types.ts:3`
- Context service: `backend/src/modules/analysis/context.service.ts:7`
- Retrieval service: `backend/src/modules/retrieval/retrieval.service.ts:10`
- Frontend chat box: `scam-detection-chat/src/components/ChatBox.tsx:29`
- Frontend input/mode selector: `scam-detection-chat/src/components/InputBox.tsx:5`

## Ghi chú tổ chức

Các tài liệu trong thư mục này là bản chuẩn hóa mới. Các tài liệu ngoài thư mục này có thể vẫn được giữ lại để tham khảo lịch sử, nhưng không nên dùng làm nguồn duy nhất để hiểu hệ thống runtime hiện tại.
