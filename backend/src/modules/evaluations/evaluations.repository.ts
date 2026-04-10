import { prisma } from "../../config/prisma.js";

export class EvaluationsRepository {
  async createRun(params: {
    name: string;
    mode: "PROMPT_ONLY" | "RAG" | "RAG_CONTEXT" | "RESEARCH";
    datasetName: string;
  }) {
    return prisma.experimentRun.create({
      data: {
        name: params.name,
        mode: params.mode,
        datasetName: params.datasetName,
      },
    });
  }

  async updateRunStatus(
    id: string,
    data: {
      status: "PENDING" | "RUNNING" | "COMPLETED" | "FAILED";
      startedAt?: Date | null;
      finishedAt?: Date | null;
    },
  ) {
    return prisma.experimentRun.update({
      where: { id },
      data,
    });
  }

  async createResults(
    runId: string,
    items: Array<{
      inputText: string;
      groundTruthLabel?: string | null;
      predictedLabel?: string | null;
      predictedScore?: number | null;
      isCorrect?: boolean | null;
      notes?: string | null;
    }>,
  ) {
    if (items.length === 0) {
      return;
    }

    await prisma.experimentResult.createMany({
      data: items.map((item) => ({
        runId,
        inputText: item.inputText,
        groundTruthLabel: item.groundTruthLabel ?? null,
        predictedLabel: item.predictedLabel ?? null,
        predictedScore: item.predictedScore ?? null,
        isCorrect: item.isCorrect ?? null,
        notes: item.notes ?? null,
      })),
    });
  }

  async listRuns() {
    return prisma.experimentRun.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        results: true,
      },
    });
  }
}
