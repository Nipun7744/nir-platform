'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import clsx from 'clsx';

export interface SearchableFilterOption {
  value: string;
  label: string;
  searchText?: string;
}

interface SearchableFilterDropdownProps {
  id: string;
  label: string;
  placeholder: string;
  searchPlaceholder: string;
  noResults: string;
  value: string;
  options: SearchableFilterOption[];
  onChange: (value: string) => void;
}

export function SearchableFilterDropdown({
  id,
  label,
  placeholder,
  searchPlaceholder,
  noResults,
  value,
  options,
  onChange,
}: SearchableFilterDropdownProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);
  const selectedLabel = options.find((option) => option.value === value)?.label ?? '';
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const filteredOptions = options.filter((option) =>
    `${option.label} ${option.searchText ?? ''}`.toLocaleLowerCase().includes(normalizedQuery),
  );

  const selectOption = (option: SearchableFilterOption) => {
    onChange(option.value);
    setOpen(false);
    setQuery('');
    setActiveIndex(-1);
  };

  return (
    <div className="relative min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-ink-500">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type="text"
          role="combobox"
          autoComplete="off"
          aria-autocomplete="list"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={`${id}-options`}
          aria-activedescendant={open && activeIndex >= 0 ? `${id}-option-${activeIndex}` : undefined}
          value={open ? query : selectedLabel}
          placeholder={open ? searchPlaceholder : placeholder}
          className="focus-ring min-h-11 w-full rounded-xl border border-ink-100 bg-white px-3 py-2 pr-10 text-sm text-ink-700 shadow-card placeholder:text-ink-400"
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
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              setOpen(false);
              setQuery('');
              setActiveIndex(-1);
              return;
            }

            if (event.key === 'ArrowDown') {
              event.preventDefault();
              setOpen(true);
              setActiveIndex((current) => Math.min(current + 1, filteredOptions.length - 1));
              return;
            }

            if (event.key === 'ArrowUp') {
              event.preventDefault();
              setOpen(true);
              setActiveIndex((current) =>
                current <= 0 ? filteredOptions.length - 1 : current - 1,
              );
              return;
            }

            if (event.key === 'Enter' && open) {
              event.preventDefault();
              const activeOption = filteredOptions[activeIndex];
              if (activeOption) selectOption(activeOption);
            }
          }}
        />
        <ChevronDown
          aria-hidden="true"
          className={clsx(
            'pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400 transition-transform',
            open && 'rotate-180',
          )}
        />
      </div>

      {open && (
        <ul
          id={`${id}-options`}
          role="listbox"
          aria-label={label}
          className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-xl border border-ink-100 bg-white p-1 shadow-soft"
        >
          {filteredOptions.length > 0 ? (
            filteredOptions.map((option, index) => (
              <li
                key={option.value}
                id={`${id}-option-${index}`}
                role="option"
                aria-selected={value === option.value}
                className={clsx(
                  'cursor-pointer rounded-lg px-3 py-2 text-sm text-ink-700',
                  activeIndex === index
                    ? 'bg-brand-50 text-brand-800'
                    : 'hover:bg-ink-50',
                )}
                onPointerMove={() => setActiveIndex(index)}
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => selectOption(option)}
              >
                {option.label}
              </li>
            ))
          ) : (
            <li role="presentation" className="px-3 py-2 text-sm text-ink-500">
              <span role="status">{noResults}</span>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
