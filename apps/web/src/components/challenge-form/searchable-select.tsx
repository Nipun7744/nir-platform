'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { Check, ChevronDown, Search, X } from 'lucide-react';

/** Dropdowns with more options than this get the type-to-search combobox; shorter ones stay native. */
export const SEARCHABLE_MIN_OPTIONS = 10;

/** Lower-case and strip accents/punctuation so "chattogram", "Chattogram," and "Chattōgram" match. */
const fold = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[.,()&'’\-–]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Searchable single-choice dropdown (ARIA 1.2 combobox + listbox) for long option lists such as
 * universities. The stored value is the English option, exactly like the native <select> it
 * replaces; only the visible text is localized. Every word typed must appear somewhere in the
 * option (in English or in its translation), so "dhaka univ" finds "University of Dhaka".
 */
export function SearchableSelect({
  id,
  value,
  options,
  optionLabel,
  onChange,
  disabled,
  invalid,
  describedBy,
  className,
}: {
  id: string;
  value: string;
  options: string[];
  optionLabel: (o: string) => string;
  onChange: (v: string) => void;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
  className?: string;
}) {
  const t = useTranslations('challenges.form');
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);

  const indexed = useMemo(
    () => options.map((o) => ({ value: o, label: optionLabel(o), haystack: fold(`${o} ${optionLabel(o)}`) })),
    [options, optionLabel],
  );
  const matches = useMemo(() => {
    const words = fold(query).split(' ').filter(Boolean);
    return words.length ? indexed.filter((o) => words.every((w) => o.haystack.includes(w))) : indexed;
  }, [indexed, query]);

  const selectedLabel = value ? optionLabel(value) : '';

  const openList = () => {
    if (disabled || open) return;
    setQuery('');
    const i = indexed.findIndex((o) => o.value === value);
    setActive(Math.max(0, i));
    setOpen(true);
  };
  const close = () => {
    setOpen(false);
    setQuery('');
  };
  const choose = (v: string) => {
    onChange(v);
    close();
  };

  // Keep the highlighted option in view while arrowing through a long list.
  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active, open]);

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        if (!open) return openList();
        setActive((i) => Math.min(matches.length - 1, i + 1));
        break;
      case 'ArrowUp':
        e.preventDefault();
        if (!open) return openList();
        setActive((i) => Math.max(0, i - 1));
        break;
      case 'Home':
        if (open) {
          e.preventDefault();
          setActive(0);
        }
        break;
      case 'End':
        if (open) {
          e.preventDefault();
          setActive(Math.max(0, matches.length - 1));
        }
        break;
      case 'Enter':
        if (open) {
          e.preventDefault(); // never submit the form from inside the combobox
          if (matches[active]) choose(matches[active].value);
        }
        break;
      case 'Escape':
        if (open) {
          e.preventDefault();
          close();
        }
        break;
      case 'Tab':
        close();
        break;
    }
  };

  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" aria-hidden />
      <input
        ref={inputRef}
        id={id}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && matches[active] ? `${listId}-${active}` : undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        autoComplete="off"
        disabled={disabled}
        value={open ? query : selectedLabel}
        placeholder={open && selectedLabel ? selectedLabel : t('searchPlaceholder')}
        onFocus={openList}
        onClick={openList}
        onBlur={close}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
          if (!open) setOpen(true);
        }}
        onKeyDown={onKeyDown}
        className={clsx(className, 'bg-white pl-9 pr-16')}
      />
      <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-0.5">
        {value && !disabled && (
          <button
            type="button"
            tabIndex={-1}
            aria-label={t('clearSelection')}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onChange('');
              inputRef.current?.focus();
            }}
            className="rounded p-1 text-ink-400 hover:text-ink-700"
          >
            <X className="h-4 w-4" />
          </button>
        )}
        <ChevronDown className={clsx('h-4 w-4 text-ink-400 transition-transform', open && 'rotate-180')} aria-hidden />
      </div>

      {open && (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          className="absolute z-30 mt-1 max-h-72 w-full overflow-y-auto rounded-lg border border-ink-100 bg-white py-1 text-sm shadow-soft"
        >
          {matches.length === 0 ? (
            <li className="px-3 py-2 text-ink-500" role="presentation">
              {t('noMatches', { query: query.trim() })}
            </li>
          ) : (
            matches.map((o, i) => (
              <li
                key={o.value}
                id={`${listId}-${i}`}
                data-index={i}
                role="option"
                aria-selected={o.value === value}
                onMouseDown={(e) => e.preventDefault()} // keep focus in the input so blur doesn't close first
                onClick={() => choose(o.value)}
                onMouseMove={() => i !== active && setActive(i)}
                className={clsx(
                  'flex cursor-pointer items-start gap-2 px-3 py-2',
                  i === active ? 'bg-brand-50 text-brand-800' : 'text-ink-700',
                )}
              >
                <Check className={clsx('mt-0.5 h-4 w-4 shrink-0', o.value === value ? 'text-brand-600' : 'invisible')} aria-hidden />
                <span>{o.label}</span>
              </li>
            ))
          )}
        </ul>
      )}
      <p className="sr-only" aria-live="polite">
        {open ? t('matchCount', { count: matches.length }) : ''}
      </p>
    </div>
  );
}
