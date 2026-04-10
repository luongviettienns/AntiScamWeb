# Chatbot Backend API Contracts

## 1. Response envelope
Mọi endpoint nên trả về envelope thống nhất:

```json
{
  "success": true,
  "data": {},
  "meta": {},
  "error": null
}
```

Khi có lỗi:

```json
{
  "success": false,
  "data": null,
  "meta": {},
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request body",
    "details": []
  }
}
```

## 2. Auth

### `POST /api/auth/register`
Request:
```json
{
  "name": "Nguyen Van A",
  "email": "a@example.com",
  "password": "StrongPass123!"
}
```

Response:
```json
{
  "success": true,
  "data": {
    "user": {
      "id": "user_001",
      "name": "Nguyen Van A",
      "email": "a@example.com",
      "role": "USER"
    },
    "tokens": {
      "accessToken": "jwt-access-token",
      "refreshToken": "refresh-token"
    }
  }
}
```

### `POST /api/auth/login`
Request:
```json
{
  "email": "a@example.com",
  "password": "StrongPass123!"
}
```

Response:
```json
{
  "success": true,
  "data": {
    "user": {
      "id": "user_001",
      "name": "Nguyen Van A",
      "email": "a@example.com",
      "role": "USER"
    },
    "tokens": {
      "accessToken": "jwt-access-token",
      "refreshToken": "refresh-token"
    }
  }
}
```

### `GET /api/auth/me`
Response:
```json
{
  "success": true,
  "data": {
    "id": "user_001",
    "name": "Nguyen Van A",
    "email": "a@example.com",
    "role": "USER",
    "status": "ACTIVE"
  }
}
```

## 3. Conversations

### `POST /api/conversations`
Request:
```json
{
  "title": "Kiểm tra tin nhắn nghi lừa đảo"
}
```

Response:
```json
{
  "success": true,
  "data": {
    "id": "conv_001",
    "title": "Kiểm tra tin nhắn nghi lừa đảo",
    "summary": null,
    "lastRiskLevel": null,
    "lastRiskScore": null,
    "createdAt": "2026-04-02T22:00:00.000Z"
  }
}
```

### `GET /api/conversations`
Response:
```json
{
  "success": true,
  "data": {
    "items": [
      {
        "id": "conv_001",
        "title": "Kiểm tra tin nhắn nghi lừa đảo",
        "summary": "Hội thoại đang xoay quanh nghi vấn chuyển tiền đặt cọc.",
        "lastRiskLevel": "HIGH",
        "lastRiskScore": 89,
        "lastMessageAt": "2026-04-02T22:05:00.000Z",
        "updatedAt": "2026-04-02T22:05:10.000Z"
      }
    ],
    "pagination": {
      "cursor": null,
      "hasMore": false
    }
  }
}
```

### `GET /api/conversations/:id`
Response:
```json
{
  "success": true,
  "data": {
    "id": "conv_001",
    "title": "Kiểm tra tin nhắn nghi lừa đảo",
    "summary": "Hội thoại đang xoay quanh nghi vấn chuyển tiền đặt cọc.",
    "activeTopic": "advance_payment_scam",
    "lastRiskLevel": "HIGH",
    "lastRiskScore": 89,
    "createdAt": "2026-04-02T22:00:00.000Z",
    "updatedAt": "2026-04-02T22:05:10.000Z"
  }
}
```

### `PATCH /api/conversations/:id`
Request:
```json
{
  "title": "Kiểm tra link ngân hàng giả"
}
```

### `DELETE /api/conversations/:id`
Response:
```json
{
  "success": true,
  "data": {
    "id": "conv_001",
    "deleted": true
  }
}
```

## 4. Messages

### `POST /api/conversations/:id/messages`
Request:
```json
{
  "content": "Họ bảo tôi chuyển khoản trước để giữ chỗ nhận quà",
  "mode": "research",
  "attachments": []
}
```

`mode` hiện hỗ trợ:
- `prompt_only`
- `rag`
- `rag_context`
- `research`

Response:
```json
{
  "success": true,
  "data": {
    "messageId": "msg_101",
    "assistantMessageId": "msg_102",
    "analysisId": "analysis_001",
    "analysis": {
      "summary": "Tình huống có dấu hiệu yêu cầu chuyển tiền trước để nhận lợi ích không rõ ràng.",
      "riskLevel": "HIGH",
      "riskScore": 89,
      "confidenceNote": "Mức cảnh báo cao nhưng vẫn cần xác minh thêm danh tính người gửi và bằng chứng giao dịch.",
      "suspiciousSigns": [
        "Yêu cầu chuyển tiền trước",
        "Tạo lý do nhận quà hoặc giữ chỗ",
        "Có dấu hiệu thúc ép hành động nhanh"
      ],
      "evidence": [
        {
          "documentId": "doc_001",
          "chunkId": "chunk_004",
          "title": "Cảnh báo chuyển tiền đặt cọc giả mạo",
          "snippet": "Không chuyển tiền trước cho các lời hứa nhận quà hoặc ưu đãi chưa xác minh.",
          "sourceType": "OFFICIAL",
          "trustScore": 0.95
        }
      ],
      "recommendations": [
        "Không chuyển tiền",
        "Xác minh danh tính người gửi",
        "Giữ lại bằng chứng hội thoại"
      ],
      "followUpQuestions": [
        "Bạn đã chuyển tiền chưa?"
      ]
    },
    "usage": {
      "retrievalCount": 3,
      "model": "gemini-3-flash-preview",
      "latencyMs": 1840,
      "grounding": {
        "used": true,
        "provider": "serper",
        "searchQueries": [
          "xac minh giao dich bat thuong"
        ],
        "sources": [
          {
            "title": "Cảnh báo giả mạo ngân hàng",
            "sourceName": "sbv.gov.vn",
            "sourceUrl": "https://www.sbv.gov.vn/canh-bao",
            "excerpt": "Nguồn được grounding từ truy vấn Serper.",
            "trustScore": 0.92,
            "sourceType": "OFFICIAL",
            "searchQuery": "xac minh giao dich bat thuong",
            "grounded": true
          }
        ]
      }
    }
  }
}
```

### `GET /api/conversations/:id/messages`
Response:
```json
{
  "success": true,
  "data": {
    "items": [
      {
        "id": "msg_101",
        "senderType": "USER",
        "content": "Họ bảo tôi chuyển khoản trước để giữ chỗ nhận quà",
        "createdAt": "2026-04-02T22:01:00.000Z"
      },
      {
        "id": "msg_102",
        "senderType": "ASSISTANT",
        "content": "Tình huống này có mức rủi ro cao...",
        "analysis": {
          "summary": "Tình huống có dấu hiệu yêu cầu chuyển tiền trước và cần dừng thao tác ngay.",
          "riskLevel": "HIGH",
          "riskScore": 89,
          "confidenceNote": "Đã đối chiếu thêm nguồn web đáng tin cậy.",
          "suspiciousSigns": [
            "Yêu cầu chuyển tiền trước"
          ],
          "evidence": [
            {
              "title": "Cảnh báo giả mạo ngân hàng",
              "sourceName": "sbv.gov.vn",
              "sourceUrl": "https://www.sbv.gov.vn/canh-bao",
              "excerpt": "Nguồn được grounding từ truy vấn Serper.",
              "trustScore": 0.92,
              "sourceType": "OFFICIAL",
              "searchQuery": "xac minh giao dich bat thuong",
              "grounded": true
            }
          ],
          "recommendations": [
            "Không chuyển tiền"
          ],
          "followUpQuestions": [
            "Bạn đã chuyển tiền chưa?"
          ]
        },
        "usage": {
          "retrievalCount": 3,
          "model": "gemini-3-flash-preview",
          "latencyMs": 1840,
          "grounding": {
            "used": true,
            "provider": "serper",
            "searchQueries": [
              "xac minh giao dich bat thuong"
            ],
            "sources": [
              {
                "title": "Cảnh báo giả mạo ngân hàng",
                "sourceName": "sbv.gov.vn",
                "sourceUrl": "https://www.sbv.gov.vn/canh-bao",
                "excerpt": "Nguồn được grounding từ truy vấn Serper.",
                "trustScore": 0.92,
                "sourceType": "OFFICIAL",
                "searchQuery": "xac minh giao dich bat thuong",
                "grounded": true
              }
            ]
          }
        },
        "createdAt": "2026-04-02T22:01:04.000Z"
      }
    ],
    "pagination": {
      "cursor": null,
      "hasMore": false
    }
  }
}
```

## 5. Analysis

### `POST /api/analysis/preview`
Mục tiêu: debug prompt và output trước khi persist.

Request:
```json
{
  "content": "Tôi nhận được link xác minh tài khoản ngân hàng",
  "mode": "research",
  "conversationId": "conv_001"
}
```

Response:
```json
{
  "success": true,
  "data": {
    "promptPreview": {
      "mode": "RESEARCH",
      "profile": {
        "interactionType": "suspicious_check",
        "riskPosture": "urgent",
        "evidencePolicy": "normal",
        "responseDepth": "detailed"
      },
      "adaptationReasons": [
        "Using research mode, so prompt can use deeper context and richer explanations."
      ],
      "conversationSummary": null,
      "activeTopic": null,
      "recentMessages": [],
      "evidence": []
    },
    "analysis": {
      "summary": "Có dấu hiệu giả mạo ngân hàng để lừa nhập thông tin.",
      "riskLevel": "HIGH",
      "riskScore": 92,
      "confidenceNote": "Kết luận này dựa trên pattern phổ biến và evidence truy hồi được.",
      "trustAssessment": {
        "evidenceStrength": "strong",
        "analysisTrustScore": 0.91,
        "trustExplanation": "Evidence trust is high, so the analysis can give clearer safety guidance."
      },
      "fallbackReason": null,
      "suspiciousSigns": [],
      "evidence": [],
      "recommendations": [],
      "followUpQuestions": []
    },
    "usage": {
      "retrievalCount": 1,
      "model": "gemini-3-flash-preview",
      "latencyMs": 1200,
      "grounding": {
        "used": true,
        "provider": "serper",
        "searchQueries": [
          "canh bao gia mao ngan hang"
        ],
        "sources": [
          {
            "title": "Cảnh báo giả mạo ngân hàng",
            "sourceName": "sbv.gov.vn",
            "sourceUrl": "https://www.sbv.gov.vn/canh-bao",
            "excerpt": "Nguồn được grounding từ truy vấn: canh bao gia mao ngan hang",
            "trustScore": 0.92,
            "sourceType": "OFFICIAL",
            "searchQuery": "canh bao gia mao ngan hang",
            "grounded": true
          }
        ]
      }
    }
  }
}
```

## 6. Retrieval

### `POST /api/retrieval/search`
Request:
```json
{
  "query": "xác minh tài khoản ngân hàng qua link",
  "topK": 5,
  "filters": {
    "sourceTypes": ["OFFICIAL", "NEWS"],
    "categories": ["bank_impersonation"]
  }
}
```

Response:
```json
{
  "success": true,
  "data": [
    {
      "documentId": "doc_010",
      "chunkId": "chunk_010_02",
      "title": "Cảnh báo giả mạo ngân hàng",
      "semanticScore": 0.91,
      "finalScore": 0.93,
      "snippet": "Người dùng không nên đăng nhập qua liên kết lạ tự xưng xác minh tài khoản.",
      "sourceType": "OFFICIAL",
      "trustScore": 0.98
    }
  ]
}
```

## 7. Knowledge

### `POST /api/knowledge`
Request:
```json
{
  "title": "Cảnh báo giả mạo ngân hàng yêu cầu xác minh tài khoản",
  "sourceType": "OFFICIAL",
  "sourceName": "Ngân hàng A",
  "sourceUrl": "https://example.com/warning",
  "category": "bank_impersonation",
  "content": "Nội dung cảnh báo...",
  "trustScore": 0.95,
  "language": "vi",
  "publishedAt": "2026-03-10T00:00:00.000Z"
}
```

Response:
```json
{
  "success": true,
  "data": {
    "id": "doc_001",
    "title": "Cảnh báo giả mạo ngân hàng yêu cầu xác minh tài khoản",
    "status": "ACTIVE",
    "chunkCount": 4,
    "createdAt": "2026-04-02T22:10:00.000Z"
  }
}
```

### `GET /api/knowledge`
### `GET /api/knowledge/:id`
### `PATCH /api/knowledge/:id`
### `DELETE /api/knowledge/:id`
### `POST /api/knowledge/:id/reindex`

Các endpoint này nên giữ contract nhất quán theo cùng response envelope, trong đó:
- `GET /api/knowledge` trả danh sách phân trang
- `GET /api/knowledge/:id` trả chi tiết document và thống kê chunk
- `PATCH /api/knowledge/:id` cho phép cập nhật metadata
- `DELETE /api/knowledge/:id` thực hiện soft delete hoặc archive
- `POST /api/knowledge/:id/reindex` khởi động lại chunking và embedding

## 8. Evaluation

### `POST /api/evaluations/run`
Request:
```json
{
  "name": "benchmark-rag-context-v1",
  "mode": "rag_context",
  "datasetName": "scam-dataset-v1"
}
```

Response:
```json
{
  "success": true,
  "data": {
    "runId": "run_001",
    "status": "PENDING"
  }
}
```

### `GET /api/evaluations/results`
Response:
```json
{
  "success": true,
  "data": {
    "items": [
      {
        "runId": "run_001",
        "name": "benchmark-rag-context-v1",
        "mode": "RAG_CONTEXT",
        "datasetName": "scam-dataset-v1",
        "status": "COMPLETED",
        "accuracy": 0.86,
        "createdAt": "2026-04-02T22:15:00.000Z"
      }
    ]
  }
}
```

### `GET /api/metrics/summary`
Response:
```json
{
  "success": true,
  "data": {
    "conversationCount": 120,
    "messageCount": 1860,
    "analysisCount": 930,
    "avgLatencyMs": 1725,
    "avgRiskScore": 64.4
  }
}
```

## 9. Admin

### `GET /api/admin/stats`
Response:
```json
{
  "success": true,
  "data": {
    "users": 240,
    "conversations": 120,
    "messages": 1860,
    "knowledgeDocuments": 340,
    "failedAnalyses24h": 3
  }
}
```

## 10. Error codes nên chuẩn hóa
- `VALIDATION_ERROR`
- `UNAUTHORIZED`
- `FORBIDDEN`
- `NOT_FOUND`
- `CONFLICT`
- `RATE_LIMITED`
- `AI_PROVIDER_ERROR`
- `RETRIEVAL_ERROR`
- `INTERNAL_SERVER_ERROR`

## 11. Ghi chú current-state
- Runtime hiện tại mới implement trực tiếp các endpoint:
  - `POST /api/conversations`
  - `GET /api/conversations`
  - `GET /api/conversations/:id`
  - `POST /api/conversations/:id/messages`
  - `GET /api/conversations/:id/messages`
- Các endpoint `auth`, `analysis`, `retrieval`, `knowledge`, `evaluation`, `admin` trong tài liệu này vẫn là target contracts cho các phase tiếp theo.
