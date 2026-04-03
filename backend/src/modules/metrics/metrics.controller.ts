import type { Request, Response } from "express";
import { sendSuccess } from "../../utils/api-response.js";

type MetricsControllerService = {
  getSummary: () => Promise<unknown>;
};

export class MetricsController {
  constructor(private readonly service: MetricsControllerService) {}

  getSummary = async (_req: Request, res: Response) => {
    const result = await this.service.getSummary();
    return sendSuccess(res, result);
  };
}
