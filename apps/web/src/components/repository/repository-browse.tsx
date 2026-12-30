'use client';

import { useMemo, useState } from 'react';
import { useTranslations, useLocale } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { Grid2X2, List, Search, SlidersHorizontal, X } from 'lucide-react';
import clsx from 'clsx';
import { useCategories, useRegions, useUniversities } from '@/hooks/use-content';
import { useRepositorySearch, type SearchParams } from '@/hooks/use-repository-search';
import { InnovationCard } from '@/components/ui/innovation-card';
import { SearchableFilterDropdown, type SearchableFilterOption } from './searchable-filter-dropdown';

const STAGES = ['IDEA', 'PROTOTYPE_DEVELOPED', 'PILOT_IMPLEMENTED', 'COMMERCIALIZED', 'SCALED', 'DISCONTINUED'];
const TYPES = ['PRODUCT', 'PROCESS', 'SERVICE', 'DIGITAL_SOLUTION', 'TECHNOLOGY', 'POLICY_INNOVATION', 'RESEARCH_OUTPUT'];
type RepositorySort = NonNullable<SearchParams['sort']>;
type ActiveFilter = { id: string; label: string; remove: () => void };

function readableLabel(value: string) {
  return value
    .toLowerCase()
    .split('_')
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ');
}

export function RepositoryBrowse() {
  const t = useTranslations('repositoryBrowse');
  const tCommon = useTranslations('common');
  const locale = useLocale();
  const searchParams = useSearchParams();
  const { data: categories } = useCategories();
  const { data: regions } = useRegions();
  const { data: universities } = useUniversities();
  const initialSort = searchParams.get('sort');

  const [q, setQ] = useState(searchParams.get('q') ?? '');
  const [categoryId, setCategoryId] = useState(searchParams.get('categoryId') ?? '');
  const [regionId, setRegionId] = useState(searchParams.get('regionId') ?? '');
  const [universityId, setUniversityId] = useState(searchParams.get('universityId') ?? '');
  const [developmentStage, setDevelopmentStage] = useState(searchParams.get('developmentStage') ?? '');
  const [innovationType, setInnovationType] = useState(searchParams.get('innovationType') ?? '');
  const [sort, setSort] = useState<RepositorySort>(
    initialSort === 'popular' || initialSort === 'az' ? initialSort : 'newest',
  );
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [page, setPage] = useState(1);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const categoryOptions: SearchableFilterOption[] = (categories ?? []).map((category) => ({
    value: category.id,
    label: locale === 'bn' ? category.nameBn : category.nameEn,
  }));
  const regionOptions: SearchableFilterOption[] = (regions ?? [])
    .filter((region) => region.type === 'DISTRICT')
    .map((region) => ({
      value: region.id,
      label: locale === 'bn' ? region.nameBn : region.nameEn,
    }));
  const universityOptions: SearchableFilterOption[] = (universities ?? []).map((university) => ({
    value: university.id,
    label: `${locale === 'bn' && university.nameBn ? university.nameBn : university.nameEn} (${t(university.type === 'PUBLIC' ? 'publicUniversityType' : 'privateUniversityType')})`,
    searchText: [university.nameEn, university.nameBn, ...university.aliases].filter(Boolean).join(' '),
  }));
  const stageOptions = STAGES.map((stage) => ({ value: stage, label: readableLabel(stage) }));
  const typeOptions = TYPES.map((type) => ({ value: type, label: readableLabel(type) }));

  const params = useMemo(
    () => ({ q, categoryId, regionId, universityId, developmentStage, innovationType, sort, page, pageSize: 9 }),
    [q, categoryId, regionId, universityId, developmentStage, innovationType, sort, page],
  );
  const { data, isLoading, isFetching } = useRepositorySearch(params);

  const clearAllFilters = () => {
    setQ('');
    setCategoryId('');
    setRegionId('');
    setUniversityId('');
    setDevelopmentStage('');
    setInnovationType('');
    setPage(1);
  };

  const selectedCategory = categoryOptions.find((option) => option.value === categoryId);
  const selectedRegion = regionOptions.find((option) => option.value === regionId);
  const selectedUniversity = universityOptions.find((option) => option.value === universityId);
  const activeFilters: ActiveFilter[] = [
    ...(q.trim()
      ? [{
          id: 'q',
          label: t('searchChip', { query: q.trim() }),
          remove: () => {
            setQ('');
            setPage(1);
          },
        }]
      : []),
    ...(categoryId
      ? [{
          id: 'category',
          label: `${t('category')}: ${selectedCategory?.label ?? categoryId}`,
          remove: () => {
            setCategoryId('');
            setPage(1);
          },
        }]
      : []),
    ...(regionId
      ? [{
          id: 'region',
          label: `${t('district')}: ${selectedRegion?.label ?? regionId}`,
          remove: () => {
            setRegionId('');
            setPage(1);
          },
        }]
      : []),
    ...(universityId
      ? [{
          id: 'university',
          label: `${t('university')}: ${selectedUniversity?.label ?? universityId}`,
          remove: () => {
            setUniversityId('');
            setPage(1);
          },
        }]
      : []),
    ...(developmentStage
      ? [{
          id: 'stage',
          label: `${t('developmentStage')}: ${readableLabel(developmentStage)}`,
          remove: () => {
            setDevelopmentStage('');
            setPage(1);
          },
        }]
      : []),
    ...(innovationType
      ? [{
          id: 'type',
          label: `${t('innovationType')}: ${readableLabel(innovationType)}`,
          remove: () => {
            setInnovationType('');
            setPage(1);
          },
        }]
      : []),
  ];

  return (
    <div className="container-page py-10">
      <div className="flex flex-col gap-2 border-b border-ink-100 pb-6">
        <h1 className="font-display text-3xl font-extrabold text-ink-900">Innovation Repository</h1>
        <p className="max-w-2xl text-ink-600">
          Search and browse published innovations from across Bangladesh — by category, development stage, or keyword.
        </p>
      </div>

      <div className="mt-7 space-y-4">
        <div
          role="search"
          aria-label={t('searchLabel')}
          className="flex min-w-0 items-center gap-3 rounded-2xl border border-ink-100 bg-white px-4 py-3 shadow-card sm:px-5"
        >
          <Search aria-hidden="true" className="h-5 w-5 shrink-0 text-brand-700" />
          <input
            type="search"
            value={q}
            aria-label={t('searchLabel')}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder={t('searchPlaceholder')}
            className="min-h-11 min-w-0 flex-1 bg-transparent text-base text-ink-900 placeholder:text-ink-400 focus:outline-none"
          />
          {q && (
            <button
              type="button"
              onClick={() => {
                setQ('');
                setPage(1);
              }}
              aria-label={t('clearSearch')}
              className="focus-ring inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-500 hover:bg-ink-50"
            >
              <X aria-hidden="true" className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setFiltersOpen((value) => !value)}
              aria-expanded={filtersOpen}
              className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-xl border border-ink-100 bg-white px-4 text-sm font-semibold text-ink-700 shadow-card sm:hidden"
            >
              <SlidersHorizontal aria-hidden="true" className="h-4 w-4" />
              {t('filters')}
              {activeFilters.length > 0 && <span>({activeFilters.length})</span>}
            </button>

            <label className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-sm text-ink-600 sm:flex-none">
              <span className="shrink-0">{t('sortLabel')}</span>
              <select
                value={sort}
                onChange={(event) => {
                  setSort(event.target.value as RepositorySort);
                  setPage(1);
                }}
                className="focus-ring min-h-11 min-w-0 flex-1 rounded-xl border border-ink-100 bg-white px-3 text-sm text-ink-700 shadow-card sm:w-auto sm:flex-none"
              >
                <option value="newest">{t('sortNewest')}</option>
                <option value="popular">{t('sortPopular')}</option>
                <option value="az">{t('sortAlphabetical')}</option>
              </select>
            </label>
          </div>

          <div role="group" aria-label={t('viewLabel')} className="inline-flex shrink-0 rounded-xl border border-ink-100 bg-white p-1 shadow-card">
            <button
              type="button"
              aria-label={t('gridView')}
              aria-pressed={viewMode === 'grid'}
              onClick={() => setViewMode('grid')}
              className={clsx(
                'focus-ring inline-flex h-9 w-10 items-center justify-center rounded-lg transition',
                viewMode === 'grid' ? 'bg-brand-50 text-brand-800' : 'text-ink-500 hover:bg-ink-50',
              )}
            >
              <Grid2X2 aria-hidden="true" className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label={t('listView')}
              aria-pressed={viewMode === 'list'}
              onClick={() => setViewMode('list')}
              className={clsx(
                'focus-ring inline-flex h-9 w-10 items-center justify-center rounded-lg transition',
                viewMode === 'list' ? 'bg-brand-50 text-brand-800' : 'text-ink-500 hover:bg-ink-50',
              )}
            >
              <List aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[260px_1fr]">
        <aside
          className={clsx(
            'min-w-0 space-y-5 rounded-2xl border border-ink-100 bg-white p-5 shadow-card',
            filtersOpen ? 'block' : 'hidden',
            'sm:block',
          )}
        >
          <h2 className="text-sm font-bold uppercase tracking-wide text-ink-500">{t('filters')}</h2>
          <SearchableFilterDropdown
            id="repository-category-filter"
            label={t('category')}
            placeholder={t('allCategories')}
            searchPlaceholder={t('searchCategories')}
            noResults={t('noMatchingOptions')}
            value={categoryId}
            options={categoryOptions}
            onChange={(value) => {
              setCategoryId(value);
              setPage(1);
            }}
          />
          <SearchableFilterDropdown
            id="repository-district-filter"
            label={t('district')}
            placeholder={t('allDistricts')}
            searchPlaceholder={t('searchDistricts')}
            noResults={t('noMatchingOptions')}
            value={regionId}
            options={regionOptions}
            onChange={(value) => {
              setRegionId(value);
              setPage(1);
            }}
          />
          <SearchableFilterDropdown
            id="repository-university-filter"
            label={t('university')}
            placeholder={t('allUniversities')}
            searchPlaceholder={t('searchUniversities')}
            noResults={t('noMatchingOptions')}
            value={universityId}
            options={universityOptions}
            onChange={(value) => {
              setUniversityId(value);
              setPage(1);
            }}
          />
          <SearchableFilterDropdown
            id="repository-stage-filter"
            label={t('developmentStage')}
            placeholder={t('allStages')}
            searchPlaceholder={t('searchStages')}
            noResults={t('noMatchingOptions')}
            value={developmentStage}
            options={stageOptions}
            onChange={(value) => {
              setDevelopmentStage(value);
              setPage(1);
            }}
          />
          <SearchableFilterDropdown
            id="repository-type-filter"
            label={t('innovationType')}
            placeholder={t('allTypes')}
            searchPlaceholder={t('searchTypes')}
            noResults={t('noMatchingOptions')}
            value={innovationType}
            options={typeOptions}
            onChange={(value) => {
              setInnovationType(value);
              setPage(1);
            }}
          />
        </aside>

        <div className="min-w-0">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <p role="status" aria-live="polite" aria-busy={isFetching || undefined} className="text-sm font-medium text-ink-600">
              {isLoading ? tCommon('loading') : t('resultsCount', { count: data?.total ?? 0 })}
            </p>
          </div>

          {activeFilters.length > 0 && (
            <div className="mb-5 flex flex-wrap items-center gap-2" aria-label={t('activeFilters')}>
              {activeFilters.map((filter) => (
                <button
                  key={filter.id}
                  type="button"
                  aria-label={t('removeFilter', { filter: filter.label })}
                  onClick={filter.remove}
                  className="focus-ring inline-flex max-w-full items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-medium text-brand-800 transition hover:border-brand-300"
                >
                  <span className="max-w-[220px] truncate">{filter.label}</span>
                  <X aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                </button>
              ))}
              <button
                type="button"
                onClick={clearAllFilters}
                className="focus-ring rounded-full px-3 py-1.5 text-xs font-semibold text-brand-700 underline-offset-2 hover:underline"
              >
                {t('clearAllFilters')}
              </button>
            </div>
          )}

          {!isLoading && data?.items.length === 0 && (
            <div className="rounded-2xl border border-dashed border-ink-200 bg-white p-12 text-center text-ink-500">
              {tCommon('noResults')}
            </div>
          )}

          <ul
            aria-busy={isFetching || undefined}
            className={clsx(
              viewMode === 'grid' ? 'grid gap-6 sm:grid-cols-2 xl:grid-cols-3' : 'grid grid-cols-1 gap-4',
              isFetching && 'opacity-60 transition-opacity',
            )}
          >
            {data?.items.map((innovation, i) => (
              <li key={innovation.id} className="flex min-w-0">
                <InnovationCard
                  innovation={innovation}
                  index={i}
                  layout={viewMode}
                  detailsLabel={t('viewDetails')}
                  className="min-w-0 flex-1"
                />
              </li>
            ))}
          </ul>

          {data && data.totalPages > 1 && (
            <div className="mt-10 flex items-center justify-center gap-2">
              {Array.from({ length: data.totalPages }).map((_, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={t('pageNumber', { page: i + 1 })}
                  aria-current={page === i + 1 ? 'page' : undefined}
                  onClick={() => setPage(i + 1)}
                  className={clsx(
                    'focus-ring h-9 w-9 rounded-full text-sm font-semibold transition',
                    page === i + 1 ? 'bg-ink-900 text-white' : 'text-ink-600 hover:bg-ink-50',
                  )}
                >
                  {i + 1}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
