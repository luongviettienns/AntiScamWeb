import { Router } from "express";
import { ConversationController } from "./conversation.controller.js";
import { ConversationRepository } from "./conversation.repository.js";
import { ConversationService } from "./conversation.service.js";
import { createMessageRouter } from "../messages/message.routes.js";
import { requireAuth } from "../../middleware/auth.middleware.js";

type ConversationRouteService = Pick<
  ConversationService,
  "createConversation" | "listConversations" | "getConversation" | "updateConversation" | "deleteConversation"
>;
type MessageRouteService = Parameters<typeof createMessageRouter>[0];

export function createConversationRouter(
  service: ConversationRouteService = new ConversationService(new ConversationRepository()),
  messageService?: MessageRouteService,
) {
  const controller = new ConversationController(service);
  const router = Router();

  router.use(requireAuth);
  router.post("/", controller.createConversation);
  router.get("/", controller.listConversations);
  router.get("/:id", controller.getConversation);
  router.patch("/:id", controller.updateConversation);
  router.delete("/:id", controller.deleteConversation);
  router.use("/:id/messages", createMessageRouter(messageService));

  return router;
}

export const conversationRouter = createConversationRouter();
