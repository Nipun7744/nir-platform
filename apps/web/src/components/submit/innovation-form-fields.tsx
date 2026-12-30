'use client';

import { useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { AlertCircle, ChevronDown, GraduationCap } from 'lucide-react';
import clsx from 'clsx';
import type { UniversityDto } from '@/hooks/use-content';

const INNOVATION_TYPES = ['PRODUCT', 'PROCESS', 'SERVICE', 'DIGITAL_SOLUTION', 'TECHNOLOGY', 'POLICY_INNOVATION', 'RESEARCH_OUTPUT'];
const IP_STATUSES = ['NONE', 'PATENTED', 'PATENT_PENDING', 'UNDER_PROCESSING'];
const FUNDING_SOURCES = ['A2I_INNOVATION_FUND', 'GOVERNMENT', 'DEVELOPMENT_PARTNER', 'PRIVATE_INVESTMENT', 'SELF_FUNDED'];

type CategoryOption = { id: string; nameEn: string; nameBn: string };

export const NOT_APPLICABLE_UNIVERSITY = '__NOT_APPLICABLE__';

function SearchableUniversitySelect({
  value,
  universities,
  locale,
  onChange,
}: {
  value: string;
  universities: UniversityDto[];
  locale: string;
  onChange: (value: string) => void;
}) {
  const t = useTranslations('submitForm');
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);
  const choices = [
    { id: '', label: t('universityNoSelection'), type: 'OTHER' as const },
    { id: NOT_APPLICABLE_UNIVERSITY, label: t('universityNotApplicable'), type: 'OTHER' as const },
    ...universities
      .filter((university) =>
        [university.nameEn, university.nameBn, ...university.aliases]
          .filter(Boolean)
          .some((value) => value!.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())),
      )
      .map((university) => ({
        id: university.id,
        label: locale === 'bn' && university.nameBn ? university.nameBn : university.nameEn,
        type: university.type,
        university,
      })),
  ];
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const visibleChoices = normalizedQuery
    ? choices.filter((choice) => {
        const searchTerms = [
          choice.label,
          ...('university' in choice
            ? [choice.university.nameEn, choice.university.nameBn, ...choice.university.aliases]
            : []),
        ];
        return searchTerms
          .filter(Boolean)
          .some((value) => value!.toLocaleLowerCase().includes(normalizedQuery));
      })
    : choices;
  const selectedUniversity = universities.find((university) => university.id === value);
  const selectedLabel = value === NOT_APPLICABLE_UNIVERSITY
    ? t('universityNotApplicable')
    : selectedUniversity
      ? locale === 'bn' && selectedUniversity.nameBn ? selectedUniversity.nameBn : selectedUniversity.nameEn
      : '';
  const listboxId = 'innovation-university-options';
  const choose = (choice: (typeof choices)[number]) => {
    onChange(choice.id);
    setOpen(false);
    setQuery('');
    setActiveIndex(-1);
  };
  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      setOpen(false);
      setQuery('');
      setActiveIndex(-1);
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        setQuery('');
        setActiveIndex(-1);
      } else {
        setActiveIndex((index) => Math.min(index + 1, visibleChoices.length - 1));
      }
    } else if (event.key === 'ArrowUp' && open) {
      event.preventDefault();
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === 'Enter' && open && visibleChoices[activeIndex]) {
      event.preventDefault();
      choose(visibleChoices[activeIndex]);
    }
  };
  const renderChoices = (type: 'OTHER' | 'PUBLIC' | 'PRIVATE') => {
    const groupChoices = visibleChoices
      .map((choice, index) => ({ choice, index }))
      .filter(({ choice }) => choice.type === type);
    if (!groupChoices.length) return null;
    return (
      <li role="group" aria-label={type === 'OTHER' ? t('universityOtherGroup') : t(type === 'PUBLIC' ? 'publicUniversities' : 'privateUniversities')} key={type}>
        <div className="px-3 pb-1 pt-2 text-[11px] font-bold uppercase tracking-wide text-ink-400">
          {type === 'OTHER' ? t('universityOtherGroup') : t(type === 'PUBLIC' ? 'publicUniversities' : 'privateUniversities')}
        </div>
        {groupChoices.map(({ choice, index }) => {
          const noticeCount = choice.type === 'OTHER' ? 0 : choice.university?.notices?.length ?? 0;
          return (
            <div
              id={`${listboxId}-${index}`}
              key={choice.id || 'no-selection'}
              role="option"
              aria-selected={value === choice.id}
              onPointerMove={() => setActiveIndex(index)}
              onPointerDown={(event) => event.preventDefault()}
              onClick={() => choose(choice)}
              className={`cursor-pointer px-3 py-2.5 text-sm ${
                index === activeIndex ? 'bg-brand-50 text-brand-800' : 'text-ink-700 hover:bg-ink-50'
              }`}
            >
              <span>{choice.label}</span>
              {noticeCount > 0 && (
                <span className="ml-2 inline-flex items-center gap-1 text-xs text-amber-deep" title={t('universityNoticeAvailable')}>
                  <AlertCircle aria-hidden="true" className="h-3.5 w-3.5" />
                  {t('universityNoticeAvailable')}
                </span>
              )}
            </div>
          );
        })}
      </li>
    );
  };

  return (
    <div>
      <div className="relative">
        <input
          ref={inputRef}
          id="innovation-university"
          type="text"
          role="combobox"
          autoComplete="off"
          aria-autocomplete="list"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={open ? listboxId : undefined}
          aria-activedescendant={open && activeIndex >= 0 ? `${listboxId}-${activeIndex}` : undefined}
          value={open ? query : selectedLabel}
          placeholder={t('universitySearchPlaceholder')}
          onFocus={() => {
            setOpen(true);
            setQuery('');
            setActiveIndex(-1);
          }}
          onBlur={() => {
            setOpen(false);
            setQuery('');
            setActiveIndex(-1);
          }}
          onChange={(event) => {
            setQuery(event.target.value);
            setActiveIndex(-1);
          }}
          onKeyDown={handleKeyDown}
          className="focus-ring w-full rounded-lg border border-ink-100 bg-white px-3 py-2.5 pl-10 pr-9 text-sm"
        />
        <GraduationCap aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-700" />
        <ChevronDown
          aria-hidden="true"
          className={clsx(
            'pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400 transition-transform',
            open && 'rotate-180',
          )}
        />
        {open && (
          <ul
            id={listboxId}
            role="listbox"
            aria-label={t('universityFieldLabel')}
            className="absolute z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-lg border border-ink-100 bg-white py-1 shadow-lg"
          >
            {visibleChoices.length > 0 ? (
              <>
                {renderChoices('OTHER')}
                {renderChoices('PUBLIC')}
                {renderChoices('PRIVATE')}
              </>
            ) : query.trim() ? (
              <li role="presentation" className="px-3 py-2.5 text-sm text-ink-500">
                <span role="status">{t('noMatchingUniversities')}</span>
              </li>
            ) : (
              renderChoices('OTHER')
            )}
          </ul>
        )}
      </div>
      {selectedUniversity?.notices?.length ? (
        <div className="mt-2 space-y-1 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900" role="note">
          {selectedUniversity.notices.map((notice, index) => (
            <p key={`${notice.title}-${index}`}>
              <span className="font-semibold">{notice.title}:</span> {notice.description}
            </p>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function readableLabel(value: string) {
  return value.toLowerCase().split('_').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
}

function SearchableCategorySelect({
  value,
  categories,
  locale,
  onChange,
}: {
  value: string;
  categories: CategoryOption[];
  locale: string;
  onChange: (value: string) => void;
}) {
  const t = useTranslations('submitForm');
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);
  const selectedLabel = categories.find((category) => category.id === value);
  const getLabel = (category: CategoryOption) => locale === 'bn' ? category.nameBn : category.nameEn;
  const filteredCategories = categories.filter((category) =>
    getLabel(category).toLowerCase().includes(query.trim().toLowerCase()),
  );
  const listboxId = 'innovation-category-options';

  const choose = (category: CategoryOption) => {
    onChange(category.id);
    setOpen(false);
    setQuery('');
    setActiveIndex(-1);
    inputRef.current?.setCustomValidity('');
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      setOpen(false);
      setQuery('');
      setActiveIndex(-1);
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        setQuery('');
        setActiveIndex(-1);
      } else if (filteredCategories.length) {
        setActiveIndex((index) => (index < 0 ? 0 : Math.min(index + 1, filteredCategories.length - 1)));
      }
    } else if (event.key === 'ArrowUp' && open && filteredCategories.length) {
      event.preventDefault();
      setActiveIndex((index) => (index < 0 ? filteredCategories.length - 1 : Math.max(index - 1, 0)));
    } else if (event.key === 'Enter' && open && filteredCategories[activeIndex]) {
      event.preventDefault();
      choose(filteredCategories[activeIndex]);
    }
  };

  return (
    <div className="relative">
      <input
        ref={inputRef}
        id="innovation-category"
        type="text"
        role="combobox"
        autoComplete="off"
        required={!value}
        aria-required="true"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-activedescendant={
          open && activeIndex >= 0 && filteredCategories[activeIndex] ? `${listboxId}-${activeIndex}` : undefined
        }
        value={open ? query : selectedLabel ? getLabel(selectedLabel) : ''}
        placeholder={t('searchPlaceholder')}
        onFocus={() => {
          setOpen(true);
          setQuery('');
          setActiveIndex(-1);
          inputRef.current?.setCustomValidity('');
        }}
        onBlur={() => setOpen(false)}
        onChange={(event) => {
          setQuery(event.target.value);
          setActiveIndex(-1);
          event.currentTarget.setCustomValidity(
            !value && event.currentTarget.value ? t('categoryRequired') : '',
          );
        }}
        onKeyDown={handleKeyDown}
        className="focus-ring w-full rounded-lg border border-ink-100 bg-white px-3 py-2.5 pr-9 text-sm"
      />
      <ChevronDown
        aria-hidden="true"
        className={clsx(
          'pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400 transition-transform',
          open && 'rotate-180',
        )}
      />
      {open && (
        <ul
          id={listboxId}
          role="listbox"
          className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-ink-100 bg-white py-1 shadow-lg"
        >
          {filteredCategories.length ? (
            filteredCategories.map((category, index) => (
              <li
                id={`${listboxId}-${index}`}
                key={category.id}
                role="option"
                aria-selected={value === category.id}
                onPointerMove={() => setActiveIndex(index)}
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => choose(category)}
                className={`cursor-pointer px-3 py-2.5 text-sm ${
                  index === activeIndex ? 'bg-brand-50 text-brand-800' : 'text-ink-700 hover:bg-ink-50'
                }`}
              >
                {getLabel(category)}
              </li>
            ))
          ) : (
            <li role="presentation" className="px-3 py-2.5 text-sm text-ink-500">
              <span role="status">{t('noMatchingCategories')}</span>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

export type InnovationFormState = {
  titleEn: string;
  summaryEn: string;
  problemStatement: string;
  proposedSolution: string;
  objectives: string;
  keyFeatures: string;
  targetBeneficiaries: string;
  impact: string;
  innovationType: string;
  categoryId: string;
  universityId: string;
  regionId: string;
  ipStatus: string;
  fundingSource: string;
  technologyReadinessLevel: string;
  ministryCycleId: string;
  mentorshipNeeded: boolean;
  fundingNeeded: boolean;
  recognitionNeeded: boolean;
};

export const EMPTY_INNOVATION_FORM: InnovationFormState = {
  titleEn: '',
  summaryEn: '',
  problemStatement: '',
  proposedSolution: '',
  objectives: '',
  keyFeatures: '',
  targetBeneficiaries: '',
  impact: '',
  innovationType: 'PRODUCT',
  categoryId: '',
  universityId: '',
  regionId: '',
  ipStatus: 'NONE',
  fundingSource: '',
  technologyReadinessLevel: '',
  ministryCycleId: '',
  mentorshipNeeded: false,
  fundingNeeded: false,
  recognitionNeeded: false,
};

/**
 * The full innovation submission field set — shared between `/submit` (create) and
 * `/dashboard/innovations/[id]/edit` (R-002) so the two never drift. Every field here is a field
 * that was already editable at creation time; nothing new was added for edit mode.
 */
export function InnovationFormFields({
  form,
  setForm,
  categories,
  universities,
  regions,
  isMinistryFocalPoint,
  cycles,
  profile,
  searchableCategory = false,
}: {
  form: InnovationFormState;
  setForm: (updater: (f: InnovationFormState) => InnovationFormState) => void;
  categories: CategoryOption[] | undefined;
  universities: UniversityDto[] | undefined;
  regions: { id: string; nameEn: string; nameBn: string }[] | undefined;
  isMinistryFocalPoint: boolean;
  cycles: { id: string; year: number }[] | undefined;
  profile: any;
  searchableCategory?: boolean;
}) {
  const locale = useLocale();
  const t = useTranslations('submitForm');

  const set = (key: keyof InnovationFormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const setChecked = (key: keyof InnovationFormState) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.checked }));

  return (
    <>
      <div>
        <label className="mb-1 block text-sm font-medium text-ink-700">Innovation title *</label>
        <input required value={form.titleEn} onChange={set('titleEn')} className="focus-ring w-full rounded-lg border border-ink-100 px-3 py-2.5 text-sm" />
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium text-ink-700">Summary *</label>
        <textarea required rows={3} value={form.summaryEn} onChange={set('summaryEn')} className="focus-ring w-full rounded-lg border border-ink-100 px-3 py-2.5 text-sm" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="innovation-category" className="mb-1 block text-sm font-medium text-ink-700">Category *</label>
          {searchableCategory ? (
            <SearchableCategorySelect
              value={form.categoryId}
              categories={categories ?? []}
              locale={locale}
              onChange={(categoryId) => setForm((f) => ({ ...f, categoryId }))}
            />
          ) : (
            <select id="innovation-category" required value={form.categoryId} onChange={set('categoryId')} className="focus-ring w-full rounded-lg border border-ink-100 px-3 py-2.5 text-sm">
              <option value="">Select a category</option>
              {categories?.map((c) => (
                <option key={c.id} value={c.id}>{locale === 'bn' ? c.nameBn : c.nameEn}</option>
              ))}
            </select>
          )}
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-ink-700">Innovation type *</label>
          <select required value={form.innovationType} onChange={set('innovationType')} className="focus-ring w-full rounded-lg border border-ink-100 px-3 py-2.5 text-sm">
            {INNOVATION_TYPES.map((t) => <option key={t} value={t}>{readableLabel(t)}</option>)}
          </select>
        </div>
      </div>

      <div>
        <label htmlFor="innovation-university" className="mb-1 block text-sm font-medium text-ink-700">
          {t('universityFieldLabel')}
        </label>
        <SearchableUniversitySelect
          value={form.universityId}
          universities={universities ?? []}
          locale={locale}
          onChange={(universityId) => setForm((f) => ({ ...f, universityId }))}
        />
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium text-ink-700">Problem statement *</label>
        <textarea required rows={3} value={form.problemStatement} onChange={set('problemStatement')} className="focus-ring w-full rounded-lg border border-ink-100 px-3 py-2.5 text-sm" />
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium text-ink-700">Proposed solution *</label>
        <textarea required rows={3} value={form.proposedSolution} onChange={set('proposedSolution')} className="focus-ring w-full rounded-lg border border-ink-100 px-3 py-2.5 text-sm" />
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium text-ink-700">Objectives</label>
        <textarea rows={2} value={form.objectives} onChange={set('objectives')} className="focus-ring w-full rounded-lg border border-ink-100 px-3 py-2.5 text-sm" />
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium text-ink-700">Key features</label>
        <textarea rows={2} value={form.keyFeatures} onChange={set('keyFeatures')} className="focus-ring w-full rounded-lg border border-ink-100 px-3 py-2.5 text-sm" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm font-medium text-ink-700">Target beneficiaries</label>
          <textarea rows={3} value={form.targetBeneficiaries} onChange={set('targetBeneficiaries')} className="focus-ring w-full rounded-lg border border-ink-100 px-3 py-2.5 text-sm" />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-ink-700">Impact</label>
          <textarea rows={3} value={form.impact} onChange={set('impact')} className="focus-ring w-full rounded-lg border border-ink-100 px-3 py-2.5 text-sm" />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label className="mb-1 block text-sm font-medium text-ink-700">Region</label>
          <select value={form.regionId} onChange={set('regionId')} className="focus-ring w-full rounded-lg border border-ink-100 px-3 py-2.5 text-sm">
            <option value="">—</option>
            {regions?.map((r) => <option key={r.id} value={r.id}>{locale === 'bn' ? r.nameBn : r.nameEn}</option>)}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-ink-700">IP status</label>
          <select value={form.ipStatus} onChange={set('ipStatus')} className="focus-ring w-full rounded-lg border border-ink-100 px-3 py-2.5 text-sm">
            {IP_STATUSES.map((s) => <option key={s} value={s}>{readableLabel(s)}</option>)}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-ink-700">TRL (1-9)</label>
          <input type="number" min={1} max={9} value={form.technologyReadinessLevel} onChange={set('technologyReadinessLevel')} className="focus-ring w-full rounded-lg border border-ink-100 px-3 py-2.5 text-sm" />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="flex items-center gap-2 rounded-lg border border-ink-100 px-3 py-2.5 text-sm text-ink-700">
          <input
            type="checkbox"
            checked={form.recognitionNeeded}
            onChange={setChecked('recognitionNeeded')}
            className="focus-ring h-4 w-4 rounded border-ink-300 text-brand-600"
          />
          Recognition needed
        </label>
        <label className="flex items-center gap-2 rounded-lg border border-ink-100 px-3 py-2.5 text-sm text-ink-700">
          <input
            type="checkbox"
            checked={form.mentorshipNeeded}
            onChange={setChecked('mentorshipNeeded')}
            className="focus-ring h-4 w-4 rounded border-ink-300 text-brand-600"
          />
          Mentorship needed
        </label>
        <label className="flex items-center gap-2 rounded-lg border border-ink-100 px-3 py-2.5 text-sm text-ink-700">
          <input
            type="checkbox"
            checked={form.fundingNeeded}
            onChange={(e) => {
              const checked = e.target.checked;
              setForm((f) => ({ ...f, fundingNeeded: checked, fundingSource: checked ? f.fundingSource : '' }));
            }}
            className="focus-ring h-4 w-4 rounded border-ink-300 text-brand-600"
          />
          Funding needed
        </label>
      </div>

      {form.fundingNeeded && (
        <div>
          <label className="mb-1 block text-sm font-medium text-ink-700">Funding source</label>
          <select value={form.fundingSource} onChange={set('fundingSource')} className="focus-ring w-full rounded-lg border border-ink-100 px-3 py-2.5 text-sm">
            <option value="">—</option>
            {FUNDING_SOURCES.map((s) => <option key={s} value={s}>{readableLabel(s)}</option>)}
          </select>
        </div>
      )}

      {isMinistryFocalPoint && (
        <div className="rounded-lg border border-brand-200 bg-brand-50/50 p-4">
          <label className="mb-1 block text-sm font-medium text-ink-700">
            Ministry annual submission cycle
          </label>
          <select value={form.ministryCycleId} onChange={set('ministryCycleId')} className="focus-ring w-full rounded-lg border border-ink-100 px-3 py-2.5 text-sm">
            <option value="">Not part of a ministry cycle</option>
            {cycles?.map((c) => <option key={c.id} value={c.id}>{c.year} cycle</option>)}
          </select>
          <p className="mt-1 text-xs text-ink-500">
            Tags this innovation to your ministry ({profile?.ministryProfile ? 'linked' : 'complete your ministry registration first'}) and the selected annual cycle.
          </p>
        </div>
      )}
    </>
  );
}
