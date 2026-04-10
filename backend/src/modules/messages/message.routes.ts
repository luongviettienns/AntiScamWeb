import { Router } from "express";
import { MessageController } from "./message.controller.js";
import { MessageRepository } from "./message.repository.js";
import { MessageService } from "./message.service.js";
import { GeminiService } from "../../services/gemini.service.js";
import { ScamReportRepository } from "../scam-reports/scam-report.repository.js";

type MessageRouteService = Pick<MessageService, "createMessage" | "listMessages">;

export function createMessageRouter(
  service: MessageRouteService = new MessageService(new MessageRepository(), new GeminiService(), new ScamReportRepository()),
) {
  const controller = new MessageController(service);
  const router = Router({ mergeParams: true });

  router.post("/", controller.createMessage);
  router.get("/", controller.listMessages);

  return router;
}

export const messageRouter = createMessageRouter();
