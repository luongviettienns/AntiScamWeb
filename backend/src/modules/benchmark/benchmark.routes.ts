import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware.js";
import { BenchmarkController } from "./benchmark.controller.js";
import { BenchmarkService } from "./benchmark.service.js";

type BenchmarkRouteService = Pick<BenchmarkService, "testMode" | "runBenchmark">;

export function createBenchmarkRouter(service: BenchmarkRouteService = new BenchmarkService()) {
  const controller = new BenchmarkController(service);
  const router = Router();

  router.use(requireAuth);
  router.post("/run", controller.run);

  return router;
}

export const benchmarkRouter = createBenchmarkRouter();
