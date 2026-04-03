# Chatbot Modes

Tai lieu nay mo ta su khac nhau giua 3 mode hien co cua chatbot: `prompt_only`, `rag`, va `rag_context`.

## Tong quan

Chatbot hien tai nhan `mode` o tang request va map sang cac che do phan tich noi bo:

- `prompt_only` -> `PROMPT_ONLY`
- `rag` -> `RAG`
- `rag_context` -> `RAG_CONTEXT`

Duong di thuc te co the khac nhe voi mode client gui len, vi backend co runtime optimization:

- neu phat hien small talk, backend co the ep `effectiveMode` ve `prompt_only`
- neu request la `rag_context` nhung noi dung ngan va khong can context sau, backend co the tu ha ve `rag`

## 1. prompt_only

### Muc dich

Dung khi can phan tich nhanh, nhe, va khong can truy hoi tri thuc ngoai.

### Dac diem

- khong retrieval tu `knowledge_chunks`
- khong dua evidence truy hoi vao prompt
- uu tien toc do va fallback on dinh
- phu hop voi small talk hoac input rat ngan, chung chung

### Khi nao he thong dung mode nay

- user gui truc tiep `prompt_only`
- he thong phat hien `small talk`
- mot so tinh huong runtime tu toi uu ve mode nhe hon

### Uu diem

- nhanh nhat
- it ton token nhat
- it rui ro timeout/fallback hon

### Han che

- khong co bang chung truy hoi
- phan tich phu thuoc nhieu hon vao prompt va local rule engine

## 2. rag

### Muc dich

Dung khi can them tri thuc tu kho du lieu, nhung chua can giu mach hoi thoai sau.

### Dac diem

- co lexical retrieval tu knowledge base
- dua evidence truy hoi vao prompt
- khong uu tien context hoi thoai sau nhu `rag_context`
- can bang giua toc do va chat luong

### Du lieu duoc dua vao

- noi dung user vua gui
- active topic neu co
- conversation summary neu co
- evidence truy hoi, thuong top K nho

### Uu diem

- co co so de ket luan tot hon `prompt_only`
- nhanh hon `rag_context` trong da so truong hop
- phu hop voi cac request check noi dung nghi ngo thong thuong

### Han che

- mach hoi thoai duoc dung o muc vua phai
- kem hieu qua hon `rag_context` cho follow-up phuc tap

## 3. rag_context

### Muc dich

Dung cho cac truong hop can vua truy hoi tri thuc, vua giu mach hoi thoai gan day.

### Dac diem

- co retrieval nhu `rag`
- uu tien them context hoi thoai
- prompt co xu huong chi tiet hon
- phu hop voi follow-up, hoi tiep, can giai thich sau hon

### Du lieu duoc dua vao

- noi dung user vua gui
- conversation summary
- active topic
- cac recent messages gan day
- evidence truy hoi

### Uu diem

- giu duoc mach hoi thoai tot nhat trong 3 mode
- hop voi hoi dap tiep noi, can tham chieu ket qua truoc do
- cho phep prompt chi tiet va giai thich sau hon

### Han che

- cham hon
- ton token hon
- de gap timeout/fallback hon neu provider cham

## So sanh nhanh

| Mode | Retrieval | Context hoi thoai | Toc do | Do sau phan tich | Rui ro timeout |
| --- | --- | --- | --- | --- | --- |
| `prompt_only` | Khong | Thap | Nhanh nhat | Thap den vua | Thap |
| `rag` | Co | Vua | Trung binh | Vua den cao | Trung binh |
| `rag_context` | Co | Cao | Cham nhat | Cao nhat | Cao nhat |

## Goi y su dung

- Dung `prompt_only` khi:
  - user chao hoi
  - can response nhanh
  - chua co du dau hieu de truy hoi tri thuc

- Dung `rag` khi:
  - can check mot tin nhan, link, yeu cau chuyen tien, OTP, tai khoan
  - can evidence tu knowledge base
  - khong nhat thiet phai giu hoi thoai sau

- Dung `rag_context` khi:
  - user dang hoi tiep tren cung mot tinh huong
  - can bam vao summary, active topic, va message gan day
  - can giai thich chi tiet hon

## Luu y quan trong

Mode gui len tu client khong phai luc nao cung la mode thuc thi cuoi cung:

- `analysis.service.ts` co the chuyen small talk ve `prompt_only`
- `message.service.ts` co the ha `rag_context` xuong `rag` de giam latency

Vi vay, khi debug behavior cua chatbot, nen phan biet:

- `requested mode`: mode client gui len
- `effective mode`: mode backend thuc su dung de phan tich
