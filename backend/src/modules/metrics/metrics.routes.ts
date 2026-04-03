import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware.js";
import { MetricsController } from "./metrics.controller.js";
import { MetricsRepository } from "./metrics.repository.js";

type MetricsRouteService = {
  getSummary: () => Promise<unknown>;
};

export function createMetricsRouter(
  service: MetricsRouteService = new MetricsRepository(),
) {
  const controller = new MetricsController(service);
  const router = Router();

  router.use(requireAuth);
  router.get("/summary", controller.getSummary);

  return router;
}

export const metricsRouter = createMetricsRouter();
