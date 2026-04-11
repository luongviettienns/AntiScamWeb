import { Router } from "express";
import { requireAdmin } from "../../middleware/auth.middleware.js";
import { SettingsController } from "./settings.controller.js";
import { SettingsRepository } from "./settings.repository.js";
import { SettingsService } from "./settings.service.js";

type SettingsRouteService = Pick<SettingsService, "getAiSettings" | "getPublicRuntimeAiInfo" | "testGeminiApiKey" | "updateGeminiApiKey">;

export function createSettingsRouter(service: SettingsRouteService = new SettingsService(new SettingsRepository())) {
  const controller = new SettingsController(service);
  const router = Router();

  router.get("/runtime/ai", controller.getPublicRuntimeAiInfo);
  router.use(...requireAdmin);
  router.get("/ai", controller.getAiSettings);
  router.post("/ai/test", controller.testGeminiApiKey);
  router.patch("/ai", controller.updateGeminiApiKey);

  return router;
}

export const settingsRouter = createSettingsRouter();
