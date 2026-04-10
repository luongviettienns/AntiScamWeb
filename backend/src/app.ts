import cors from "cors";
import express from "express";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import { analysisRouter } from "./modules/analysis/analysis.routes.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { benchmarkRouter } from "./modules/benchmark/benchmark.routes.js";
import { conversationRouter } from "./modules/conversations/conversation.routes.js";
import { evaluationsRouter } from "./modules/evaluations/evaluations.routes.js";
import { knowledgeRouter } from "./modules/knowledge/knowledge.routes.js";
import { createRateLimitMiddleware } from "./middleware/rate-limit.middleware.js";
import { metricsRouter } from "./modules/metrics/metrics.routes.js";
import { retrievalRouter } from "./modules/retrieval/retrieval.routes.js";
import { scamReportRouter } from "./modules/scam-reports/scam-report.routes.js";
import { settingsRouter } from "./modules/settings/settings.routes.js";
import { sendSuccess } from "./utils/api-response.js";
import { errorMiddleware } from "./middleware/error.middleware.js";

type AppServices = {
  authRouter?: express.Router;
  analysisRouter?: express.Router;
  benchmarkRouter?: express.Router;
  conversationRouter?: express.Router;
  evaluationsRouter?: express.Router;
  knowledgeRouter?: express.Router;
  metricsRouter?: express.Router;
  retrievalRouter?: express.Router;
  scamReportRouter?: express.Router;
  settingsRouter?: express.Router;
};

export function createApp(services: AppServices = {}) {
  const app = express();
  const authRateLimit = createRateLimitMiddleware({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    limit: env.AUTH_RATE_LIMIT_MAX,
    keyPrefix: "auth",
  });
  const chatRateLimit = createRateLimitMiddleware({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    limit: env.CHAT_RATE_LIMIT_MAX,
    keyPrefix: "chat",
  });

  app.use(helmet());
  app.use(cors());
  app.use(express.json());
  app.use(
    pinoHttp({
      logger,
      customProps(req) {
        return {
          requestId: req.id,
          userId: req.user?.id ?? null,
        };
      },
    }),
  );

  app.get("/health", (_req, res) => {
    return sendSuccess(res, {
      status: "ok",
      service: "backend",
    });
  });

  app.use("/api/auth", authRateLimit, services.authRouter ?? authRouter);
  app.use("/api/analysis", chatRateLimit, services.analysisRouter ?? analysisRouter);
  app.use("/api/benchmark", services.benchmarkRouter ?? benchmarkRouter);
  app.use("/api/conversations", chatRateLimit, services.conversationRouter ?? conversationRouter);
  app.use("/api/evaluations", services.evaluationsRouter ?? evaluationsRouter);
  app.use("/api/knowledge", services.knowledgeRouter ?? knowledgeRouter);
  app.use("/api/metrics", services.metricsRouter ?? metricsRouter);
  app.use("/api/retrieval", services.retrievalRouter ?? retrievalRouter);
  app.use("/api/scam-reports", services.scamReportRouter ?? scamReportRouter);
  app.use("/api/admin/settings", services.settingsRouter ?? settingsRouter);
  app.use(errorMiddleware);

  return app;
}
