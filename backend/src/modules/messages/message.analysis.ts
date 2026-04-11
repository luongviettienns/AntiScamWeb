type AnalysisMode = "PROMPT_ONLY" | "RAG" | "RAG_CONTEXT" | "RESEARCH";
type RiskLevel = "LOW" | "MEDIUM" | "HIGH";

export type AnalysisOutput = {
  summary: string;
  riskLevel: RiskLevel;
  riskScore: number;
  analysisConfidence?: number;
  confidenceNote: string;
  userExplanation?: string;
  internalExplanation?: string;
  suspiciousSigns: string[];
  evidence: Array<Record<string, string | number | boolean | null>>;
  recommendations: string[];
  followUpQuestions: string[];
  assistantContent: string;
  activeTopic: string | null;
};

const highRiskPatterns = [
  { keyword: "chuyen tien", sign: "Yêu cầu chuyển tiền trước", topic: "advance_payment_scam" },
  { keyword: "otp", sign: "Yêu cầu cung cấp OTP", topic: "otp_theft" },
  { keyword: "xac minh tai khoan", sign: "Giả mạo xác minh tài khoản", topic: "bank_impersonation" },
  { keyword: "dang nhap", sign: "Dụ dỗ đăng nhập tài khoản", topic: "credential_phishing" },
  { keyword: "trung thuong", sign: "Lừa đảo trúng thưởng", topic: "prize_scam" },
];

const mediumRiskPatterns = [
  { keyword: "link", sign: "Chứa liên kết cần kiểm tra" },
  { keyword: "qua tang", sign: "Nội dung hứa hẹn quà tặng hoặc ưu đãi" },
  { keyword: "khuyen mai", sign: "Có dấu hiệu mời chào quá mức" },
  { keyword: "nhan vao", sign: "Có chỉ dẫn thao tác gấp" },
];

const conversationalPatterns = [
  "chao",
  "xin chao",
  "hello",
  "hi",
  "cam on",
  "cảm ơn",
  "tam biet",
  "tạm biệt",
  "ban oi",
  "bạn ơi",
];

const newsRumorPatterns = [
  "bom",
  "đánh bom",
  "danh bom",
  "tấn công",
  "tan cong",
  "xung đột",
  "xung dot",
  "chiến tranh",
  "chien tranh",
  "giá vàng",
  "gia vang",
  "giá dầu",
  "gia dau",
  "vàng",
  "vang",
  "dầu",
  "dau",
  "thị trường",
  "thi truong",
  "cổ phiếu",
  "co phieu",
  "chứng khoán",
  "chung khoan",
  "usd",
  "oil",
  "tin đồn",
  "tin don",
  "rò rỉ",
  "ro ri",
  "mới nhất",
  "moi nhat",
  "hôm nay",
  "hom nay",
  "vừa",
  "vua",
  "tăng",
  "tang",
  "giảm",
  "giam",
];

const scamCheckIntentMarkers = [
  "lua dao",
  "lừa đảo",
  "co lua dao khong",
  "có lừa đảo không",
  "co phai lua dao khong",
  "phai lua dao khong",
  "co an toan khong",
  "an toan khong",
  "co uy tin khong",
  "uy tin khong",
  "nguy hiem khong",
  "kiem tra",
  "kiểm tra",
  "xac minh",
  "xác minh",
  "so dien thoai",
  "số điện thoại",
  "sdt",
  "stk",
  "tai khoan",
  "tài khoản",
  "chuyen tien",
  "chuyển tiền",
  "otp",
  "ma otp",
  "mã otp",
  "link",
  "duong link",
  "đường link",
  "website",
  "url",
];

function normalizeText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function isLikelySmallTalk(content: string) {
  const normalized = normalizeText(content);
  const wordCount = normalized.split(/\s+/).filter(Boolean).length;
  const hasRiskKeyword =
    highRiskPatterns.some((pattern) => normalized.includes(pattern.keyword)) ||
    mediumRiskPatterns.some((pattern) => normalized.includes(pattern.keyword)) ||
    scamCheckIntentMarkers.some((marker) => normalized.includes(marker)) ||
    /https?:\/\/|www\./i.test(content);

  if (hasRiskKeyword) {
    return false;
  }

  return conversationalPatterns.some((pattern) => normalized.includes(pattern)) || wordCount <= 4;
}

export function isNewsSensitiveRumorPrompt(content: string) {
  const normalized = normalizeText(content);
  return newsRumorPatterns.some((pattern) => normalized.includes(normalizeText(pattern)));
}

export function analyzeMessageContent(content: string, mode: AnalysisMode): AnalysisOutput {
  const normalized = normalizeText(content);
  const suspiciousSigns: string[] = [];
  const recommendations = ["Không cung cấp thông tin nhạy cảm nếu chưa xác minh rõ danh tính bên kia."];
  const followUpQuestions: string[] = [];
  let riskLevel: RiskLevel = "LOW";
  let riskScore = 6;
  let activeTopic: string | null = null;
  const isConversational = isLikelySmallTalk(content);

  for (const pattern of highRiskPatterns) {
    if (normalized.includes(pattern.keyword)) {
      riskLevel = "HIGH";
      riskScore = Math.max(riskScore, 88);
      suspiciousSigns.push(pattern.sign);
      activeTopic = pattern.topic;
    }
  }

  if (riskLevel !== "HIGH") {
    for (const pattern of mediumRiskPatterns) {
      if (normalized.includes(pattern.keyword)) {
        riskLevel = "MEDIUM";
        riskScore = Math.max(riskScore, 64);
        suspiciousSigns.push(pattern.sign);
      }
    }
  }

  if (/https?:\/\/|www\./i.test(content)) {
    riskLevel = riskLevel === "HIGH" ? "HIGH" : "MEDIUM";
    riskScore = Math.max(riskScore, 72);
    suspiciousSigns.push("Nội dung có chứa liên kết bên ngoài");
    recommendations.push("Không mở liên kết lạ và không đăng nhập tài khoản qua link gửi trong tin nhắn.");
  }

  if (riskLevel === "HIGH") {
    recommendations.push("Không chuyển tiền và giữ lại bằng chứng hội thoại, ảnh chụp màn hình hoặc số tài khoản liên quan.");
    followUpQuestions.push("Bạn đã chuyển tiền hoặc cung cấp mã OTP, mật khẩu, hay thông tin cá nhân nào chưa?");
  } else if (riskLevel === "MEDIUM") {
    recommendations.push("Hãy xác minh danh tính người gửi qua kênh chính thức trước khi làm theo hướng dẫn.");
    followUpQuestions.push("Tin nhắn này có kèm link, số tài khoản, số điện thoại, hay yêu cầu thao tác gấp không?");
  } else {
    recommendations.push("Nếu có thêm link, số điện thoại, ảnh chụp màn hình hoặc yêu cầu chuyển tiền, hãy gửi tiếp để mình phân tích kỹ hơn.");
  }

  let summary =
    riskLevel === "HIGH"
      ? "Nội dung có dấu hiệu lừa đảo khá rõ và cần cảnh giác ở mức cao."
      : riskLevel === "MEDIUM"
        ? "Nội dung có một số dấu hiệu đáng ngờ, nên xác minh thêm trước khi tương tác."
        : "Hiện chưa thấy dấu hiệu lừa đảo rõ ràng trong nội dung bạn gửi.";

  if (isConversational && riskLevel === "LOW") {
    summary = "Đây có vẻ là câu giao tiếp thông thường, chưa có dấu hiệu rủi ro cần cảnh báo.";
    recommendations[0] = "Bạn có thể trò chuyện bình thường với mình; nếu muốn kiểm tra một tin nhắn, đường link hay tình huống đáng ngờ, cứ gửi tiếp.";
    if (recommendations.length > 1) {
      recommendations.splice(1);
    }
    followUpQuestions.push("Bạn muốn mình hỗ trợ phân tích tin nhắn, đường link hay tình huống nào cụ thể không?");
  }

  const confidenceNote =
    riskLevel === "LOW"
      ? "Mức độ chắc chắn cao rằng nội dung hiện tại chưa có dấu hiệu lừa đảo rõ ràng."
      : mode === "PROMPT_ONLY"
        ? "Kết quả hiện tại được tạo từ lớp phân tích nội bộ khi chưa cần gọi mô hình sinh."
        : "Kết quả hiện tại được tạo từ lớp phân tích nội bộ dự phòng khi truy hồi hoặc mô hình chưa sẵn sàng.";

  const assistantContent = [summary, ...recommendations, ...followUpQuestions.slice(0, 1)].join(" ");

  return {
    summary,
    riskLevel,
    riskScore,
    confidenceNote,
    suspiciousSigns: riskLevel === "LOW" ? [] : suspiciousSigns,
    evidence: [],
    recommendations,
    followUpQuestions,
    assistantContent,
    activeTopic,
  };
}
