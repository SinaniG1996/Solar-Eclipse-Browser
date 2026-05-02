import { EclipseTypeFilter } from "../types/eclipse";

export const DATE_RANGE_LABEL = "-1999--1900 to 2901-3000";
export const MAX_DISTANCE_KM = 500;
export const MAX_RESULTS = 10;
export const DISTANT_ECLIPSE_KM = 100;
export const HIGHLIGHT_YEARS_WINDOW = 20;

export const ECLIPSE_TYPE_FILTERS: EclipseTypeFilter[] = [
  "total",
  "annular",
  "partial",
  "hybrid",
];

export const DEFAULT_ECLIPSE_TYPE_FILTERS: EclipseTypeFilter[] = ["total"];

export const MONTH_INDEX: Record<string, number> = {
  Jan: 0,
  Feb: 1,
  Mar: 2,
  Apr: 3,
  May: 4,
  Jun: 5,
  Jul: 6,
  Aug: 7,
  Sep: 8,
  Oct: 9,
  Nov: 10,
  Dec: 11,
};
