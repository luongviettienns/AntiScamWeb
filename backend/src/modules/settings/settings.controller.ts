import type { Request, Response } from "express";
import { sendSuccess } from "../../utils/api-response.js";
import { testGeminiApiKeySchema, updateGeminiApiKeySchema } from "./settings.validation.js";

function getAdminUserId(req: Request) {
  return req.user!.id;
}

type SettingsControllerService = {
  getAiSettings: () => Promise<unknown>;
  getPublicRuntimeAiInfo: () => Promise<unknown>;
  testGeminiApiKey: (apiKey: string) => Promise<unknown>;
  updateGeminiApiKey: (input: { apiKey: string; adminUserId: string; applyImmediately?: boolean }) => Promise<unknown>;
};

export class SettingsController {
  constructor(private readonly service: SettingsControllerService) {}

  getAiSettings = async (_req: Request, res: Response) => {
    const result = await this.service.getAiSettings();
    return sendSuccess(res, result);
  };

  getPublicRuntimeAiInfo = async (_req: Request, res: Response) => {
    const result = await this.service.getPublicRuntimeAiInfo();
    return sendSuccess(res, result);
  };

  testGeminiApiKey = async (req: Request, res: Response) => {
    const body = testGeminiApiKeySchema.parse(req.body);
    const result = await this.service.testGeminiApiKey(body.apiKey);
    return sendSuccess(res, result);
  };

  updateGeminiApiKey = async (req: Request, res: Response) => {
    const body = updateGeminiApiKeySchema.parse(req.body);
    const result = await this.service.updateGeminiApiKey({
      apiKey: body.apiKey,
      applyImmediately: body.applyImmediately,
      adminUserId: getAdminUserId(req),
    });
    return sendSuccess(res, result);
  };
}
