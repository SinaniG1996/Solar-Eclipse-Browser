import eclipseData from "../data/eclipses-search.json";
import {
  DEFAULT_ECLIPSE_TYPE_FILTERS,
  DISTANT_ECLIPSE_KM,
  HIGHLIGHT_YEARS_WINDOW,
  MAX_DISTANCE_KM,
  MAX_RESULTS,
  MONTH_INDEX,
} from "../config/eclipseSearch";
import { EclipseRow, EclipseTypeFilter, SearchResult } from "../types/eclipse";
import {
  isGoogleMapsShortLink,
  LatLng,
  parseLatLngFromGoogleMapsUrl,
} from "./googleMapsService";

type LinkResolveResponse = {
  lat: number;
  lng: number;
  source: string;
  expandedUrl: string;
};

const ECLIPSE_ROWS: EclipseRow[] = eclipseData.rows;

function toCalendarDateNumber(calendarDate: string) {
  const [yearText, monthText, dayText] = calendarDate.split(" ");
  const year = Number(yearText);
  const month = MONTH_INDEX[monthText] ?? 0;
  const day = Number(dayText) || 1;
  return year * 10000 + (month + 1) * 100 + day;
}

function parseCalendarDateToUtc(calendarDate: string) {
  const [yearText, monthText, dayText] = calendarDate.split(" ");
  const year = Number(yearText);
  const month = MONTH_INDEX[monthText];
  const day = Number(dayText);

  if (!Number.isFinite(year) || month === undefined || !Number.isFinite(day)) {
    return null;
  }

  return new Date(Date.UTC(year, month, day));
}

function getTemporalRowHighlightClass(calendarDate: string) {
  const eclipseDate = parseCalendarDateToUtc(calendarDate);
  if (!eclipseDate) {
    return "";
  }

  const now = new Date();
  const nowUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const diffMilliseconds = eclipseDate.getTime() - nowUtc.getTime();
  const millisecondsInYear = 1000 * 60 * 60 * 24 * 365.2425;
  const diffYears = diffMilliseconds / millisecondsInYear;

  if (diffYears >= 0 && diffYears <= HIGHLIGHT_YEARS_WINDOW) {
    return "!bg-success/25";
  }

  if (diffYears < 0 && diffYears >= -HIGHLIGHT_YEARS_WINDOW) {
    return "!bg-warning/25";
  }

  return "";
}

function getDisplayOrderForEclipses(results: SearchResult[]) {
  const close = results.filter((item) => item.distanceKm <= DISTANT_ECLIPSE_KM);
  const distant = results.filter((item) => item.distanceKm > DISTANT_ECLIPSE_KM);

  close.sort((a, b) => toCalendarDateNumber(b.calendarDate) - toCalendarDateNumber(a.calendarDate));
  distant.sort((a, b) => a.distanceKm - b.distanceKm);

  return [...close, ...distant];
}

function toEclipseTypeFilter(eclipseType: string): EclipseTypeFilter | null {
  const normalized = eclipseType.trim().toUpperCase();

  if (normalized.startsWith("T")) {
    return "total";
  }
  if (normalized.startsWith("A")) {
    return "annular";
  }
  if (normalized.startsWith("P")) {
    return "partial";
  }
  if (normalized.startsWith("H")) {
    return "hybrid";
  }

  return null;
}

function formatYearForRange(year: number) {
  const abs = Math.abs(year).toString().padStart(4, "0");
  return year < 0 ? `-${abs}` : abs;
}

function getNasaCatalogRangeForYear(year: number) {
  if (year >= 1) {
    const start = Math.floor((year - 1) / 100) * 100 + 1;
    const end = start + 99;
    return `${formatYearForRange(start)}-${formatYearForRange(end)}`;
  }

  const start = Math.floor((year + 99) / 100) * 100 - 99;
  const end = start + 99;
  return `${formatYearForRange(start)}-${formatYearForRange(end)}`;
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number) {
  const toRadians = (value: number) => (value * Math.PI) / 180;
  const earthRadiusKm = 6371;

  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadiusKm * c;
}

export async function resolveTargetFromGoogleLink(
  link: string,
  fetchImpl: typeof fetch = globalThis.fetch
): Promise<{ target: LatLng; expandedUrl: string }> {
  const directParse = parseLatLngFromGoogleMapsUrl(link);
  if (directParse && !isGoogleMapsShortLink(link)) {
    return { target: directParse, expandedUrl: link };
  }

  let apiResponse: Response | null = null;

  try {
    apiResponse = await fetchImpl(`/api/google-link-latlng?url=${encodeURIComponent(link)}`);
    if (apiResponse.ok) {
      const data = (await apiResponse.json()) as LinkResolveResponse;
      return {
        target: { lat: data.lat, lng: data.lng },
        expandedUrl: data.expandedUrl,
      };
    }
  } catch {
    // Fall through to local parse fallback below.
  }

  const fallbackParsed = parseLatLngFromGoogleMapsUrl(link);
  if (fallbackParsed) {
    return { target: fallbackParsed, expandedUrl: link };
  }

  if (apiResponse) {
    const errorBody = (await apiResponse.json().catch(() => ({}))) as { error?: string };
    throw new Error(
      errorBody.error ||
        "Could not parse coordinates from this link. If it is a short maps.app.goo.gl link, run with Vite server API enabled."
    );
  }

  throw new Error("Invalid Google Maps link or unable to extract coordinates.");
}

export function findClosestEclipses(
  targetLat: number,
  targetLng: number,
  options?: {
    maxDistanceKm?: number;
    selectedTypes?: EclipseTypeFilter[];
    limit?: number;
  }
): SearchResult[] {
  const maxDistanceKm = options?.maxDistanceKm ?? MAX_DISTANCE_KM;
  const limit = options?.limit ?? MAX_RESULTS;
  const selectedTypes =
    options?.selectedTypes && options.selectedTypes.length > 0
      ? options.selectedTypes
      : DEFAULT_ECLIPSE_TYPE_FILTERS;

  const matchingRows = ECLIPSE_ROWS.filter((row) => {
    const rowType = toEclipseTypeFilter(row.eclipseType);
    return rowType !== null && selectedTypes.includes(rowType);
  });

  if (matchingRows.length === 0) {
    return [];
  }

  const sorted = matchingRows.map((row) => ({
    ...row,
    distanceKm: haversineKm(targetLat, targetLng, row.lat, row.lng),
  })).sort((a, b) => a.distanceKm - b.distanceKm);

  const withinDistance = sorted.filter((item) => item.distanceKm <= maxDistanceKm).slice(0, limit);

  if (withinDistance.length > 0) {
    return getDisplayOrderForEclipses(withinDistance);
  }

  return getDisplayOrderForEclipses(sorted.slice(0, 1));
}

export function countMatchingEclipsesWithinDistance(
  targetLat: number,
  targetLng: number,
  options?: {
    maxDistanceKm?: number;
    selectedTypes?: EclipseTypeFilter[];
  }
) {
  const maxDistanceKm = options?.maxDistanceKm ?? MAX_DISTANCE_KM;
  const selectedTypes =
    options?.selectedTypes && options.selectedTypes.length > 0
      ? options.selectedTypes
      : DEFAULT_ECLIPSE_TYPE_FILTERS;

  return ECLIPSE_ROWS.filter((row) => {
    const rowType = toEclipseTypeFilter(row.eclipseType);
    if (rowType === null || !selectedTypes.includes(rowType)) {
      return false;
    }

    return haversineKm(targetLat, targetLng, row.lat, row.lng) <= maxDistanceKm;
  }).length;
}

export function getRowClass(item: SearchResult, maxDistanceKm: number) {
  const distantThresholdKm = Math.max(100, maxDistanceKm / 2);

  if (item.distanceKm > distantThresholdKm) {
    return "!bg-error/8";
  }

  return getTemporalRowHighlightClass(item.calendarDate);
}

export function getEclipseTypeLabel(type: EclipseTypeFilter) {
  if (type === "total") {
    return "Total";
  }
  if (type === "annular") {
    return "Annular";
  }
  if (type === "partial") {
    return "Partial";
  }
  return "Hybrid";
}

export function getEclipseTypeLabelFromCode(eclipseType: string) {
  const mappedType = toEclipseTypeFilter(eclipseType);
  if (!mappedType) {
    return eclipseType;
  }

  return getEclipseTypeLabel(mappedType);
}

export function getNasaCatalogUrlForDate(calendarDate: string) {
  const yearText = calendarDate.split(" ")[0];
  const year = Number(yearText);

  if (!Number.isFinite(year)) {
    return "https://eclipse.gsfc.nasa.gov/SEcat5";
  }

  const range = getNasaCatalogRangeForYear(year);
  return `https://eclipse.gsfc.nasa.gov/SEcat5/SE${range}.html`;
}
