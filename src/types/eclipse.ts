export type EclipseTypeFilter = "total" | "annular" | "partial" | "hybrid";

export type EclipseRow = {
  catalogNumber: string;
  calendarDate: string;
  lat: number;
  lng: number;
  latitude: string;
  longitude: string;
  eclipseType: string;
  centralDuration: string;
};

export type SearchResult = EclipseRow & {
  distanceKm: number;
};
