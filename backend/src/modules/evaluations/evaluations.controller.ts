import type { Request, Response } from "express";
import { sendSuccess } from "../../utils/api-response.js";
import { createEvaluationRunSchema } from "./evaluations.validation.js";

type EvaluationsControllerService = {
  createRun: (
    payload: { name: string; mode: "prompt_only" | "rag" | "rag_context" | "research"; datasetName: string },
  ) => Promise<unknown>;
  listResults: () => Promise<unknown>;
};

export class EvaluationsController {
  constructor(private readonly service: EvaluationsControllerService) {}

  createRun = async (req: Request, res: Response) => {
    const body = createEvaluationRunSchema.parse(req.body);
    const result = await this.service.createRun(body);
    return sendSuccess(res, result);
  };

  listResults = async (_req: Request, res: Response) => {
    const result = await this.service.listResults();
    return sendSuccess(res, result);
  };
}
