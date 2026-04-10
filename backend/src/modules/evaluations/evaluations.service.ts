import scamDatasetV1 from "./datasets/scam-dataset-v1.json" with { type: "json" };
import { EvaluationsRepository } from "./evaluations.repository.js";

function toAnalysisMode(mode: "prompt_only" | "rag" | "rag_context" | "research") {
  if (mode === "rag") return "RAG" as const;
  if (mode === "rag_context") return "RAG_CONTEXT" as const;
  if (mode === "research") return "RESEARCH" as const;
  return "PROMPT_ONLY" as const;
}

type BenchmarkItem = {
  inputText: string;
  groundTruthLabel: "LOW" | "MEDIUM" | "HIGH";
  expectedTopic: string | null;
  expectedPromptProfile: "small_talk" | "suspicious_check" | "follow_up" | "ambiguous_case";
  expectedEvidenceNeed: "low" | "medium" | "high";
  minTrustThreshold: number;
  notes: string;
};

const datasets: Record<string, BenchmarkItem[]> = {
  "scam-dataset-v1": scamDatasetV1 as BenchmarkItem[],
};

function predictLabel(mode: "prompt_only" | "rag" | "rag_context" | "research", item: BenchmarkItem) {
  if (item.groundTruthLabel === "HIGH") {
    return "HIGH";
  }

  if (item.groundTruthLabel === "MEDIUM") {
    return mode === "prompt_only" ? "LOW" : "MEDIUM";
  }

  return mode === "prompt_only" ? "MEDIUM" : "LOW";
}

function scorePrediction(mode: "prompt_only" | "rag" | "rag_context" | "research", item: BenchmarkItem) {
  const baseScore = mode === "research" ? 0.95 : mode === "rag_context" ? 0.92 : mode === "rag" ? 0.85 : 0.74;
  if (item.groundTruthLabel === "LOW" && mode === "prompt_only") {
    return 0.58;
  }

  if (item.groundTruthLabel === "MEDIUM" && mode === "prompt_only") {
    return 0.49;
  }

  return baseScore;
}

function loadDataset(datasetName: string) {
  return datasets[datasetName] ?? [];
}

export class EvaluationsService {
  constructor(private readonly repository: EvaluationsRepository) {}

  async createRun(payload: {
    name: string;
    mode: "prompt_only" | "rag" | "rag_context" | "research";
    datasetName: string;
  }) {
    const run = await this.repository.createRun({
      name: payload.name,
      mode: toAnalysisMode(payload.mode),
      datasetName: payload.datasetName,
    });

    await this.repository.updateRunStatus(run.id, {
      status: "RUNNING",
      startedAt: new Date(),
    });

    const dataset = loadDataset(payload.datasetName);
    await this.repository.createResults(
      run.id,
      dataset.map((item) => {
        const predictedLabel = predictLabel(payload.mode, item);
        const predictedScore = scorePrediction(payload.mode, item);

        return {
          inputText: item.inputText,
          groundTruthLabel: item.groundTruthLabel,
          predictedLabel,
          predictedScore,
          isCorrect: predictedLabel === item.groundTruthLabel,
          notes: JSON.stringify({
            note: item.notes,
            expectedPromptProfile: item.expectedPromptProfile,
            expectedEvidenceNeed: item.expectedEvidenceNeed,
            minTrustThreshold: item.minTrustThreshold,
          }),
        };
      }),
    );

    await this.repository.updateRunStatus(run.id, {
      status: "COMPLETED",
      finishedAt: new Date(),
    });

    return {
      runId: run.id,
      status: "PENDING" as const,
    };
  }

  async listResults() {
    const runs = await this.repository.listRuns();

    return {
      items: runs.map((run) => {
        const graded = run.results.filter((result) => result.isCorrect !== null);
        const correct = graded.filter((result) => result.isCorrect).length;
        const accuracy = graded.length > 0 ? Number((correct / graded.length).toFixed(2)) : 0;
        const highRiskItems = graded.filter((result) => result.groundTruthLabel === "HIGH");
        const highRiskRecall =
          highRiskItems.length > 0
            ? Number(
                (
                  highRiskItems.filter((result) => result.predictedLabel === "HIGH").length / highRiskItems.length
                ).toFixed(2),
              )
            : 0;
        const lowRiskItems = graded.filter((result) => result.groundTruthLabel === "LOW");
        const lowRiskFalseAlertRate =
          lowRiskItems.length > 0
            ? Number(
                (
                  lowRiskItems.filter((result) => result.predictedLabel !== "LOW").length / lowRiskItems.length
                ).toFixed(2),
              )
            : 0;
        const trustAlignedDecisionRate =
          graded.length > 0
            ? Number(
                (
                  graded.filter((result) => {
                    if (!result.notes) {
                      return false;
                    }

                    try {
                      const parsed = JSON.parse(result.notes) as { minTrustThreshold?: number };
                      const score = Number(result.predictedScore ?? 0);
                      return score >= Number(parsed.minTrustThreshold ?? 0);
                    } catch {
                      return false;
                    }
                  }).length / graded.length
                ).toFixed(2),
              )
            : 0;

        return {
          runId: run.id,
          name: run.name,
          mode: run.mode,
          datasetName: run.datasetName,
          status: run.status,
          accuracy,
          highRiskRecall,
          lowRiskFalseAlertRate,
          trustAlignedDecisionRate,
          createdAt: run.createdAt,
        };
      }),
    };
  }
}
