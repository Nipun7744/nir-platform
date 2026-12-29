'use client';

import Image from 'next/image';
import { useLocale } from 'next-intl';
import clsx from 'clsx';
import { ArrowRight } from 'lucide-react';
import { textLang } from '@/lib/text-lang';
import { Link } from '@/i18n/navigation';
import { CategoryIcon } from './category-icon';
import { StagePill } from './stage-pill';
import type { InnovationCardDto } from '@/hooks/use-content';

const GRADIENTS = ['from-nirgreen-deep/90 to-navy/90', 'from-amber/90 to-navy-2/90', 'from-navy-2/90 to-nirgreen-dark/90'];

export function InnovationCard({
  innovation,
  index = 0,
  className,
  layout,
  detailsLabel,
}: {
  innovation: InnovationCardDto;
  index?: number;
  className?: string;
  layout?: 'grid' | 'list';
  detailsLabel?: string;
}) {
  // Card text is stored in English; on the Bangla site mark it lang="en" so screen readers read it
  // with English pronunciation (WCAG 3.1.2). Detected from the text, so Bangla typed into the
  // English fields is left alone. No visual change.
  const locale = useLocale();
  const independent = 'Independent innovator';
  const photo = innovation.attachments?.find((a) => a.kind === 'PHOTO');
  const gradient = GRADIENTS[index % GRADIENTS.length];
  const isRepositoryCard = layout !== undefined;
  const categoryName = locale === 'bn' ? innovation.category.nameBn : innovation.category.nameEn;

  return (
    <Link
      href={`/repository/${innovation.slug}`}
      className={clsx(
        isRepositoryCard
          ? 'focus-ring group flex h-full flex-col overflow-hidden rounded-[18px] border border-greenline bg-white shadow-card transition-all duration-200 hover:border-nirgreen/40 hover:shadow-soft motion-safe:hover:-translate-y-1 motion-reduce:transition-none'
          : 'focus-ring group flex flex-col overflow-hidden rounded-[18px] border border-greenline bg-white shadow-card transition hover:-translate-y-1 hover:shadow-[0_2px_6px_rgba(19,36,63,.08),0_20px_48px_-16px_rgba(19,36,63,.24)]',
        layout === 'list' && 'sm:flex-row',
        className,
      )}
    >
      <div
        className={clsx(
          'relative aspect-[16/10] overflow-hidden bg-mist-2',
          layout === 'list' && 'sm:w-64 sm:shrink-0',
        )}
      >
        {photo ? (
          <Image
            src={photo.url}
            alt=""
            fill
            sizes={layout === 'list' ? '(min-width: 640px) 256px, 100vw' : '380px'}
            className={clsx(
              'object-cover',
              isRepositoryCard
                ? 'transition duration-300 ease-out motion-safe:group-hover:scale-[1.04] motion-reduce:transition-none'
                : 'transition duration-[400ms] ease-out group-hover:scale-[1.04]',
            )}
          />
        ) : (
          <div className={`flex h-full w-full items-end bg-gradient-to-br p-4 ${gradient}`}>
            <CategoryIcon name={innovation.category.icon} className="absolute right-4 top-4 h-8 w-8 text-white/40" />
          </div>
        )}
        <StagePill stage={innovation.developmentStage} className="absolute left-3.5 top-3.5" />
      </div>
      {isRepositoryCard ? (
        <div className="flex min-w-0 flex-1 flex-col gap-3 p-5 sm:p-6">
          <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-slate" lang="en">
            {innovation.innovationCode}
          </span>
          <span
            className="inline-flex max-w-full items-center gap-1.5 self-start rounded-full bg-mist px-2.5 py-1 text-xs font-semibold text-nirgreen-deep"
            lang={textLang(categoryName, locale)}
          >
            <CategoryIcon name={innovation.category.icon} className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{categoryName}</span>
          </span>
          <h3
            className="line-clamp-2 font-display text-lg font-bold leading-snug text-navy transition-colors group-hover:text-nirgreen-dark"
            lang={textLang(innovation.titleEn, locale)}
          >
            {innovation.titleEn}
          </h3>
          <p className="m-0 line-clamp-3 text-sm leading-relaxed text-slate" lang={textLang(innovation.summaryEn, locale)}>
            {innovation.summaryEn}
          </p>
          <div className="mt-auto flex min-w-0 items-center justify-between gap-3 pt-1 text-xs">
            <span
              className="min-w-0 truncate text-slate"
              lang={textLang(innovation.organization?.name ?? independent, locale)}
            >
              {innovation.organization?.name ?? independent}
            </span>
            {detailsLabel && (
              <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-nirgreen-deep">
                {detailsLabel}
                <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
              </span>
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col gap-2.5 p-[22px_24px_24px]" style={{ padding: '22px 24px 24px' }}>
          <span className="font-mono text-xs uppercase tracking-[0.08em] text-slate" lang={textLang(innovation.category.nameEn, locale)}>
            {innovation.innovationCode} · {innovation.category.nameEn}
          </span>
          <h3 className="font-display text-xl font-bold leading-[1.25] text-navy group-hover:text-nirgreen-dark" lang={textLang(innovation.titleEn, locale)}>
            {innovation.titleEn}
          </h3>
          <p className="m-0 line-clamp-3 text-sm text-slate" lang={textLang(innovation.summaryEn, locale)}>
            {innovation.summaryEn}
          </p>
          <div className="mt-auto flex flex-wrap gap-3.5 pt-1 text-xs text-slate">
            <span lang={textLang(innovation.organization?.name ?? independent, locale)}>{innovation.organization?.name ?? independent}</span>
          </div>
        </div>
      )}
    </Link>
  );
}
