import type { Request, Response } from "express";
import { sendSuccess } from "../../utils/api-response.js";
import { benchmarkRequestSchema } from "./benchmark.validation.js";

type BenchmarkControllerService = {
  testMode: (mode: "prompt_only" | "rag" | "rag_context" | "research" | "semantic" | "hybrid") => Promise<unknown>;
  runBenchmark: () => Promise<unknown>;
};

export class BenchmarkController {
  constructor(private readonly service: BenchmarkControllerService) {}

  run = async (req: Request, res: Response) => {
    const body = benchmarkRequestSchema.parse(req.body ?? {});

    if (body.mode) {
      return sendSuccess(res, await this.service.testMode(body.mode));
    }

    return sendSuccess(res, await this.service.runBenchmark());
  };
}
