import type { Request, Response } from "express";
import { sendSuccess } from "../../utils/api-response.js";
import { analysisPreviewSchema } from "./analysis.validation.js";

type AnalysisControllerService = {
  preview: (
    userId: string | null,
    payload: { content: string; mode: "auto" | "prompt_only" | "rag" | "rag_context" | "research"; conversationId?: string },
  ) => Promise<unknown>;
};

function getOptionalUserId(req: Request) {
  return req.user?.id ?? null;
}

export class AnalysisController {
  constructor(private readonly service: AnalysisControllerService) {}

  preview = async (req: Request, res: Response) => {
    const body = analysisPreviewSchema.parse(req.body);
    const result = await this.service.preview(getOptionalUserId(req), body);
    return sendSuccess(res, result);
  };
}
