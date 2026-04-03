import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware.js";
import { GeminiService } from "../../services/gemini.service.js";
import { MessageRepository } from "../messages/message.repository.js";
import { AnalysisController } from "./analysis.controller.js";
import { AnalysisService } from "./analysis.service.js";
import { AnalysisPreviewService } from "./analysis-preview.service.js";
import { ContextService } from "./context.service.js";
import { PromptService } from "./prompt.service.js";

type AnalysisRouteService = Pick<AnalysisPreviewService, "preview">;

export function createAnalysisRouter(
  service: AnalysisRouteService = (() => {
    const repository = new MessageRepository();
    return new AnalysisPreviewService(
      repository,
      new ContextService(repository),
      new PromptService(repository),
      new AnalysisService(new GeminiService()),
    );
  })(),
) {
  const controller = new AnalysisController(service);
  const router = Router();

  router.use(requireAuth);
  router.post("/preview", controller.preview);

  return router;
}

export const analysisRouter = createAnalysisRouter();
