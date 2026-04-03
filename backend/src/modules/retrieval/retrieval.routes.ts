import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware.js";
import { RetrievalController } from "./retrieval.controller.js";
import { RetrievalRepository } from "./retrieval.repository.js";
import { RetrievalService } from "./retrieval.service.js";

type RetrievalRouteService = Pick<RetrievalService, "search">;

export function createRetrievalRouter(service: RetrievalRouteService = new RetrievalService(new RetrievalRepository())) {
  const controller = new RetrievalController(service);
  const router = Router();

  router.use(requireAuth);
  router.post("/search", controller.search);

  return router;
}

export const retrievalRouter = createRetrievalRouter();
