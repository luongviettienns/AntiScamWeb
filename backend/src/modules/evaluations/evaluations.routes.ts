import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware.js";
import { EvaluationsController } from "./evaluations.controller.js";
import { EvaluationsRepository } from "./evaluations.repository.js";
import { EvaluationsService } from "./evaluations.service.js";

type EvaluationsRouteService = Pick<EvaluationsService, "createRun" | "listResults">;

export function createEvaluationsRouter(
  service: EvaluationsRouteService = new EvaluationsService(new EvaluationsRepository()),
) {
  const controller = new EvaluationsController(service);
  const router = Router();

  router.use(requireAuth);
  router.post("/run", controller.createRun);
  router.get("/results", controller.listResults);

  return router;
}

export const evaluationsRouter = createEvaluationsRouter();
