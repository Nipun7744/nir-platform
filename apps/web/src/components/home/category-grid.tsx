'use client';

import { ArrowRight } from 'lucide-react';
import { useTranslations, useLocale } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { useCategories, usePublicBreakdown } from '@/hooks/use-content';
import { CategoryIcon } from '@/components/ui/category-icon';

const INITIAL_CATEGORY_COUNT = 8;

export function CategoryGrid() {
  const t = useTranslations('home.categories');
  const locale = useLocale();
  const { data: categories } = useCategories();
  const { data: breakdown } = usePublicBreakdown();

  const countFor = (categoryId: string) =>
    breakdown?.byCategory.find((category) => category.categoryId === categoryId)?.count ?? 0;
  const visibleCategories = categories?.slice(0, INITIAL_CATEGORY_COUNT) ?? [];

  return (
    <section
      className="bg-white py-16 sm:py-20"
      style={{ backgroundImage: 'radial-gradient(640px 300px at 100% 0%, rgba(0,168,107,.05), transparent 70%)' }}
      aria-labelledby="home-categories-title"
    >
      <div className="container-page">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-5 sm:mb-10">
          <div className="max-w-2xl">
            <h2 id="home-categories-title" className="font-display text-3xl font-bold text-navy sm:text-4xl">
              {t('title')}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate sm:text-base">
              {t('subtitle')}
            </p>
          </div>
          {(categories?.length ?? 0) > INITIAL_CATEGORY_COUNT && (
            <Link
              href="/repository"
              className="focus-ring inline-flex items-center gap-2 rounded-full border border-greenline px-4 py-2.5 text-sm font-semibold text-nirgreen-deep transition-colors hover:border-nirgreen-deep hover:bg-mist motion-reduce:transition-none"
            >
              {t('cta')}
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Link>
          )}
        </div>

        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 lg:gap-5">
          {visibleCategories.map((category) => {
            const count = countFor(category.id);
            return (
              <li key={category.id} className="min-w-0">
                <Link
                  href={`/repository?categoryId=${category.id}`}
                  className="focus-ring group flex min-h-[200px] h-full flex-col items-center rounded-2xl border border-greenline bg-white p-4 text-center shadow-card transition-all duration-300 ease-out hover:border-nirgreen-deep/40 hover:bg-mist/40 hover:shadow-glow motion-safe:hover:-translate-y-1 motion-reduce:transition-none sm:min-h-[216px] sm:p-5"
                >
                  <span className="mb-4 flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-greenline bg-mist text-nirgreen-deep transition-colors group-hover:border-nirgreen-deep/30 group-hover:bg-mist-2 motion-reduce:transition-none">
                    <CategoryIcon name={category.icon} className="h-6 w-6" />
                  </span>
                  <span className="font-display text-base font-semibold leading-snug text-navy">
                    {locale === 'bn' ? category.nameBn : category.nameEn}
                  </span>
                  <span className="mt-auto flex items-baseline justify-center gap-2 pt-5">
                    <span aria-hidden="true" className="font-display text-2xl font-bold tabular-nums text-nirgreen-deep">
                      {count}
                    </span>
                    <span aria-hidden="true" className="text-xs text-slate">
                      {t('countUnit', { count })}
                    </span>
                    <span className="sr-only">{t('countLabel', { count })}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
