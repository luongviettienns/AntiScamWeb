import { logger } from "../../config/logger.js";
import { KnowledgeRepository } from "../knowledge/knowledge.repository.js";
import { ScamReportRepository } from "./scam-report.repository.js";

type ApprovedPhoneRecord = NonNullable<Awaited<ReturnType<ScamReportRepository["findApprovedPhoneById"]>>>;
type ApprovedReportRecord = Awaited<ReturnType<ScamReportRepository["listRecentApprovedReportsByNormalizedPhone"]>>[number];

type SyncResult = {
  approvedPhoneId: string;
  knowledgeDocumentId: string;
  created: boolean;
  chunkCount: number;
  approvedReportCount: number;
};

function formatDate(value: Date | null | undefined) {
  if (!value) {
    return "Chưa rõ";
  }

  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(value);
}

function compactText(value: string | null | undefined) {
  return value?.replace(/\s+/g, " ").trim() || null;
}

function buildAggregateSummary(params: {
  approvedPhone: ApprovedPhoneRecord;
  recentReports: ApprovedReportRecord[];
  approvedReportCount: number;
}) {
  const tactic = compactText(params.approvedPhone.primaryScamTactic) || "Chưa xác định thủ đoạn chính";
  const moderationSummary = compactText(params.approvedPhone.moderationSummary);
  const latestReport = params.recentReports[0];
  const latestDetails = compactText(latestReport?.details);
  const latestReviewNote = compactText(latestReport?.reviewNote);

  const lines = [
    `Số ${params.approvedPhone.displayPhoneNumber} đã có ${params.approvedReportCount} báo cáo được quản trị viên duyệt.`,
    `Thủ đoạn chính ghi nhận: ${tactic}.`,
  ];

  if (moderationSummary) {
    lines.push(`Tóm tắt moderation: ${moderationSummary}`);
  }

  if (latestDetails) {
    lines.push(`Chi tiết nổi bật gần nhất: ${latestDetails}`);
  }

  if (latestReviewNote) {
    lines.push(`Ghi chú duyệt gần nhất: ${latestReviewNote}`);
  }

  return lines.join(" ");
}

function buildCanonicalContent(params: {
  approvedPhone: ApprovedPhoneRecord;
  recentReports: ApprovedReportRecord[];
  approvedReportCount: number;
}) {
  const aggregateSummary = buildAggregateSummary(params);
  const header = [
    `Số điện thoại: ${params.approvedPhone.displayPhoneNumber}`,
    `Số chuẩn hóa: ${params.approvedPhone.normalizedPhone}`,
    "Trạng thái: Đã được quản trị viên duyệt là số có dấu hiệu lừa đảo.",
    `Thủ đoạn chính: ${params.approvedPhone.primaryScamTactic}`,
    `Tổng số báo cáo đã duyệt: ${params.approvedReportCount}`,
    `Tóm tắt tổng hợp: ${aggregateSummary}`,
  ].join("\n");

  const reportSections = params.recentReports.map((report, index) => {
    const reviewedAt = formatDate(report.reviewedAt);
    const details = compactText(report.details) || "Không có mô tả chi tiết.";
    const reviewNote = compactText(report.reviewNote) || "Không có ghi chú duyệt.";
    const reviewer = report.reviewedBy?.name || report.reviewedBy?.email || "Quản trị viên";

    return [
      `Báo cáo gần nhất #${index + 1}`,
      `- Tạo lúc: ${formatDate(report.createdAt)}`,
      `- Duyệt lúc: ${reviewedAt}`,
      `- Thủ đoạn: ${report.scamTactic}`,
      `- Mô tả: ${details}`,
      `- Ghi chú duyệt: ${reviewNote}`,
      `- Người duyệt: ${reviewer}`,
    ].join("\n");
  });

  return [header, ...reportSections].join("\n\n");
}

export class ApprovedPhoneKnowledgeService {
  constructor(
    private readonly scamReportRepository: ScamReportRepository,
    private readonly knowledgeRepository: KnowledgeRepository,
  ) {}

  async syncApprovedPhoneKnowledge(approvedPhoneId: string): Promise<SyncResult> {
    const approvedPhone = await this.scamReportRepository.findApprovedPhoneById(approvedPhoneId);
    if (!approvedPhone) {
      throw new Error(`Approved phone ${approvedPhoneId} not found`);
    }

    const [recentReports, approvedReportCount] = await Promise.all([
      this.scamReportRepository.listRecentApprovedReportsByNormalizedPhone(approvedPhone.normalizedPhone, 3),
      this.scamReportRepository.countApprovedReportsByNormalizedPhone(approvedPhone.normalizedPhone),
    ]);

    const canonicalContent = buildCanonicalContent({
      approvedPhone,
      recentReports,
      approvedReportCount,
    });
    const title = `Báo cáo đã duyệt cho số ${approvedPhone.displayPhoneNumber}`;
    const trustMetadata = {
      sourceType: "INTERNAL" as const,
      trustScore: 0.95,
      verificationStatus: "VERIFIED" as const,
      editorNote: `Đồng bộ từ approved_scam_phones (${approvedPhone.normalizedPhone})`,
      approvedPhoneId: approvedPhone.id,
      normalizedPhone: approvedPhone.normalizedPhone,
      approvedReportCount,
      latestReportId: approvedPhone.latestReportId,
      embeddingVersion: "internal-bow-v1",
    };

    let knowledgeDocumentId = approvedPhone.knowledgeDocumentId;
    let created = false;

    if (!knowledgeDocumentId) {
      const createdDocument = await this.knowledgeRepository.createDocument({
        title,
        sourceType: "INTERNAL",
        sourceName: "Approved scam reports",
        sourceUrl: null,
        category: "approved_scam_phone",
        contentRaw: canonicalContent,
        trustScore: 0.95,
        language: "vi",
        publishedAt: approvedPhone.lastApprovedAt,
      });
      knowledgeDocumentId = createdDocument.id;
      created = true;
      await this.scamReportRepository.updateApprovedPhoneKnowledgeDocument({
        approvedPhoneId,
        knowledgeDocumentId,
      });
    } else {
      await this.knowledgeRepository.updateDocument(knowledgeDocumentId, {
        title,
        sourceType: "INTERNAL",
        sourceName: "Approved scam reports",
        sourceUrl: null,
        category: "approved_scam_phone",
        contentRaw: canonicalContent,
        trustScore: 0.95,
        language: "vi",
        status: "ACTIVE",
        publishedAt: approvedPhone.lastApprovedAt,
      });
    }

    const chunks = canonicalContent
      .replace(/\r/g, "")
      .trim()
      .split(/\n\s*\n/)
      .map((part) => part.trim())
      .filter(Boolean)
      .map((chunk, index) => ({
        chunkIndex: index,
        content: chunk.slice(0, 4000),
        metadata: {
          length: chunk.length,
        },
      }));

    await this.knowledgeRepository.replaceChunks(knowledgeDocumentId, chunks);
    await this.knowledgeRepository.updateChunkMetadata(knowledgeDocumentId, trustMetadata);

    logger.info(
      {
        approvedPhoneId,
        knowledgeDocumentId,
        created,
        chunkCount: chunks.length,
        approvedReportCount,
      },
      "Synced approved scam phone into knowledge store",
    );

    return {
      approvedPhoneId,
      knowledgeDocumentId,
      created,
      chunkCount: chunks.length,
      approvedReportCount,
    };
  }
}
