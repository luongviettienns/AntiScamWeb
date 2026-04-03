import { BenchmarkService } from "../src/modules/benchmark/benchmark.service.ts";

const service = new BenchmarkService();
const result = await service.runBenchmark();

console.table([
  {
    mode: result.prompt_only.mode,
    accuracy: result.prompt_only.accuracy,
    total: result.prompt_only.total,
    correct: result.prompt_only.correct,
    truePositive: result.prompt_only.confusionMatrix.truePositive,
    falsePositive: result.prompt_only.confusionMatrix.falsePositive,
    falseNegative: result.prompt_only.confusionMatrix.falseNegative,
  },
  {
    mode: result.rag.mode,
    accuracy: result.rag.accuracy,
    total: result.rag.total,
    correct: result.rag.correct,
    truePositive: result.rag.confusionMatrix.truePositive,
    falsePositive: result.rag.confusionMatrix.falsePositive,
    falseNegative: result.rag.confusionMatrix.falseNegative,
  },
]);

console.log(JSON.stringify(result, null, 2));
