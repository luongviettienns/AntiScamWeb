import type { Request, Response } from "express";
import { sendSuccess } from "../../utils/api-response.js";
import { analysisPreviewSchema } from "./analysis.validation.js";

type AnalysisControllerService = {
  preview: (
    userId: string,
    payload: { content: string; mode: "prompt_only" | "rag" | "rag_context"; conversationId?: string },
  ) => Promise<unknown>;
};

function getUserId(req: Request) {
  if (!req.user?.id) {
    throw new Error("Authenticated user is missing");
  }

  return req.user.id;
}

export class AnalysisController {
  constructor(private readonly service: AnalysisControllerService) {}

  preview = async (req: Request, res: Response) => {
    const body = analysisPreviewSchema.parse(req.body);
    const result = await this.service.preview(getUserId(req), body);
    return sendSuccess(res, result);
  };
}
