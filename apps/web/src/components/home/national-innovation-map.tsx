'use client';

import { useEffect, useMemo, useState, type PointerEvent } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { ArrowUpRight, MapPin, Minus, Plus, RotateCcw, Search } from 'lucide-react';
import clsx from 'clsx';
import { Link } from '@/i18n/navigation';
import { usePublicBreakdown, usePublicStats, useRegions } from '@/hooks/use-content';

type Position = [number, number];

interface DistrictFeature {
  type: 'Feature';
  properties: { shapeName: string };
  geometry:
    | { type: 'MultiPolygon'; coordinates: Position[][][] }
    | { type: 'Polygon'; coordinates: Position[][] };
}

interface DistrictCollection {
  type: 'FeatureCollection';
  features: DistrictFeature[];
}

interface MapDistrict {
  id: string;
  name: string;
  division: string;
  count: number;
  path: string;
}

const VIEW_WIDTH = 600;
const VIEW_HEIGHT = 620;
const DISTRICT_NAME_ALIASES: Record<string, string> = {
  barisal: 'Barishal',
  bogra: 'Bogura',
  brahamanbaria: 'Brahmanbaria',
  chittagong: 'Chattogram',
  comilla: 'Cumilla',
  jessore: 'Jashore',
  maulvibazar: 'Moulvibazar',
  nawabganj: 'Chapainawabganj',
  netrakona: 'Netrokona',
};

function slugify(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function canonicalDistrictName(shapeName: string) {
  return DISTRICT_NAME_ALIASES[shapeName.toLowerCase()] ?? shapeName;
}

function districtPolygons(feature: DistrictFeature): Position[][][] {
  return feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;
}

function projectDistricts(features: DistrictFeature[]) {
  const positions = features.map((feature) => districtPolygons(feature).flat(2)).flat();
  const bounds = positions.reduce(
    (current, [longitude, latitude]) => ({
      minLongitude: Math.min(current.minLongitude, longitude),
      maxLongitude: Math.max(current.maxLongitude, longitude),
      minLatitude: Math.min(current.minLatitude, latitude),
      maxLatitude: Math.max(current.maxLatitude, latitude),
    }),
    {
      minLongitude: Infinity,
      maxLongitude: -Infinity,
      minLatitude: Infinity,
      maxLatitude: -Infinity,
    },
  );
  const { minLongitude, maxLongitude, minLatitude, maxLatitude } = bounds;
  const padding = 12;
  const scale = Math.min(
    (VIEW_WIDTH - padding * 2) / (maxLongitude - minLongitude),
    (VIEW_HEIGHT - padding * 2) / (maxLatitude - minLatitude),
  );
  const renderedWidth = (maxLongitude - minLongitude) * scale;
  const renderedHeight = (maxLatitude - minLatitude) * scale;
  const offsetX = (VIEW_WIDTH - renderedWidth) / 2;
  const offsetY = (VIEW_HEIGHT - renderedHeight) / 2;
  const project = ([longitude, latitude]: Position) => [
    Number((offsetX + (longitude - minLongitude) * scale).toFixed(2)),
    Number((offsetY + (maxLatitude - latitude) * scale).toFixed(2)),
  ] as const;

  return features.map((feature) => ({
    feature,
    path: districtPolygons(feature)
      .map((polygon) =>
        polygon
          .map((ring) => {
            const projected = ring.map(project);
            return `M${projected.map(([x, y]) => `${x},${y}`).join('L')}Z`;
          })
          .join(''),
      )
      .join(''),
  }));
}

function countFill(count: number, maxCount: number) {
  if (count === 0) return '#334155';
  const intensity = 0.25 + 0.75 * (count / Math.max(maxCount, 1));
  const start = [8, 94, 67];
  const end = [52, 211, 153];
  const channels = start.map((value, index) => Math.round(value + (end[index] - value) * intensity));
  return `rgb(${channels.join(' ')})`;
}

export function NationalInnovationMap() {
  const t = useTranslations('home.map');
  const locale = useLocale();
  const { data: stats, isLoading: statsLoading, isError: statsError } = usePublicStats();
  const { data: breakdown, isLoading: breakdownLoading, isError: breakdownError } = usePublicBreakdown();
  const { data: regions, isLoading: regionsLoading, isError: regionsError } = useRegions();
  const [geoData, setGeoData] = useState<DistrictCollection | null>(null);
  const [geoError, setGeoError] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [districtQuery, setDistrictQuery] = useState('');
  const [districtMenuOpen, setDistrictMenuOpen] = useState(false);
  const [activeDistrictIndex, setActiveDistrictIndex] = useState(-1);
  const [tooltipPosition, setTooltipPosition] = useState({ x: 12, y: 12 });

  useEffect(() => {
    let cancelled = false;
    fetch('/maps/bangladesh-districts.geojson')
      .then((response) => {
        if (!response.ok) throw new Error(`District map request failed: ${response.status}`);
        return response.json() as Promise<DistrictCollection>;
      })
      .then((data) => {
        if (!cancelled) setGeoData(data);
      })
      .catch(() => {
        if (!cancelled) setGeoError(true);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const districts = useMemo(() => {
    if (!geoData) return [];
    const regionById = new Map((regions ?? []).map((region) => [region.id, region]));
    const countsByRegionId = new Map((breakdown?.byRegion ?? []).map((region) => [region.regionId, region.count]));

    return projectDistricts(geoData.features).map(({ feature, path }) => {
      const name = canonicalDistrictName(feature.properties.shapeName);
      const id = `district-${slugify(name)}`;
      const districtRegion = regionById.get(id);
      const division = districtRegion?.parentId ? regionById.get(districtRegion.parentId) : undefined;
      const districtCount = countsByRegionId.get(id) ?? 0;
      return {
        id,
        name: districtRegion && locale === 'bn' ? districtRegion.nameBn : districtRegion?.nameEn ?? name,
        division: division
          ? locale === 'bn' ? division.nameBn : division.nameEn
          : t('divisionUnavailable'),
        count: districtCount,
        path,
      };
    });
  }, [breakdown?.byRegion, geoData, locale, regions, t]);

  const selectedDistrict = districts.find((district) => district.id === selectedId);
  const hoveredDistrict = districts.find((district) => district.id === hoveredId);
  const focusedId = hoveredId ?? selectedId;
  const maxCount = Math.max(0, ...districts.map((district) => district.count));
  const districtsWithInnovations = districts.filter((district) => district.count > 0).length;
  const hasDistrictLookups = regions?.some((region) => region.type === 'DISTRICT') ?? false;
  const normalizedQuery = districtQuery.trim().toLocaleLowerCase();
  const filteredDistricts = districts.filter((district) =>
    `${district.name} ${district.division}`.toLocaleLowerCase().includes(normalizedQuery),
  );
  const loading = statsLoading || breakdownLoading || regionsLoading || !geoData && !geoError;
  const hasError = geoError || statsError || breakdownError || regionsError;

  const chooseDistrict = (district: MapDistrict) => {
    setSelectedId(district.id);
    setDistrictQuery(district.name);
    setDistrictMenuOpen(false);
    setActiveDistrictIndex(-1);
  };

  const updateTooltip = (event: PointerEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    setTooltipPosition({
      x: Math.max(8, Math.min(event.clientX - bounds.left + 12, bounds.width - 188)),
      y: Math.max(8, Math.min(event.clientY - bounds.top + 12, bounds.height - 70)),
    });
  };

  return (
    <section
      className="relative overflow-hidden bg-navy py-16 text-white sm:py-20"
      style={{
        backgroundImage:
          'radial-gradient(760px 400px at 10% 50%, rgba(0,168,107,.14), transparent 75%), radial-gradient(700px 360px at 100% 0%, rgba(0,168,107,.10), transparent 75%)',
      }}
      aria-labelledby="national-innovation-map-title"
    >
      <div className="container-page">
        <div className="mx-auto max-w-3xl text-center">
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-emerald-200">{t('eyebrow')}</p>
          <h2 id="national-innovation-map-title" className="mt-2 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
            {t('title')}
          </h2>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">{t('subtitle')}</p>
          <p className="mt-3 text-sm font-medium text-emerald-100">{t('instruction')}</p>
        </div>

        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <div className="rounded-full border border-white/10 bg-white/[0.06] px-4 py-2 text-sm text-slate-200">
            <span className="font-bold tabular-nums text-white">{stats?.totalInnovations ?? '—'}</span>
            <span className="ml-2">{t('totalInnovations')}</span>
          </div>
          <div className="rounded-full border border-white/10 bg-white/[0.06] px-4 py-2 text-sm text-slate-200">
            <span className="font-bold tabular-nums text-white">{districtsWithInnovations}</span>
            <span className="ml-2">{t('districtsWithInnovations')}</span>
          </div>
        </div>

        <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(300px,0.65fr)]">
          <div className="min-w-0">
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative min-w-0 flex-1">
                <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  role="combobox"
                  aria-label={t('searchDistrict')}
                  aria-autocomplete="list"
                  aria-haspopup="listbox"
                  aria-expanded={districtMenuOpen}
                  aria-controls="national-map-district-options"
                  aria-activedescendant={districtMenuOpen && activeDistrictIndex >= 0
                    ? `national-map-district-option-${activeDistrictIndex}`
                    : undefined}
                  autoComplete="off"
                  value={districtMenuOpen ? districtQuery : selectedDistrict?.name ?? districtQuery}
                  placeholder={t('searchDistrict')}
                  className="focus-ring min-h-11 w-full rounded-xl border border-white/15 bg-slate-950/30 pl-10 pr-3 text-sm text-white placeholder:text-slate-400"
                  onFocus={() => setDistrictMenuOpen(true)}
                  onBlur={() => {
                    setDistrictMenuOpen(false);
                    setActiveDistrictIndex(-1);
                    if (selectedDistrict) setDistrictQuery(selectedDistrict.name);
                  }}
                  onChange={(event) => {
                    setDistrictQuery(event.target.value);
                    setDistrictMenuOpen(true);
                    setActiveDistrictIndex(-1);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Escape') {
                      setDistrictMenuOpen(false);
                      setActiveDistrictIndex(-1);
                    } else if (event.key === 'ArrowDown' && filteredDistricts.length) {
                      event.preventDefault();
                      setDistrictMenuOpen(true);
                      setActiveDistrictIndex((current) => Math.min(current + 1, filteredDistricts.length - 1));
                    } else if (event.key === 'ArrowUp' && filteredDistricts.length) {
                      event.preventDefault();
                      setDistrictMenuOpen(true);
                      setActiveDistrictIndex((current) => current <= 0 ? filteredDistricts.length - 1 : current - 1);
                    } else if (event.key === 'Enter' && districtMenuOpen && filteredDistricts[activeDistrictIndex]) {
                      event.preventDefault();
                      chooseDistrict(filteredDistricts[activeDistrictIndex]);
                    }
                  }}
                />
                {districtMenuOpen && (
                  <ul
                    id="national-map-district-options"
                    role="listbox"
                    aria-label={t('districts')}
                    className="absolute z-30 mt-1 max-h-60 w-full overflow-y-auto rounded-xl border border-white/10 bg-slate-900 p-1 shadow-xl"
                  >
                    {filteredDistricts.length ? filteredDistricts.map((district, index) => (
                      <li
                        key={district.id}
                        id={`national-map-district-option-${index}`}
                        role="option"
                        aria-selected={district.id === selectedId}
                        className={clsx(
                          'cursor-pointer rounded-lg px-3 py-2 text-sm text-slate-100',
                          activeDistrictIndex === index ? 'bg-emerald-900/70' : 'hover:bg-white/10',
                        )}
                        onPointerMove={() => setActiveDistrictIndex(index)}
                        onPointerDown={(event) => event.preventDefault()}
                        onClick={() => chooseDistrict(district)}
                      >
                        <span>{district.name}</span>
                        <span className="ml-2 text-xs text-slate-400">{district.division}</span>
                      </li>
                    )) : (
                      <li role="presentation" className="px-3 py-2 text-sm text-slate-300">
                        <span role="status">{t('noMatchingDistricts')}</span>
                      </li>
                    )}
                  </ul>
                )}
              </div>
              <div className="flex shrink-0 items-center justify-end gap-2">
                <button
                  type="button"
                  aria-label={t('zoomOut')}
                  onClick={() => setZoom((current) => Math.max(1, Number((current - 0.25).toFixed(2))))}
                  disabled={zoom <= 1}
                  className="focus-ring inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-white/[0.06] text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none"
                >
                  <Minus aria-hidden="true" className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label={t('zoomIn')}
                  onClick={() => setZoom((current) => Math.min(2.5, Number((current + 0.25).toFixed(2))))}
                  disabled={zoom >= 2.5}
                  className="focus-ring inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-white/[0.06] text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none"
                >
                  <Plus aria-hidden="true" className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label={t('resetView')}
                  onClick={() => setZoom(1)}
                  className="focus-ring inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-white/[0.06] text-white transition hover:bg-white/10 motion-reduce:transition-none"
                >
                  <RotateCcw aria-hidden="true" className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div
              className="relative mt-4 overflow-hidden rounded-3xl border border-white/10 bg-slate-950/30 p-2 sm:p-4"
              onPointerMove={updateTooltip}
            >
              {loading ? (
                <div role="status" className="flex min-h-[360px] items-center justify-center text-sm text-slate-300">
                  {t('loading')}
                </div>
              ) : geoError ? (
                <div role="alert" className="flex min-h-[360px] items-center justify-center px-6 text-center text-sm text-rose-200">
                  {t('mapError')}
                </div>
              ) : (
                <>
                  {hasError && (
                    <p role="alert" className="mb-2 rounded-xl border border-rose-200/20 bg-rose-950/30 px-3 py-2 text-sm text-rose-100">
                      {t('statisticsError')}
                    </p>
                  )}
                  <svg
                    viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
                    role="img"
                    aria-labelledby="national-map-svg-title national-map-svg-description"
                    className="mx-auto block max-h-[620px] w-full"
                  >
                    <title id="national-map-svg-title">{t('mapAccessibleTitle')}</title>
                    <desc id="national-map-svg-description">{t('mapAccessibleDescription')}</desc>
                    <g transform={`translate(${VIEW_WIDTH / 2} ${VIEW_HEIGHT / 2}) scale(${zoom}) translate(${-VIEW_WIDTH / 2} ${-VIEW_HEIGHT / 2})`}>
                      {districts.map((district) => {
                        const emphasized = district.id === focusedId;
                        const dimmed = Boolean(focusedId) && !emphasized;
                        const fill = emphasized ? '#34d399' : countFill(district.count, maxCount);
                        return (
                          <path
                            key={district.id}
                            d={district.path}
                            fill={fill}
                            fillRule="evenodd"
                            stroke={emphasized ? '#a7f3d0' : '#9fb3c8'}
                            strokeWidth={emphasized ? 1.8 : 0.75}
                            strokeLinejoin="round"
                            opacity={dimmed ? 0.34 : 1}
                            filter={emphasized ? 'drop-shadow(0 0 7px rgba(52,211,153,.85))' : undefined}
                            className="cursor-pointer transition-all duration-200 hover:brightness-125 motion-reduce:transition-none"
                            role="button"
                            tabIndex={0}
                            aria-label={t('districtAccessibleLabel', {
                              district: district.name,
                              division: district.division,
                              count: district.count,
                            })}
                            aria-pressed={district.id === selectedId}
                            onPointerEnter={() => setHoveredId(district.id)}
                            onPointerLeave={() => setHoveredId(null)}
                            onFocus={() => setHoveredId(district.id)}
                            onBlur={() => setHoveredId(null)}
                            onClick={() => setSelectedId(district.id)}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault();
                                setSelectedId(district.id);
                              }
                            }}
                          >
                            <title>{t('districtTooltip', {
                              district: district.name,
                              division: district.division,
                              count: district.count,
                            })}</title>
                          </path>
                        );
                      })}
                    </g>
                  </svg>
                  {hoveredDistrict && (
                    <div
                      role="tooltip"
                      className="pointer-events-none absolute z-10 max-w-48 rounded-xl border border-emerald-200/30 bg-slate-950/95 px-3 py-2 text-xs shadow-xl"
                      style={{ left: tooltipPosition.x, top: tooltipPosition.y }}
                    >
                      <span className="block font-semibold text-white">{hoveredDistrict.name}</span>
                      <span className="mt-0.5 block text-slate-300">{hoveredDistrict.division}</span>
                      <span className="mt-0.5 block text-emerald-200">
                        {t('tooltipCount', { count: hoveredDistrict.count })}
                      </span>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-300">
              <span className="font-medium text-slate-200">{t('legendTitle')}</span>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <span className="inline-flex items-center gap-2">
                  <i aria-hidden="true" className="h-3 w-3 rounded-sm border border-white/15 bg-slate-700" />
                  {t('noInnovations')}
                </span>
                <span className="inline-flex items-center gap-2">
                  <i aria-hidden="true" className="h-3 w-16 rounded-sm bg-gradient-to-r from-emerald-900 to-emerald-300" />
                  {t('higherDensity')}
                </span>
              </div>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-400">
              {t('mapAttribution')}
              {' '}
              <a
                href="https://www.geoboundaries.org/"
                target="_blank"
                rel="noreferrer"
                className="underline decoration-slate-500 underline-offset-2 hover:text-white"
              >
                geoBoundaries
              </a>
              {' · '}
              {t('mapLicense')}
            </p>
            {!loading && !hasError && !hasDistrictLookups && (
              <p role="status" className="mt-3 text-sm text-amber-100">{t('districtLookupMissing')}</p>
            )}
            {!loading && !hasError && hasDistrictLookups && districtsWithInnovations === 0 && (
              <p className="mt-3 text-sm text-slate-300">{t('noDistrictData')}</p>
            )}
          </div>

          <aside className="rounded-3xl border border-white/10 bg-white/[0.055] p-5 shadow-xl shadow-black/10 sm:p-6" aria-live="polite">
            {selectedDistrict ? (
              <>
                <div className="flex items-start gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-emerald-200/20 bg-emerald-300/10 text-emerald-200">
                    <MapPin aria-hidden="true" className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-200">{t('selectedDistrict')}</p>
                    <h3 className="mt-1 font-display text-xl font-bold text-white">{selectedDistrict.name}</h3>
                    <p className="mt-1 text-sm text-slate-300">{selectedDistrict.division}</p>
                  </div>
                </div>
                <div className="mt-6 rounded-2xl border border-white/10 bg-slate-950/30 p-4">
                  <p className="font-display text-3xl font-extrabold tabular-nums text-emerald-200">{selectedDistrict.count}</p>
                  <p className="mt-1 text-sm text-slate-300">{t('publishedInnovations')}</p>
                </div>
                <div className="mt-5 flex flex-col gap-3 sm:flex-row lg:flex-col xl:flex-row">
                  <Link
                    href={`/repository?regionId=${encodeURIComponent(selectedDistrict.id)}`}
                    className="focus-ring inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 py-2 text-sm font-bold text-slate-950 transition hover:bg-emerald-300 motion-reduce:transition-none"
                  >
                    {t('viewInnovations')}
                    <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(null);
                      setDistrictQuery('');
                    }}
                    className="focus-ring inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/15 px-4 py-2 text-sm font-semibold text-white transition hover:bg-white/10 motion-reduce:transition-none"
                  >
                    <RotateCcw aria-hidden="true" className="h-4 w-4" />
                    {t('resetSelection')}
                  </button>
                </div>
              </>
            ) : (
              <div className="flex min-h-[245px] flex-col items-center justify-center text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-200/20 bg-emerald-300/10 text-emerald-200">
                  <MapPin aria-hidden="true" className="h-5 w-5" />
                </span>
                <h3 className="mt-4 font-display text-lg font-bold text-white">{t('panelTitle')}</h3>
                <p className="mt-2 max-w-xs text-sm leading-relaxed text-slate-300">{t('panelPrompt')}</p>
              </div>
            )}
            <p className="mt-5 border-t border-white/10 pt-4 text-xs leading-relaxed text-slate-400">{t('categoryBreakdownUnavailable')}</p>
          </aside>
        </div>
      </div>
    </section>
  );
}
