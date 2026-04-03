import { prisma } from "../../config/prisma.js";

export class MetricsRepository {
  async getSummary() {
    const [conversationCount, messageCount, analysisCount, analyses] = await Promise.all([
      prisma.conversation.count({
        where: { deletedAt: null },
      }),
      prisma.message.count(),
      prisma.analysisResult.count(),
      prisma.analysisResult.findMany({
        select: {
          latencyMs: true,
          riskScore: true,
        },
      }),
    ]);

    const latencyValues = analyses.map((item) => item.latencyMs).filter((value): value is number => typeof value === "number");
    const riskValues = analyses.map((item) => item.riskScore);

    const avgLatencyMs =
      latencyValues.length > 0 ? Number((latencyValues.reduce((sum, value) => sum + value, 0) / latencyValues.length).toFixed(1)) : 0;
    const avgRiskScore =
      riskValues.length > 0 ? Number((riskValues.reduce((sum, value) => sum + value, 0) / riskValues.length).toFixed(1)) : 0;

    return {
      conversationCount,
      messageCount,
      analysisCount,
      avgLatencyMs,
      avgRiskScore,
    };
  }
}
