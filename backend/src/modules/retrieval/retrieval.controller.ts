import type { Request, Response } from "express";
import { sendSuccess } from "../../utils/api-response.js";
import { retrievalSearchSchema } from "./retrieval.validation.js";

type RetrievalControllerService = {
  search: (payload: {
    query: string;
    topK: number;
    strategy?: "lexical" | "semantic" | "hybrid";
    filters?: {
      sourceTypes?: Array<"OFFICIAL" | "NEWS" | "COMMUNITY" | "INTERNAL" | "FAQ">;
      categories?: string[];
    };
  }) => Promise<unknown>;
};

export class RetrievalController {
  constructor(private readonly service: RetrievalControllerService) {}

  search = async (req: Request, res: Response) => {
    const body = retrievalSearchSchema.parse(req.body);
    const result = await this.service.search(body);
    return sendSuccess(res, result);
  };
}
