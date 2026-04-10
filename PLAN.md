# PLAN - Đề tài chatbot cảnh báo lừa đảo tích hợp AI

## Mục tiêu lõi
Thiết kế và triển khai chatbot cảnh báo lừa đảo theo hướng ưu tiên:
- RAG (Retrieval-Augmented Generation)
- Embedding + vector search
- Prompt engineering có logic rõ ràng
- Context handling cho hội thoại nhiều lượt
- Fine-tuning chỉ xem như hướng mở rộng để so sánh thực nghiệm

Ghi chú đồng bộ với backend hiện tại:
- runtime hiện tại đang đi theo kiến trúc `conversations` -> `messages` -> `analysis_results`
- provider chính hiện tại là `Google Gemini`
- retrieval đang ở mức chuyển tiếp: keyword search trên `knowledge_chunks`, chưa phải vector retrieval hoàn chỉnh

---

## Phase 1 - Xác định bài toán và phạm vi nghiên cứu
### Mục tiêu
Chốt bài toán nghiên cứu, đối tượng người dùng, input/output của chatbot và phạm vi chức năng cần làm.

### Kết quả cần có
- Mô tả bài toán rõ ràng
- Các nhóm tình huống lừa đảo mục tiêu
- Use case chính của chatbot
- Phạm vi chức năng có và không có trong đề tài

### Công việc chính
- Xác định chatbot dùng để: cảnh báo, giải thích, tư vấn hành động an toàn
- Xác định loại input: text, URL, số điện thoại, nội dung hội thoại
- Xác định output: mức độ rủi ro, dấu hiệu nghi vấn, giải thích, khuyến nghị
- Xác định tiêu chí thành công ban đầu của hệ thống

---

## Phase 2 - Khảo sát tài liệu và xây dựng cơ sở lý thuyết
### Mục tiêu
Xây nền tảng học thuật cho đề tài và lý giải vì sao chọn hướng RAG thay vì chỉ dựa vào model sinh.

### Kết quả cần có
- Tổng quan về chatbot chống lừa đảo
- Tổng quan về RAG, embedding, vector search, prompt engineering, multi-turn context
- So sánh ngắn giữa RAG và fine-tuning
- Xác định khoảng trống nghiên cứu hoặc điểm mới của đề tài

### Công việc chính
- Tổng hợp nghiên cứu liên quan trong và ngoài nước
- Phân tích ưu/nhược điểm từng kỹ thuật
- Lập bảng so sánh các cách tiếp cận
- Rút ra lý do chọn kiến trúc chính cho đề tài

---

## Phase 3 - Thiết kế dữ liệu và kho tri thức chống lừa đảo
### Mục tiêu
Xây dựng nguồn tri thức làm đầu vào cho chatbot và cho cơ chế truy hồi.

### Kết quả cần có
- Bộ dữ liệu tình huống lừa đảo
- Cấu trúc dữ liệu lưu tri thức
- Tập nguồn dữ liệu tin cậy
- Quy trình làm sạch và chuẩn hóa dữ liệu

### Công việc chính
- Thu thập mẫu lừa đảo từ báo cáo cộng đồng, báo chí, cảnh báo chính thống
- Chia nhóm scam pattern: giả mạo ngân hàng, tuyển dụng, cộng tác viên, ship cod, đầu tư, link giả, OTP...
- Chuẩn hóa dữ liệu thành các mục tri thức dễ truy hồi
- Xác định metadata: loại lừa đảo, từ khóa, mức độ nguy hiểm, nguồn tham chiếu

---

## Phase 4 - Thiết kế kiến trúc hệ thống tổng thể
### Mục tiêu
Xây kiến trúc logic cho toàn bộ chatbot cảnh báo lừa đảo.

### Kết quả cần có
- Sơ đồ kiến trúc hệ thống
- Luồng xử lý request end-to-end
- Các module chính và quan hệ giữa chúng

### Công việc chính
- Thiết kế luồng: user query -> tiền xử lý -> truy hồi -> sinh phản hồi -> lưu context
- Xác định thành phần: UI, backend, AI service, vector database, knowledge base, session store
- Xác định vai trò của CSDL nghiệp vụ hiện có và kho vector
- Xác định điểm tích hợp với hệ thống ScamGuard AI hiện tại

---

## Phase 5 - Thiết kế module Embedding + Vector Search
### Mục tiêu
Tạo cơ chế truy hồi ngữ nghĩa cho tri thức lừa đảo.

### Kết quả cần có
- Quy trình tạo embedding
- Cách chunk dữ liệu
- Cơ chế indexing và top-k retrieval
- Tiêu chí đánh giá chất lượng retrieval

### Công việc chính
- Chọn mô hình embedding phù hợp
- Thiết kế chiến lược chia nhỏ tài liệu
- Xây pipeline embedding và lưu vector
- Thiết kế truy vấn semantic search theo câu hỏi người dùng
- Kiểm tra khả năng truy hồi các scam pattern tương tự
- Ghi chú triển khai sau nâng cấp chatbot: nếu kho tri thức tăng mạnh, chuyển retrieval hiện tại sang `full-text search` của DB hoặc `vector search` thật để giữ tốc độ và độ chính xác.

---

## Phase 6 - Thiết kế module RAG cho chatbot
### Mục tiêu
Cho chatbot trả lời dựa trên tri thức truy hồi được thay vì suy đoán thuần túy.

### Kết quả cần có
- Pipeline RAG hoàn chỉnh
- Cách chọn tài liệu liên quan
- Prompt đầu vào có context từ retrieval
- Cơ chế giới hạn hallucination

### Công việc chính
- Xây bước truy hồi top-k tài liệu liên quan
- Xây prompt đầu vào gồm câu hỏi + ngữ cảnh + luật trả lời
- Thiết kế cách trích dẫn hoặc giải thích nguồn căn cứ
- Quy định khi nào chatbot được phép kết luận mạnh, khi nào chỉ nên cảnh báo nghi vấn

---

## Phase 7 - Thiết kế Prompt Engineering có logic rõ ràng
### Mục tiêu
Chuẩn hóa cách chatbot suy luận và trả lời để tăng tính nhất quán và dễ đánh giá.

### Kết quả cần có
- Bộ prompt hệ thống
- Khung suy luận thống nhất
- Mẫu output chuẩn

### Công việc chính
- Thiết kế prompt bắt chatbot trả lời theo cấu trúc
- Gợi ý khung trả lời gồm:
  1. Tóm tắt tình huống
  2. Dấu hiệu nghi ngờ
  3. Đối chiếu tri thức liên quan
  4. Mức độ rủi ro
  5. Khuyến nghị hành động
- Thiết kế rule tránh khẳng định sai hoặc gây hoang mang quá mức
- Tối ưu prompt cho tiếng Việt, ngữ cảnh lừa đảo tại Việt Nam

---

## Phase 8 - Thiết kế quản lý ngữ cảnh hội thoại nhiều lượt
### Mục tiêu
Giúp chatbot theo dõi hội thoại nhiều lượt và khai thác thông tin dần dần.

### Kết quả cần có
- Cơ chế lưu session
- Chiến lược chọn context cho mỗi lượt chat
- Cách tóm tắt lịch sử để tránh quá dài

### Công việc chính
- Xác định dữ liệu nào cần giữ qua các lượt chat
- Thiết kế memory ngắn hạn cho session
- Thiết kế cơ chế tóm tắt lịch sử hội thoại
- Thiết kế rule hỏi ngược khi thiếu thông tin
- Xử lý trường hợp người dùng thay đổi chủ đề giữa chừng

---

## Phase 9 - Tích hợp vào hệ thống ScamGuard AI hiện tại
### Mục tiêu
Đưa kiến trúc AI mới vào đúng vị trí trong hệ thống đang có.

### Kết quả cần có
- Điểm tích hợp rõ ràng với API chatbot
- Sơ đồ luồng dữ liệu giữa các service
- Phương án dùng lại dữ liệu hiện hữu

### Công việc chính
- Gắn module mới vào luồng `POST /api/conversations/:id/messages`
- Tận dụng dữ liệu từ `knowledge_documents`, `knowledge_chunks`, `retrieval_logs` và các nguồn nghiệp vụ liên quan khi cần
- Kết hợp dữ liệu nghiệp vụ với kho tri thức vector
- Điều chỉnh logic phản hồi chatbot cho phù hợp nghiệp vụ hiện có

---

## Phase 10 - Thiết kế thực nghiệm và đánh giá
### Mục tiêu
Chứng minh hiệu quả của hướng tiếp cận đã chọn.

### Kết quả cần có
- Bộ test case
- Bộ tiêu chí đánh giá
- Kịch bản so sánh giữa các mô hình/kiến trúc

### Công việc chính
- Tạo tập câu hỏi kiểm thử đại diện cho nhiều kiểu scam
- Xây bộ nhãn đánh giá: đúng/sai, hữu ích, giải thích rõ, khuyến nghị phù hợp
- So sánh các cấu hình như:
  - Prompt-only
  - RAG
  - RAG + multi-turn
  - RAG + prompt logic
  - Có hoặc không có fine-tuning hỗ trợ
- Đánh giá bằng accuracy, precision, recall, F1 hoặc đánh giá chuyên gia/người dùng

---

## Phase 11 - Fine-tuning hoặc mô hình phân loại hỗ trợ (mở rộng)
### Mục tiêu
Xem fine-tuning như phần mở rộng để tăng chất lượng phân loại hoặc làm thí nghiệm so sánh.

### Kết quả cần có
- Bài toán fine-tuning rõ ràng
- Dataset huấn luyện/kiểm thử
- Kết quả so sánh với hướng không fine-tune

### Công việc chính
- Chọn tác vụ phù hợp: scam classification, intent classification, risk scoring
- Gán nhãn dữ liệu
- Huấn luyện mô hình nhỏ hoặc bộ phân loại hỗ trợ
- So sánh hiệu quả với pipeline RAG thuần

---

## Phase 12 - Hoàn thiện báo cáo và demo
### Mục tiêu
Tổng hợp toàn bộ kết quả thành sản phẩm NCKH hoàn chỉnh.

### Kết quả cần có
- Báo cáo đề tài
- Slide thuyết trình
- Demo hệ thống
- Phần hạn chế và hướng phát triển

### Công việc chính
- Viết chương phân tích bài toán và kiến trúc
- Viết chương thực nghiệm và đánh giá
- Chuẩn bị kịch bản demo các tình huống lừa đảo tiêu biểu
- Nêu hạn chế như dữ liệu còn ít, tri thức thay đổi nhanh, khó đánh giá tuyệt đối
- Đề xuất hướng phát triển tiếp theo

---

## Lõi chính nên ưu tiên triển khai trước
Nếu cần làm theo mức ưu tiên, nên đi theo thứ tự:
1. Phase 1
2. Phase 3
3. Phase 4
4. Phase 5
5. Phase 6
6. Phase 7
7. Phase 8
8. Phase 10

Fine-tuning nên để sau cùng như phase mở rộng.
