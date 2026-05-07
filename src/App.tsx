import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  DATE_RANGE_LABEL,
  DEFAULT_ECLIPSE_TYPE_FILTERS,
  ECLIPSE_TYPE_FILTERS,
  MAX_DISTANCE_KM,
  MAX_RESULTS,
} from "./config/eclipseSearch";
import { EclipseTypeFilter } from "./types/eclipse";
import {
  countMatchingEclipsesWithinDistance,
  getEclipseTypeLabel,
  getEclipseTypeLabelFromCode,
  findClosestEclipses,
  getNasaCatalogUrlForDate,
  getRowClass,
  resolveTargetFromGoogleLink,
} from "./services/eclipseSearchService";

const INITIAL_VISIBLE_COUNT = 10;
const LOAD_MORE_STEP = 10;

export default function App() {
  const [link, setLink] = useState("");
  const [target, setTarget] = useState<{ lat: number; lng: number } | null>(null);
  const [expandedUrl, setExpandedUrl] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [maxDistanceKm, setMaxDistanceKm] = useState<number>(MAX_DISTANCE_KM);
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_COUNT);
  const [selectedTypes, setSelectedTypes] = useState<EclipseTypeFilter[]>(
    DEFAULT_ECLIPSE_TYPE_FILTERS
  );

  const nearest = useMemo(() => {
    if (!target) {
      return [];
    }

    return findClosestEclipses(target.lat, target.lng, {
      maxDistanceKm,
      selectedTypes,
      limit: visibleCount,
    });
  }, [target, maxDistanceKm, selectedTypes, visibleCount]);

  const matchingCountWithinDistance = useMemo(() => {
    if (!target) {
      return 0;
    }

    return countMatchingEclipsesWithinDistance(target.lat, target.lng, {
      maxDistanceKm,
      selectedTypes,
    });
  }, [target, maxDistanceKm, selectedTypes]);

  useEffect(() => {
    setVisibleCount(INITIAL_VISIBLE_COUNT);
  }, [target, maxDistanceKm, selectedTypes]);

  function handleTypeToggle(type: EclipseTypeFilter) {
    setSelectedTypes((prev) => {
      const isSelected = prev.includes(type);

      if (isSelected) {
        if (prev.length === 1) {
          return prev;
        }
        return prev.filter((item) => item !== type);
      }

      return [...prev, type];
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setIsLoading(true);
    setTarget(null);
    setExpandedUrl("");

    try {
      const { target: resolvedTarget, expandedUrl: resolvedUrl } =
        await resolveTargetFromGoogleLink(link);
      setTarget(resolvedTarget);
      setExpandedUrl(resolvedUrl);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Failed to resolve map link.");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-base-200 p-6 md:p-10">
      <div className="mx-auto max-w-5xl space-y-6">
        <section className="card bg-base-100 shadow-xl">
          <div className="card-body gap-4">
            <h1 className="card-title text-3xl md:text-4xl">Solar Eclipses Near A Google Maps Link</h1>
            <p className="text-sm text-base-content/75">
              Paste a Google Maps share link and find the 3 closest eclipse positions from NASA data ({DATE_RANGE_LABEL}).
            </p>

            <form className="flex flex-col gap-3 md:flex-row" onSubmit={handleSubmit}>
              <input
                type="url"
                className="input input-bordered w-full"
                placeholder="https://maps.app.goo.gl/..."
                value={link}
                onChange={(event) => setLink(event.target.value)}
                required
              />
              <button type="submit" className="btn btn-primary min-w-44" disabled={isLoading}>
                {isLoading ? "Searching..." : "Find Closest Eclipses"}
              </button>
            </form>

            <div className="rounded-lg border border-base-300 bg-base-200 p-4">
              <p className="mb-2 text-sm font-semibold">Matching filters</p>

              <label className="form-control mb-3 w-full max-w-xs">
                <div className="label py-1">
                  <span className="label-text text-xs">Maximum distance (km)</span>
                </div>
                <input
                  type="number"
                  min={1}
                  step={1}
                  className="input input-bordered input-sm"
                  value={maxDistanceKm}
                  onChange={(event) => {
                    const value = Number(event.target.value);
                    if (Number.isFinite(value) && value > 0) {
                      setMaxDistanceKm(value);
                    }
                  }}
                />
              </label>

              <div>
                <p className="mb-2 text-xs text-base-content/70">Eclipse types (at least one)</p>
                <div className="flex flex-wrap gap-4">
                  {ECLIPSE_TYPE_FILTERS.map((type) => (
                    <label key={type} className="label cursor-pointer justify-start gap-2 p-0">
                      <input
                        type="checkbox"
                        className="checkbox checkbox-sm"
                        checked={selectedTypes.includes(type)}
                        onChange={() => handleTypeToggle(type)}
                      />
                      <span className="label-text">{getEclipseTypeLabel(type)}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            {error ? <div className="alert alert-error text-sm">{error}</div> : null}

            {target ? (
              <div className="rounded-lg border border-base-300 bg-base-200 p-3 text-sm">
                <p>
                  Target position: <strong>{target.lat.toFixed(6)}</strong>,{" "}
                  <strong>{target.lng.toFixed(6)}</strong>
                </p>
                <p className="mt-1 truncate text-base-content/70">Resolved URL: {expandedUrl}</p>
              </div>
            ) : null}
          </div>
        </section>

        <section className="card bg-base-100 shadow-xl">
          <div className="card-body">
            <h2 className="card-title text-2xl">Closest Solar Eclipses</h2>
            <p className="text-sm text-base-content/70">
              Showing eclipses within {maxDistanceKm} km in batches of {LOAD_MORE_STEP}. If none match that radius, the single closest eclipse is shown.
            </p>
            {matchingCountWithinDistance > visibleCount ? (
              <p className="text-sm text-info">
                Matched {matchingCountWithinDistance} records. Showing {visibleCount}. Use Load more to show the next {LOAD_MORE_STEP}.
              </p>
            ) : null}
            <p className="text-sm text-base-content/70">
              Rows farther than half of the maximum distance, but not less than 100 km ({Math.max(100, maxDistanceKm / 2).toFixed(0)} km), are highlighted in light red.
            </p>

            {isLoading ? (
              <div className="rounded-xl border border-base-300 bg-base-200 p-8 text-center">
                <span className="loading loading-spinner loading-lg text-primary" aria-hidden="true" />
                <p className="mt-3 text-base-content/80">Resolving map link and finding nearest eclipse paths...</p>
              </div>
            ) : null}

            {!isLoading && nearest.length === 0 ? (
              <p className="text-base-content/70">Search with a link to see results.</p>
            ) : null}

            {!isLoading && nearest.length > 0 ? (
              <div>
                <div className="overflow-x-auto">
                  <table className="table table-zebra">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Eclipse Type</th>
                        <th>Duration</th>
                        <th>Eclipse Position (Lat, Lng)</th>
                        <th>Distance (km)</th>
                        <th>NASA Page</th>
                      </tr>
                    </thead>
                    <tbody>
                      {nearest.map((item) => (
                        <tr key={`${item.catalogNumber}-${item.calendarDate}`} className={getRowClass(item, maxDistanceKm)}>
                          <td>{item.calendarDate}</td>
                          <td>{getEclipseTypeLabelFromCode(item.eclipseType)}</td>
                          <td>{item.centralDuration || "-"}</td>
                          <td>
                            {item.latitude} ({item.lat.toFixed(3)}), {item.longitude} ({item.lng.toFixed(3)})
                          </td>
                          <td>{item.distanceKm.toFixed(1)}</td>
                          <td>
                            <a
                              className="link link-primary"
                              href={getNasaCatalogUrlForDate(item.calendarDate)}
                              target="_blank"
                              rel="noreferrer"
                            >
                              Open NASA Catalogue
                            </a>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {matchingCountWithinDistance > nearest.length ? (
                  <div className="mt-4 flex justify-center">
                    <button
                      type="button"
                      className="btn btn-outline"
                      onClick={() => setVisibleCount((prev) => prev + LOAD_MORE_STEP)}
                    >
                      Load more ({Math.min(LOAD_MORE_STEP, matchingCountWithinDistance - nearest.length)} rows)
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </section>
      </div>
    </main>
  );
}