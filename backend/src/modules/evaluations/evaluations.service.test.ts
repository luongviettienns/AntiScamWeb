import test from "node:test";
import assert from "node:assert/strict";
import { EvaluationsService } from "./evaluations.service.js";

test("EvaluationsService uses dataset-backed benchmark items", async () => {
  const capturedResults: Array<{
    inputText: string;
    groundTruthLabel?: string | null;
    predictedLabel?: string | null;
    predictedScore?: number | null;
    isCorrect?: boolean | null;
    notes?: string | null;
  }> = [];

  const service = new EvaluationsService({
    async createRun(params) {
      return {
        id: "run_dataset_001",
        name: params.name,
        mode: params.mode,
        datasetName: params.datasetName,
        status: "PENDING",
        createdAt: new Date("2026-04-03T10:20:00.000Z"),
        startedAt: null,
        finishedAt: null,
      };
    },
    async updateRunStatus(id, data) {
      return {
        id,
        name: "benchmark-rag-context-v1",
        mode: "RAG_CONTEXT",
        datasetName: "scam-dataset-v1",
        status: data.status,
        createdAt: new Date("2026-04-03T10:20:00.000Z"),
        startedAt: data.startedAt ?? null,
        finishedAt: data.finishedAt ?? null,
      };
    },
    async createResults(_runId, items) {
      capturedResults.push(...items);
    },
    async listRuns() {
      return [];
    },
  });

  const result = await service.createRun({
    name: "benchmark-rag-context-v1",
    mode: "rag_context",
    datasetName: "scam-dataset-v1",
  });

  assert.equal(result.runId, "run_dataset_001");
  assert.equal(result.status, "PENDING");
  assert.equal(capturedResults.length, 5);
  assert.equal(capturedResults[0]?.groundTruthLabel, "HIGH");
  assert.equal(capturedResults[3]?.groundTruthLabel, "LOW");
  assert.match(String(capturedResults[0]?.notes), /expectedPromptProfile/);
});
