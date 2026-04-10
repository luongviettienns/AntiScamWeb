# Spec triển khai chi tiết: admin đổi `GEMINI_API_KEY`

## 1. Mục tiêu

Tài liệu này mô tả thiết kế triển khai chi tiết cho tính năng:

- admin cập nhật `GEMINI_API_KEY` từ frontend admin
- backend lưu key an toàn
- backend có thể test key
- hệ thống có lộ trình từ phase 1 đến phase 2

Tài liệu này bám theo cấu trúc code hiện tại của project.

---

## 2. Hiện trạng code

## 2.1 Frontend admin hiện tại

Admin routes hiện có:

- `scam-detection-chat/src/App.tsx:110`
- `scam-detection-chat/src/App.tsx:118`
- `scam-detection-chat/src/App.tsx:122`

Hiện chỉ có:

- `/admin/dashboard`
- `/admin/reports`
- `/admin/knowledge`
- `/admin/benchmark`

Sidebar admin hiện tại:

- `scam-detection-chat/src/layouts/AdminLayout.tsx:35`
- `scam-detection-chat/src/layouts/AdminLayout.tsx:40`

Chưa có `/admin/settings`.

## 2.2 Backend hiện tại

Backend routes đang mount ở:

- `backend/src/app.ts:67`

Không có route nào cho runtime settings hoặc secrets.

## 2.3 Nơi dùng `GEMINI_API_KEY`

Env được load tại:

- `backend/src/config/env.ts:4`
- `backend/src/config/env.ts:59`

Gemini key hiện được dùng ở:

- `backend/src/services/gemini.service.ts:331`
- `backend/src/services/embedding.service.ts:76`

Điều này có nghĩa hiện tại key được đọc theo kiểu startup/init-time.

---

## 3. Mục tiêu triển khai theo phase

## Phase 1

Cho phép admin:

- xem trạng thái Gemini key hiện tại
- nhập key mới
- test key
- lưu key vào DB an toàn

Nhưng:

- **chưa reload runtime hoàn toàn tự động**
- backend có thể yêu cầu restart sau khi update key

## Phase 2

- runtime reload không cần restart
- `GeminiService` và `EmbeddingService` lấy key từ settings provider thay vì env constant cố định

---

## 4. Thiết kế backend

## 4.1 Thêm bảng lưu settings

### File cần sửa
- `backend/prisma/schema.prisma`

### Bảng mới đề xuất

```prisma
model SystemSetting {
  id              String   @id @default(cuid())
  key             String   @unique @db.VarChar(191)
  valueEncrypted  String   @map("value_encrypted") @db.Text
  isSecret        Boolean  @default(true) @map("is_secret")
  description     String?  @db.VarChar(255)
  updatedByUserId String?  @map("updated_by_user_id")
  updatedAt       DateTime @updatedAt @map("updated_at")
  createdAt       DateTime @default(now()) @map("created_at")

  @@index([updatedByUserId])
  @@map("system_settings")
}
```

### Key đầu tiên nên dùng
- `GEMINI_API_KEY`

### Gợi ý mở rộng sau này
Có thể lưu thêm:
- `SERPER_API_KEY`
- `ENABLE_WEB_GROUNDING`
- `GROUNDING_PROVIDER`
- `EMBEDDING_PROVIDER`

---

## 4.2 Thêm khóa mã hóa settings

### File cần sửa
- `backend/src/config/env.ts`

### Biến env mới đề xuất
```ts
SETTINGS_ENCRYPTION_KEY: z.string().min(1, "SETTINGS_ENCRYPTION_KEY is required"),
```

### Ý nghĩa
Biến này dùng làm master key để encrypt/decrypt các secret lưu trong DB.

### Lưu ý
- không dùng cùng giá trị với `JWT_SECRET`
- phải có độ dài đủ mạnh
- chỉ tồn tại ở backend env

---

## 4.3 Tạo utility mã hóa secret

### File mới đề xuất
- `backend/src/utils/secret-crypto.ts`

### Trách nhiệm
- `encryptSecret(plain: string): string`
- `decryptSecret(cipher: string): string`
- `maskSecret(value: string): string`

### Gợi ý kỹ thuật
Dùng Node `crypto` với AES-256-GCM.

### Yêu cầu
- ciphertext phải chứa đủ `iv`, `authTag`, `encryptedData`
- `maskSecret()` chỉ trả kiểu `AIzaSy...9xK`

---

## 4.4 Tạo module settings backend

### Thư mục mới đề xuất
- `backend/src/modules/settings/`

### Các file nên có
- `settings.routes.ts`
- `settings.controller.ts`
- `settings.service.ts`
- `settings.repository.ts`
- `settings.validation.ts`

### Lý do
Codebase hiện đang theo pattern module controller/service/repository khá rõ, ví dụ:
- `backend/src/modules/auth/auth.routes.ts:9`
- `backend/src/modules/scam-reports/scam-report.routes.ts`

Nên giữ nhất quán.

---

## 4.5 Settings repository

### File mới
- `backend/src/modules/settings/settings.repository.ts`

### Trách nhiệm
- `findByKey(key: string)`
- `upsertSecretSetting(key: string, valueEncrypted: string, userId: string)`
- `listPublicAdminSettings()` nếu muốn mở rộng sau này

---

## 4.6 Settings validation

### File mới
- `backend/src/modules/settings/settings.validation.ts`

### Schema đề xuất

#### Test key schema
```ts
z.object({
  apiKey: z.string().min(10),
})
```

#### Update key schema
```ts
z.object({
  apiKey: z.string().min(10),
  applyImmediately: z.boolean().optional().default(false),
})
```

---

## 4.7 Settings service

### File mới
- `backend/src/modules/settings/settings.service.ts`

### Trách nhiệm Phase 1
- đọc masked trạng thái key hiện tại
- test candidate key
- lưu encrypted key mới
- ghi audit log cơ bản
- trả trạng thái “requires restart” sau khi update

### API method đề xuất
- `getAiSettings()`
- `testGeminiApiKey(apiKey: string)`
- `updateGeminiApiKey(input: { apiKey: string; adminUserId: string; applyImmediately?: boolean })`
- `getRuntimeGeminiApiKey()`

### Response `getAiSettings()` đề xuất
```ts
{
  configured: boolean;
  provider: "gemini";
  apiKeyMasked: string | null;
  source: "db" | "env" | null;
  updatedAt: string | null;
  updatedByUserId: string | null;
}
```

### Logic source priority đề xuất
Trong phase 1:
1. nếu DB có `GEMINI_API_KEY` -> dùng DB là source of truth
2. nếu DB chưa có -> fallback sang env

Điều này giúp migrate mềm từ env sang DB.

---

## 4.8 Test key bằng client tạm

### Không nên
- dùng thẳng instance `GeminiService` hiện tại để test key mới

### Nên làm
Trong `SettingsService.testGeminiApiKey()`:
- tạo client Gemini tạm thời bằng candidate key
- gọi 1 request test nhẹ
- chỉ trả `valid` / `message`

### Mục tiêu
- không làm ảnh hưởng runtime chính
- kiểm tra key trước khi lưu

---

## 4.9 Settings controller

### File mới
- `backend/src/modules/settings/settings.controller.ts`

### Endpoints đề xuất

#### `GET /api/settings/ai`
- chỉ admin
- trả masked trạng thái key

#### `POST /api/settings/ai/test`
- chỉ admin
- body chứa candidate key
- test key nhưng không lưu

#### `PATCH /api/settings/ai`
- chỉ admin
- test lại key
- encrypt và save
- phase 1 trả thêm `restartRequired`

---

## 4.10 Settings routes

### File mới
- `backend/src/modules/settings/settings.routes.ts`

### Đăng ký route
Pattern đề xuất:

```ts
router.get("/ai", requireAdmin, controller.getAiSettings);
router.post("/ai/test", requireAdmin, controller.testGeminiApiKey);
router.patch("/ai", requireAdmin, controller.updateGeminiApiKey);
```

### File cần sửa
- `backend/src/app.ts`

Thêm:
- import `settingsRouter`
- mount `app.use("/api/settings", settingsRouter)`

Lưu ý:
- có thể đặt `/api/admin/settings` cũng được
- nhưng nếu theo routing gọn, `/api/settings` + `requireAdmin` là đủ
- nếu muốn semantically rõ hơn cho admin-only thì dùng `/api/admin/settings`

Khuyến nghị cho project này:
- dùng `/api/admin/settings`

Vì UI cũng là admin-specific.

---

## 4.11 Auth/role guard

Hiện middleware đã có sẵn:

- `requireAdmin`: `backend/src/middleware/auth.middleware.ts:64`

Nên tái sử dụng trực tiếp, không cần viết lại.

---

## 4.12 Audit log tối thiểu

### Giai đoạn đầu
Chưa cần thêm table audit riêng nếu muốn làm nhanh.

Có thể log bằng logger với fields:
- action: `UPDATE_GEMINI_API_KEY`
- adminUserId
- success
- sourceIp nếu có
- updatedAt

### Tốt hơn về sau
Thêm bảng `AdminAuditLog` hoặc `SystemAuditLog`.

---

## 5. Thiết kế frontend

## 5.1 Thêm route admin settings

### File cần sửa
- `scam-detection-chat/src/App.tsx`

Thêm route:

```tsx
<Route path="/admin/settings" element={<AdminSettingsPage />} />
```

## 5.2 Thêm link sidebar admin

### File cần sửa
- `scam-detection-chat/src/layouts/AdminLayout.tsx`

Thêm mục:

```tsx
<NavLink to="/admin/settings">Cấu hình AI</NavLink>
```

---

## 5.3 Tạo page mới

### File mới
- `scam-detection-chat/src/pages/admin/AdminSettingsPage.tsx`

### Nội dung UI tối thiểu

#### Khu vực 1: trạng thái hiện tại
Hiển thị:
- Gemini configured hay chưa
- masked key hiện tại
- source: DB hay env
- thời điểm cập nhật gần nhất

#### Khu vực 2: nhập key mới
Form gồm:
- input password/text cho key mới
- nút `Kiểm tra key`
- nút `Lưu cấu hình`

#### Khu vực 3: thông báo áp dụng
Trong phase 1, hiển thị rõ:
- `Cấu hình đã lưu. Cần restart backend để áp dụng hoàn toàn.`

---

## 5.4 Frontend API client

### File cần sửa
- `scam-detection-chat/src/services/api.ts`

Thêm hàm:
- `getAdminAiSettings()`
- `testAdminGeminiApiKey(apiKey: string)`
- `updateAdminGeminiApiKey(apiKey: string, applyImmediately = false)`

Ví dụ:

```ts
export async function getAdminAiSettings() {
  return apiFetch('/api/admin/settings/ai');
}

export async function testAdminGeminiApiKey(apiKey: string) {
  return apiFetch('/api/admin/settings/ai/test', {
    method: 'POST',
    body: JSON.stringify({ apiKey }),
  });
}

export async function updateAdminGeminiApiKey(apiKey: string, applyImmediately = false) {
  return apiFetch('/api/admin/settings/ai', {
    method: 'PATCH',
    body: JSON.stringify({ apiKey, applyImmediately }),
  });
}
```

---

## 5.5 UX/Bảo mật frontend

### Bắt buộc
- không hiển thị full key sau khi lưu
- không prefill input bằng key cũ
- input nên kiểu password
- clear input sau khi lưu thành công
- hiện warning trước khi lưu

### Gợi ý
- có nút show/hide cho input key mới
- có badge `DB override active` hoặc `Using env fallback`

---

## 6. Phase 1 runtime behavior

## 6.1 Cách hoạt động
Sau khi admin cập nhật key:
- key được test
- encrypt
- lưu DB
- UI báo thành công
- backend hiện tại **chưa tự rebuild toàn bộ runtime clients**

Vì vậy response nên trả:

```json
{
  "updated": true,
  "restartRequired": true,
  "message": "Gemini API key saved successfully. Restart backend to fully apply runtime clients."
}
```

## 6.2 Vì sao restart vẫn cần ở phase 1
Vì hiện tại:
- `GeminiService` tạo client trong constructor: `backend/src/services/gemini.service.ts:331`
- `EmbeddingService` cũng làm tương tự: `backend/src/services/embedding.service.ts:76`

Nên key mới chưa chắc tự áp dụng ngay cho mọi instance đang sống.

---

## 7. Phase 2: runtime reload không cần restart

## 7.1 Mục tiêu
- cập nhật key xong áp dụng ngay
- không restart backend

## 7.2 Refactor cần làm

### `GeminiService`
Thay vì giữ `client` cố định từ constructor:
- thêm `getClient()`
- đọc current key từ `SettingsService`
- nếu key thay đổi thì rebuild client cache

### `EmbeddingService`
Làm tương tự như `GeminiService`

### Có thể thêm provider abstraction
Ví dụ:
- `AiRuntimeConfigProvider`
- `SecretSettingsProvider`

---

## 8. Trình tự triển khai khuyến nghị

## Bước 1
Backend schema + migration:
- thêm `SystemSetting`
- thêm `SETTINGS_ENCRYPTION_KEY`
- thêm utility encrypt/decrypt

## Bước 2
Backend settings module:
- repository
- service
- validation
- controller
- routes
- mount vào app

## Bước 3
Frontend admin settings:
- route mới
- sidebar link
- API client functions
- page UI

## Bước 4
Test end-to-end phase 1:
- test GET settings
- test POST test key
- test PATCH update key
- test masking
- test admin auth
- test restart flow

## Bước 5
Phase 2 refactor runtime reload

---

## 9. Test cases bắt buộc

## 9.1 Backend unit/integration

### Authz
- non-admin gọi settings API -> `403`
- unauthenticated -> `401`

### Validation
- key rỗng -> `400`
- body sai schema -> `400`

### Functional
- test valid key -> `valid = true`
- test invalid key -> `valid = false`
- update key thành công -> DB lưu encrypted value
- `GET settings` không bao giờ trả raw key
- fallback source env khi DB chưa có key

## 9.2 Frontend
- admin vào được `/admin/settings`
- user thường không vào được
- test key hiển thị kết quả đúng
- lưu key xong hiện thông báo restart required
- raw key không bị hiển thị lại sau khi lưu

---

## 10. Quyết định thiết kế khuyến nghị cho project này

### Khuyến nghị chính
1. dùng DB làm nơi lưu runtime secret
2. encrypt secret trong DB
3. dùng route `/api/admin/settings/ai`
4. phase 1 yêu cầu restart backend
5. phase 2 mới thêm runtime reload

### Không khuyến nghị
- ghi file `.env` từ UI
- lưu raw key trong DB
- trả full key về frontend
- cố nhồi runtime reload vào phase 1 nếu chưa refactor service layer

---

## 11. Mapping thay đổi theo file

## Backend
- `backend/prisma/schema.prisma`
- `backend/src/config/env.ts`
- `backend/src/app.ts`
- `backend/src/utils/secret-crypto.ts` (new)
- `backend/src/modules/settings/settings.routes.ts` (new)
- `backend/src/modules/settings/settings.controller.ts` (new)
- `backend/src/modules/settings/settings.service.ts` (new)
- `backend/src/modules/settings/settings.repository.ts` (new)
- `backend/src/modules/settings/settings.validation.ts` (new)

## Frontend
- `scam-detection-chat/src/App.tsx`
- `scam-detection-chat/src/layouts/AdminLayout.tsx`
- `scam-detection-chat/src/services/api.ts`
- `scam-detection-chat/src/pages/admin/AdminSettingsPage.tsx` (new)

---

## 12. Kết luận cuối

Đối với project hiện tại, đường triển khai hợp lý nhất là:

- **làm phase 1 trước** để có admin UI + backend settings API + secret storage an toàn
- chấp nhận `restartRequired`
- sau đó mới làm **phase 2** để refactor runtime clients sang cơ chế reload động

Đây là hướng có rủi ro thấp nhất, phù hợp với codebase hiện tại và vẫn đảm bảo an toàn hơn rất nhiều so với việc sửa `.env` trực tiếp từ giao diện admin.
