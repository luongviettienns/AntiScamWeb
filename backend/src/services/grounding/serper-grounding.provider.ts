import { env } from "../../config/env.js";
import { AppError } from "../../utils/app-error.js";
import type { GroundingProvider, GroundingRequest } from "./grounding-provider.js";
import {
  createEmptyGroundingMetadata,
  createGroundingMetadata,
  inferSourceTypeFromUrl,
  inferTrustScoreFromUrl,
  isLowQualityGroundingSource,
  isPreferredGroundingDomain,
  rankGroundingSource,
} from "./grounding-utils.js";

type SerperOrganicResult = {
  title?: string;
  link?: string;
  snippet?: string;
};

type SerperResponse = {
  organic?: SerperOrganicResult[];
  peopleAlsoAsk?: Array<{ title?: string; snippet?: string; link?: string }>;
};

function normalizeSearchText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function hasAnyKeyword(content: string, keywords: string[]) {
  return keywords.some((keyword) => content.includes(keyword));
}

function deriveIntentQueries(normalizedContent: string, activeTopic?: string | null) {
  const queries: string[] = [];

  const isBankImpersonation =
    activeTopic === "bank_impersonation" ||
    hasAnyKeyword(normalizedContent, ["ngan hang", "xac minh tai khoan", "tai khoan", "otp", "smishing"]);
  const isLinkPhishing = hasAnyKeyword(normalizedContent, ["link", "website", "url", "dang nhap"]);
  const isAdvancePayment = hasAnyKeyword(normalizedContent, ["chuyen tien", "chuyen khoan", "dat coc", "coc", "phi ship"]);
  const isShipperScam = hasAnyKeyword(normalizedContent, ["shipper", "giao hang", "don hang"]);
  const isPhoneCheck = hasAnyKeyword(normalizedContent, ["so dien thoai", "sdt"]);

  if (isBankImpersonation) {
    queries.push("canh bao gia mao ngan hang");
    queries.push("site:gov.vn gia mao ngan hang");
    queries.push("site:vnexpress.net gia mao ngan hang");
    if (isLinkPhishing) {
      queries.push("canh bao link gia mao ngan hang");
    }
  }

  if (isShipperScam || (isAdvancePayment && hasAnyKeyword(normalizedContent, ["shipper", "giao hang", "don hang"]))) {
    queries.push("canh bao gia mao shipper chuyen khoan");
    queries.push("site:gov.vn lua dao giao hang xin otp");
    queries.push("site:vnexpress.net lua dao shipper");
  }

  if (isAdvancePayment && !isShipperScam) {
    queries.push("canh bao lua dao chuyen khoan truoc");
    queries.push("site:gov.vn lua dao chuyen khoan truoc");
  }

  if (isPhoneCheck) {
    queries.push("cach kiem tra so dien thoai lua dao");
    queries.push("site:gov.vn so dien thoai lua dao");
  }

  if (queries.length === 0 && activeTopic) {
    queries.push(`${activeTopic.replace(/_/g, " ")} canh bao lua dao`);
  }

  return queries;
}

function deriveSearchQueries(request: GroundingRequest) {
  const normalizedContent = normalizeSearchText(request.content);
  const retrievalTitles = (request.retrievedEvidence?.map((item) => normalizeSearchText(item.title)).filter(Boolean) ?? []).slice(0, 2);
  const intentQueries = deriveIntentQueries(normalizedContent, request.activeTopic);
  const genericFallback = normalizedContent ? [normalizedContent.slice(0, 96)] : [];

  const querySeeds = [
    ...intentQueries,
    ...retrievalTitles,
    ...genericFallback,
  ]
    .map((value) => value.trim())
    .filter((value) => value.length >= 8)
    .map((value) => value.replace(/\s+/g, ' '));

  return Array.from(new Set(querySeeds)).slice(0, 5);
}

export class SerperGroundingProvider implements GroundingProvider {
  readonly name = "serper" as const;

  get isConfigured() {
    return Boolean(env.SERPER_API_KEY);
  }

  async search(request: GroundingRequest) {
    if (!env.ENABLE_WEB_GROUNDING) {
      return createEmptyGroundingMetadata();
    }

    if (!this.isConfigured) {
      throw new AppError(503, "AI_PROVIDER_ERROR", "Serper grounding is enabled but SERPER_API_KEY is missing");
    }

    const searchQueries = deriveSearchQueries(request);
    if (searchQueries.length === 0) {
      return createEmptyGroundingMetadata();
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), env.SERPER_SEARCH_TIMEOUT_MS);

    try {
      const payloads = await Promise.all(
        searchQueries.map(async (query) => {
          const response = await fetch("https://google.serper.dev/search", {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "x-api-key": env.SERPER_API_KEY,
            },
            body: JSON.stringify({
              q: query,
              num: env.SERPER_MAX_RESULTS,
              gl: "vn",
              hl: "vi",
            }),
            signal: controller.signal,
          });

          if (!response.ok) {
            throw new AppError(502, "AI_PROVIDER_ERROR", `Serper search failed with status ${response.status}`);
          }

          return {
            query,
            payload: (await response.json()) as SerperResponse,
          };
        }),
      );

      const sources = payloads
        .flatMap(({ query, payload }) => {
          const organic = Array.isArray(payload.organic) ? payload.organic : [];
          return organic.map((item) => {
            const title = item.title?.trim() || "Nguồn web";
            const sourceUrl = item.link?.trim() || null;
            const sourceName = sourceUrl ? new URL(sourceUrl).hostname : null;
            const excerpt = item.snippet?.trim() || `Nguồn được grounding từ truy vấn: ${query}`;
            const trustScore = inferTrustScoreFromUrl(sourceUrl);
            const sourceType = inferSourceTypeFromUrl(sourceUrl);

            return {
              title,
              sourceName,
              sourceUrl,
              excerpt,
              trustScore,
              sourceType,
              searchQuery: query,
              grounded: true,
            };
          });
        })
        .filter((item, index, collection) => {
          return collection.findIndex((candidate) => candidate.sourceUrl === item.sourceUrl && candidate.title === item.title) === index;
        })
        .filter((item) => !isLowQualityGroundingSource(item))
        .sort((left, right) => {
          const preferredDiff = Number(isPreferredGroundingDomain(right.sourceUrl, right.sourceName ?? null)) - Number(isPreferredGroundingDomain(left.sourceUrl, left.sourceName ?? null));
          if (preferredDiff !== 0) {
            return preferredDiff;
          }
          return rankGroundingSource(right) - rankGroundingSource(left);
        })
        .slice(0, env.RESEARCH_MAX_SOURCES);

      if (sources.length === 0) {
        return createEmptyGroundingMetadata();
      }

      return createGroundingMetadata(this.name, searchQueries, sources);
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }

      if (error instanceof Error && error.name === "AbortError") {
        throw new AppError(504, "AI_PROVIDER_ERROR", "Serper search timed out");
      }

      throw new AppError(502, "AI_PROVIDER_ERROR", "Serper search failed");
    } finally {
      clearTimeout(timeout);
    }
  }
}
