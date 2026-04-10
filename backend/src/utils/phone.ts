const VIETNAM_COUNTRY_CODE = "84";
const LOCAL_PREFIX = "0";
const MIN_PHONE_LENGTH = 9;
const MAX_PHONE_LENGTH = 11;

function stripPhoneSeparators(value: string) {
  return value.replace(/[\s().-]+/g, "");
}

function normalizeCountryPrefix(value: string) {
  const compact = stripPhoneSeparators(value).replace(/[^\d+]/g, "");

  if (compact.startsWith(`+${VIETNAM_COUNTRY_CODE}`)) {
    return `${LOCAL_PREFIX}${compact.slice(VIETNAM_COUNTRY_CODE.length + 1)}`;
  }

  if (compact.startsWith(VIETNAM_COUNTRY_CODE) && !compact.startsWith(LOCAL_PREFIX)) {
    return `${LOCAL_PREFIX}${compact.slice(VIETNAM_COUNTRY_CODE.length)}`;
  }

  return compact.replace(/\D/g, "");
}

export function normalizePhoneNumber(value: string) {
  const normalized = normalizeCountryPrefix(value);

  if (normalized.length < MIN_PHONE_LENGTH || normalized.length > MAX_PHONE_LENGTH) {
    return null;
  }

  if (!/^\d+$/.test(normalized)) {
    return null;
  }

  return normalized;
}

export function extractPhoneCandidates(content: string) {
  const matches = content.match(/(?:\+?84|0)[\d\s().-]{7,16}\d/g) ?? [];

  return Array.from(
    new Set(
      matches
        .map((match) => normalizePhoneNumber(match))
        .filter((value): value is string => value !== null),
    ),
  );
}

export function classifyInputType(content: string): "PHONE" | "MIXED" | "TEXT" {
  const candidates = extractPhoneCandidates(content);
  if (candidates.length === 0) {
    return "TEXT";
  }

  const compact = content.replace(/\s+/g, "").trim();
  const digitsOnly = compact.replace(/[^\d+]/g, "");
  const isSinglePhoneQuery =
    candidates.length === 1 &&
    digitsOnly.length > 0 &&
    compact.length - digitsOnly.length <= 4;

  return isSinglePhoneQuery ? "PHONE" : "MIXED";
}
