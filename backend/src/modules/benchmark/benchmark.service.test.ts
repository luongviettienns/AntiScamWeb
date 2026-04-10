import test from "node:test";
import assert from "node:assert/strict";
import { BenchmarkService } from "./benchmark.service.js";

test("BenchmarkService compares prompt_only and rag modes", async () => {
  const service = new BenchmarkService();
  const result = await service.runBenchmark();

  assert.equal(result.prompt_only.mode, "prompt_only");
  assert.equal(result.rag.mode, "rag");
  assert.equal(result.prompt_only.total, 18);
  assert.equal(result.rag.total, 18);
  assert.ok(Array.isArray(result.prompt_only.results));
  assert.ok(Array.isArray(result.rag.results));
  assert.equal(result.rag_context.mode, "rag_context");
  assert.equal(result.research.mode, "research");
  assert.ok(Array.isArray(result.research.results));
  assert.ok(result.rag.accuracy > result.prompt_only.accuracy);
  assert.ok(result.research.accuracy >= result.rag.accuracy);
});
