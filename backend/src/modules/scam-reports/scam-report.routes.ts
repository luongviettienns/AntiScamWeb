import { Router } from "express";
import { requireAdmin, requireAuth } from "../../middleware/auth.middleware.js";
import { KnowledgeRepository } from "../knowledge/knowledge.repository.js";
import { ApprovedPhoneKnowledgeService } from "./approved-phone-knowledge.service.js";
import { ScamReportController } from "./scam-report.controller.js";
import { ScamReportRepository } from "./scam-report.repository.js";
import { ScamReportService } from "./scam-report.service.js";

type ScamReportRouteService = Pick<
  ScamReportService,
  "createReport" | "listMine" | "listAdmin" | "getById" | "approve" | "reject"
>;

export function createScamReportRouter(
  service: ScamReportRouteService = (() => {
    const repository = new ScamReportRepository();
    return new ScamReportService(
      repository,
      new ApprovedPhoneKnowledgeService(repository, new KnowledgeRepository()),
    );
  })(),
) {
  const controller = new ScamReportController(service);
  const router = Router();

  router.use(requireAuth);
  router.post("/", controller.create);
  router.get("/mine", controller.listMine);

  router.get("/admin", ...requireAdmin, controller.listAdmin);
  router.get("/admin/:id", ...requireAdmin, controller.getById);
  router.post("/admin/:id/approve", ...requireAdmin, controller.approve);
  router.post("/admin/:id/reject", ...requireAdmin, controller.reject);

  return router;
}

export const scamReportRouter = createScamReportRouter();
