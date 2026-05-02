export type LatLng = {
  lat: number;
  lng: number;
};

export type LatLngResolution = LatLng & {
  source: "3d4d" | "at" | "query";
  expandedUrl: string;
};

export function parseLatLngFromGoogleMapsUrl(inputUrl: string): LatLng | null {
  try {
    const url = new URL(inputUrl);
    const decoded = decodeURIComponent(url.href);

    // For place links, !3d/!4d usually points to the place itself.
    const all3d4dMatches = [
      ...decoded.matchAll(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/g),
    ];
    if (all3d4dMatches.length > 0) {
      const last = all3d4dMatches[all3d4dMatches.length - 1];
      return {
        lat: Number(last[1]),
        lng: Number(last[2]),
      };
    }

    const atMatch = decoded.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
    if (atMatch) {
      return {
        lat: Number(atMatch[1]),
        lng: Number(atMatch[2]),
      };
    }

    const query =
      url.searchParams.get("q") ||
      url.searchParams.get("query") ||
      url.searchParams.get("ll");
    if (query) {
      const queryMatch = query.match(
        /(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/
      );
      if (queryMatch) {
        return {
          lat: Number(queryMatch[1]),
          lng: Number(queryMatch[2]),
        };
      }
    }

    return null;
  } catch {
    return null;
  }
}

export function isGoogleMapsShortLink(inputUrl: string): boolean {
  try {
    const url = new URL(inputUrl);
    return url.hostname === "maps.app.goo.gl";
  } catch {
    return false;
  }
}

export async function expandGoogleMapsUrl(
  inputUrl: string,
  fetchImpl: typeof fetch = globalThis.fetch
): Promise<string> {
  if (typeof fetchImpl !== "function") {
    throw new Error("fetch is not available. Use Node.js 18+ or provide a fetch implementation.");
  }

  const response = await fetchImpl(inputUrl, { redirect: "follow" });
  return response.url;
}

export async function getLatLngFromGoogleShareLink(
  inputUrl: string,
  fetchImpl: typeof fetch = globalThis.fetch
): Promise<LatLngResolution | null> {
  const expandedUrl = await expandGoogleMapsUrl(inputUrl, fetchImpl);
  const parsed = parseLatLngFromGoogleMapsUrl(expandedUrl);
  if (!parsed) {
    return null;
  }

  const decoded = decodeURIComponent(expandedUrl);
  if (/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/.test(decoded)) {
    return { ...parsed, source: "3d4d", expandedUrl };
  }

  if (/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.test(decoded)) {
    return { ...parsed, source: "at", expandedUrl };
  }

  return { ...parsed, source: "query", expandedUrl };
}
