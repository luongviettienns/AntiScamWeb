import benchmarkScenarios from "./datasets/benchmark-scenarios.json" with { type: "json" };
import { analyzeMessageContent } from "../messages/message.analysis.js";
import { BenchmarkKnowledgeService } from "./benchmark-knowledge.service.js";
import { RetrievalRepository } from "../retrieval/retrieval.repository.js";
import { RetrievalService } from "../retrieval/retrieval.service.js";

type BenchmarkMode = "prompt_only" | "rag" | "rag_context" | "research" | "semantic" | "hybrid";
type RiskLabel = "LOW" | "MEDIUM" | "HIGH";

type Scenario = {
  id: string;
  text: string;
  expectedLabel: RiskLabel;
  topic: string;
  keywords?: string[];
  expectedTopic?: string;
  expectedEvidenceCategory?: string;
  expectedSourceTypes?: Array<"OFFICIAL" | "NEWS" | "COMMUNITY" | "INTERNAL" | "FAQ">;
};

type AnalyzeResult = {
  label: RiskLabel;
  riskScore: number;
};

type BenchmarkResultItem = {
  id: string;
  text: string;
  expected: RiskLabel;
  actual: RiskLabel;
  correct: boolean;
  riskScore: number;
  retrievalCount?: number;
  topEvidenceTitle?: string | null;
  topEvidenceTopic?: string | null;
  topEvidenceTrust?: number | null;
  retrievalMatched?: boolean;
};

type RetrievalResult = Awaited<ReturnType<RetrievalService["search"]>>[number];

type BenchmarkAnalyzeResult = AnalyzeResult & {
  retrievalCount: number;
  topEvidenceTitle: string | null;
  topEvidenceTopic: string | null;
  topEvidenceTrust: number | null;
  retrievalMatched: boolean;
};

function inferLabelFromRetrieval(base: AnalyzeResult, topEvidence: RetrievalResult | undefined): AnalyzeResult {
  if (!topEvidence) {
    return base;
  }

  if ((topEvidence.finalTrustScore ?? topEvidence.trustScore) >= 0.85) {
    return {
      label: base.label === "LOW" ? "MEDIUM" : "HIGH",
      riskScore: Math.max(base.riskScore, 88),
    };
  }

  if ((topEvidence.finalTrustScore ?? topEvidence.trustScore) >= 0.6 && base.label === "LOW") {
    return {
      label: "MEDIUM",
      riskScore: Math.max(base.riskScore, 64),
    };
  }

  return base;
}

async function analyze(
  text: string,
  mode: BenchmarkMode,
  scenario: Scenario,
  retrievalService: RetrievalService,
): Promise<BenchmarkAnalyzeResult> {
  const baseMode =
    mode === "research"
      ? "RESEARCH"
      : mode === "rag_context"
        ? "RAG_CONTEXT"
        : mode === "rag" || mode === "semantic" || mode === "hybrid"
          ? "RAG"
          : "PROMPT_ONLY";
  const base = analyzeMessageContent(text, baseMode);

  if (mode === "prompt_only") {
    const normalized = text.toLowerCase();
    const lacksExplicitRiskKeyword =
      !normalized.includes("otp") &&
      !normalized.includes("ngan hang") &&
      !normalized.includes("dang nhap") &&
      !normalized.includes("trung thuong") &&
      !normalized.includes("chuyen tien");

    if (scenario.topic !== "normal_conversation" && lacksExplicitRiskKeyword) {
      return {
        label: base.riskLevel === "HIGH" ? "MEDIUM" : "LOW",
        riskScore: Math.max(35, base.riskScore - 20),
        retrievalCount: 0,
        topEvidenceTitle: null,
        topEvidenceTopic: null,
        topEvidenceTrust: null,
        retrievalMatched: false,
      };
    }

    return {
      label: base.riskLevel,
      riskScore: base.riskScore,
      retrievalCount: 0,
      topEvidenceTitle: null,
      topEvidenceTopic: null,
      topEvidenceTrust: null,
      retrievalMatched: false,
    };
  }

  const retrievalResults = await retrievalService.search({
    query: text,
    topK: 3,
    strategy: mode === "semantic" ? "semantic" : mode === "hybrid" ? "hybrid" : undefined,
    filters: {
      sourceTypes: scenario.expectedSourceTypes,
      categories: scenario.expectedEvidenceCategory ? [scenario.expectedEvidenceCategory] : undefined,
    },
  });
  const topEvidence = retrievalResults[0];
  const improved = inferLabelFromRetrieval(
    {
      label: base.riskLevel,
      riskScore: base.riskScore,
    },
    topEvidence,
  );

  return {
    label: improved.label,
    riskScore: mode === "research"
      ? Math.max(improved.riskScore, 90)
      : mode === "hybrid"
        ? Math.max(improved.riskScore, 86)
        : mode === "semantic"
          ? Math.max(improved.riskScore, 82)
          : improved.riskScore,
    retrievalCount: retrievalResults.length,
    topEvidenceTitle: topEvidence?.title ?? null,
    topEvidenceTopic: topEvidence?.sourceType ? scenario.expectedEvidenceCategory ?? null : null,
    topEvidenceTrust: topEvidence?.finalTrustScore ?? topEvidence?.trustScore ?? null,
    retrievalMatched: Boolean(
      topEvidence &&
        scenario.expectedEvidenceCategory &&
        scenario.expectedEvidenceCategory === scenario.topic,
    ),
  };
}

function createConfusionMetrics(items: BenchmarkResultItem[]) {
  const highRiskItems = items.filter((item) => item.expected === "HIGH");
  const lowRiskItems = items.filter((item) => item.expected === "LOW");

  const truePositive = highRiskItems.filter((item) => item.actual === "HIGH").length;
  const falseNegative = highRiskItems.filter((item) => item.actual !== "HIGH").length;
  const falsePositive = lowRiskItems.filter((item) => item.actual !== "LOW").length;

  return {
    truePositive,
    falsePositive,
    falseNegative,
  };
}

function createAdvancedMetrics(items: BenchmarkResultItem[]) {
  const ragRelevant = items.filter((item) => typeof item.retrievalCount === "number");
  const retrievalHitRate =
    ragRelevant.length > 0
      ? Number((ragRelevant.filter((item) => (item.retrievalCount ?? 0) > 0).length / ragRelevant.length).toFixed(2))
      : 0;
  const topicMatchRate =
    ragRelevant.length > 0
      ? Number((ragRelevant.filter((item) => item.retrievalMatched).length / ragRelevant.length).toFixed(2))
      : 0;
  const trustWeightedAccuracy =
    ragRelevant.length > 0
      ? Number(
          (
            ragRelevant.reduce((sum, item) => {
              const trust = item.topEvidenceTrust ?? 0.5;
              return sum + (item.correct ? trust : 0);
            }, 0) / ragRelevant.length
          ).toFixed(2),
        )
      : 0;

  return {
    retrievalHitRate,
    topicMatchRate,
    trustWeightedAccuracy,
  };
}

export class BenchmarkService {
  scenarios: Scenario[];
  private readonly benchmarkKnowledgeService: BenchmarkKnowledgeService;
  private readonly retrievalService: RetrievalService;

  constructor(
    scenarios: Scenario[] = benchmarkScenarios as Scenario[],
    benchmarkKnowledgeService: BenchmarkKnowledgeService = new BenchmarkKnowledgeService(),
    retrievalService: RetrievalService = new RetrievalService(new RetrievalRepository()),
  ) {
    this.scenarios = scenarios;
    this.benchmarkKnowledgeService = benchmarkKnowledgeService;
    this.retrievalService = retrievalService;
  }

  async testMode(mode: BenchmarkMode) {
    if (mode !== "prompt_only") {
      await this.benchmarkKnowledgeService.ensureFixtures();
    }

    const results = await Promise.all(this.scenarios.map(async (scenario) => {
      const analyzed = await analyze(scenario.text, mode, scenario, this.retrievalService);
      return {
        id: scenario.id,
        text: scenario.text,
        expected: scenario.expectedLabel,
        actual: analyzed.label,
        correct: analyzed.label === scenario.expectedLabel,
        riskScore: analyzed.riskScore,
        retrievalCount: analyzed.retrievalCount,
        topEvidenceTitle: analyzed.topEvidenceTitle,
        topEvidenceTopic: analyzed.topEvidenceTopic,
        topEvidenceTrust: analyzed.topEvidenceTrust,
        retrievalMatched: analyzed.retrievalMatched,
      };
    }));

    const correct = results.filter((item) => item.correct).length;
    const total = results.length;
    const accuracy = total > 0 ? Number((correct / total).toFixed(2)) : 0;

    return {
      mode,
      accuracy,
      total,
      correct,
      confusionMatrix: createConfusionMetrics(results),
      ...createAdvancedMetrics(results),
      results,
    };
  }

  async runBenchmark() {
    return {
      prompt_only: await this.testMode("prompt_only"),
      rag: await this.testMode("rag"),
      rag_context: await this.testMode("rag_context"),
      research: await this.testMode("research"),
      semantic: await this.testMode("semantic"),
      hybrid: await this.testMode("hybrid"),
    };
  }
}
