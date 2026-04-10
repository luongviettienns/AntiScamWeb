import { env } from "../../config/env.js";
import type {
  GroundingMetadata,
  GroundingProviderName,
  GroundingSource,
  GroundingSourceType,
} from "../../modules/analysis/analysis.types.js";

function dedupeStrings(values: string[]) {
  return Array.from(new Set(values.map((value) => value.trim()).filter(Boolean)));
}

const lowQualityDomainPatterns = [
  "studocu.",
  "researchgate.net",
  "academia.edu",
  "pdfcoffee.com",
  "scribd.com",
  "coursehero.com",
  "tailieu",
  "viewer.html",
  "pdf.js",
  "/download/",
];

const preferredOfficialDomains = [
  "sbv.gov.vn",
  "ncsc.gov.vn",
  "ais.gov.vn",
  "mic.gov.vn",
  "moit.gov.vn",
  "congthuong.vn",
  "canhbaolua.dao.gov.vn",
  "vietcombank.com.vn",
  "bidv.com.vn",
  "agribank.com.vn",
  "vietinbank.vn",
  "mbbank.com.vn",
  "techcombank.com.vn",
  "tpbank.com.vn",
  "acb.com.vn",
  "vpbank.com.vn",
  "sacombank.com.vn",
];

const preferredNewsDomains = [
  "vnexpress.net",
  "tuoitre.vn",
  "thanhnien.vn",
  "nhandan.vn",
  "vietnamnet.vn",
  "dantri.com.vn",
  "plo.vn",
  "cand.com.vn",
  "cafef.vn",
];

const lowQualityTitlePatterns = [
  "[pdf]",
  ".pdf",
  "article text",
  "giáo trình",
  "giao trinh",
  "công báo",
  "nghiên cứu & công bố khoa học",
  "he thong tim tin",
];

export function inferSourceTypeFromUrl(url: string | null): GroundingSourceType {
  if (!url) {
    return "COMMUNITY";
  }

  const normalized = url.toLowerCase();
  const officialDomains = [
    ".gov.vn",
    ".gov",
    "moit.gov.vn",
    "congthuong.vn",
    "vneid.gov.vn",
    "canhbaolua.dao.gov.vn",
    "sbv.gov.vn",
    "vietcombank.com.vn",
    "bidv.com.vn",
    "agribank.com.vn",
    "vietinbank.vn",
    "mbbank.com.vn",
    "techcombank.com.vn",
  ];
  const newsDomains = [
    "vnexpress.net",
    "tuoitre.vn",
    "thanhnien.vn",
    "nhandan.vn",
    "vietnamnet.vn",
    "dantri.com.vn",
    "zingnews.vn",
    "plo.vn",
  ];

  if (officialDomains.some((domain) => normalized.includes(domain))) {
    return "OFFICIAL";
  }

  if (newsDomains.some((domain) => normalized.includes(domain))) {
    return "NEWS";
  }

  return "COMMUNITY";
}

export function isPreferredGroundingDomain(url: string | null, sourceName?: string | null) {
  const normalizedUrl = url?.toLowerCase() ?? "";
  const normalizedSourceName = sourceName?.toLowerCase() ?? "";
  const allPreferredDomains = [...preferredOfficialDomains, ...preferredNewsDomains];

  return allPreferredDomains.some((domain) => normalizedUrl.includes(domain) || normalizedSourceName.includes(domain));
}

export function inferTrustScoreFromUrl(url: string | null) {
  const sourceType = inferSourceTypeFromUrl(url);
  if (sourceType === "OFFICIAL") {
    return 0.92;
  }
  if (sourceType === "NEWS") {
    return 0.75;
  }
  return 0.45;
}

export function isLowQualityGroundingSource(params: { title: string; sourceUrl: string | null; sourceName?: string | null }) {
  const normalizedTitle = params.title.trim().toLowerCase();
  const normalizedUrl = params.sourceUrl?.trim().toLowerCase() ?? "";
  const normalizedSourceName = params.sourceName?.trim().toLowerCase() ?? "";

  const hasLowQualityDomain = lowQualityDomainPatterns.some((pattern) =>
    normalizedUrl.includes(pattern) || normalizedSourceName.includes(pattern),
  );
  const hasLowQualityTitle = lowQualityTitlePatterns.some((pattern) => normalizedTitle.includes(pattern));

  return hasLowQualityDomain || hasLowQualityTitle;
}

export function rankGroundingSource(params: {
  sourceType: GroundingSourceType;
  trustScore: number | null;
  title: string;
  sourceUrl: string | null;
  sourceName?: string | null;
}) {
  const sourceTypeWeight =
    params.sourceType === "OFFICIAL" ? 300 : params.sourceType === "NEWS" ? 200 : 100;
  const trustWeight = Math.round((params.trustScore ?? 0) * 100);
  const qualityPenalty = isLowQualityGroundingSource({
    title: params.title,
    sourceUrl: params.sourceUrl,
    sourceName: params.sourceName ?? null,
  })
    ? 120
    : 0;
  const preferredDomainBonus = isPreferredGroundingDomain(params.sourceUrl, params.sourceName ?? null) ? 140 : 0;

  return sourceTypeWeight + trustWeight + preferredDomainBonus - qualityPenalty;
}

export function createEmptyGroundingMetadata(): GroundingMetadata {
  return {
    used: false,
    provider: null,
    searchQueries: [],
    sources: [],
  };
}

export function createGroundingMetadata(
  provider: GroundingProviderName,
  searchQueries: string[],
  sources: GroundingSource[],
): GroundingMetadata {
  return {
    used: sources.length > 0 || searchQueries.length > 0,
    provider,
    searchQueries: dedupeStrings(searchQueries),
    sources: sources.slice(0, env.RESEARCH_MAX_SOURCES),
  };
}

export function normalizeGoogleGroundingSources(metadata: unknown): {
  searchQueries: string[];
  sources: GroundingSource[];
} {
  const grounding =
    typeof metadata === "object" && metadata !== null
      ? (metadata as {
          webSearchQueries?: unknown;
          groundingChunks?: Array<{
            web?: {
              title?: unknown;
              uri?: unknown;
              domain?: unknown;
            };
          }>;
        })
      : null;

  const searchQueries = Array.isArray(grounding?.webSearchQueries)
    ? dedupeStrings(grounding.webSearchQueries.filter((item): item is string => typeof item === "string"))
    : [];

  const sources = Array.isArray(grounding?.groundingChunks)
    ? grounding.groundingChunks
        .map((chunk, index) => {
          const title = typeof chunk.web?.title === "string" ? chunk.web.title.trim() : "Nguồn web";
          const sourceUrl = typeof chunk.web?.uri === "string" ? chunk.web.uri.trim() : null;
          const sourceName = typeof chunk.web?.domain === "string" ? chunk.web.domain.trim() : null;
          const query = searchQueries[index] ?? searchQueries[0] ?? null;
          const trustScore = inferTrustScoreFromUrl(sourceUrl);
          const sourceType = inferSourceTypeFromUrl(sourceUrl);

          return {
            title,
            sourceName,
            sourceUrl,
            excerpt: query ? `Nguồn được grounding từ truy vấn: ${query}` : "Nguồn được grounding từ Google Search.",
            trustScore,
            sourceType,
            searchQuery: query,
            grounded: true,
          } satisfies GroundingSource;
        })
        .filter((item, index, collection) => {
          return collection.findIndex((candidate) => candidate.sourceUrl === item.sourceUrl && candidate.title === item.title) === index;
        })
        .filter((item) => !isLowQualityGroundingSource(item))
        .sort((left, right) => rankGroundingSource(right) - rankGroundingSource(left))
        .slice(0, env.RESEARCH_MAX_SOURCES)
    : [];

  return { searchQueries, sources };
}
