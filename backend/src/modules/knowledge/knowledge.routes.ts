import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware.js";
import { KnowledgeController } from "./knowledge.controller.js";
import { KnowledgeRepository } from "./knowledge.repository.js";
import { KnowledgeService } from "./knowledge.service.js";

type KnowledgeRouteService = Pick<KnowledgeService, "create" | "list" | "getById" | "update" | "remove" | "reindex">;

export function createKnowledgeRouter(service: KnowledgeRouteService = new KnowledgeService(new KnowledgeRepository())) {
  const controller = new KnowledgeController(service);
  const router = Router();

  router.use(requireAuth);
  router.post("/", controller.create);
  router.get("/", controller.list);
  router.get("/:id", controller.getById);
  router.patch("/:id", controller.update);
  router.delete("/:id", controller.remove);
  router.post("/:id/reindex", controller.reindex);

  return router;
}

export const knowledgeRouter = createKnowledgeRouter();
