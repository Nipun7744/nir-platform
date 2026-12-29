'use client';

import { useTranslations } from 'next-intl';
import { Building2, HandCoins, Lightbulb, Trophy, Users } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { usePublicStats } from '@/hooks/use-content';
import { AnimatedCounter } from '@/components/ui/animated-counter';
import { GlowSweep } from './glow-sweep';

export function StatsStrip() {
  const t = useTranslations('home.stats');
  const { data } = usePublicStats();

  const items = [
    { key: 'innovations', value: data?.totalInnovations ?? 0, label: t('innovations'), href: '/repository', icon: Lightbulb },
    { key: 'innovators', value: data?.totalInnovators ?? 0, label: t('innovators'), href: '/statistics', icon: Users },
    { key: 'organizations', value: data?.totalOrganizations ?? 0, label: t('organizations'), href: '/statistics', icon: Building2 },
    { key: 'challenges', value: data?.openChallenges ?? 0, label: t('challenges'), href: '/challenges', icon: Trophy },
    { key: 'funded', value: data?.ideasFunded ?? 0, label: t('funded'), href: '/statistics', icon: HandCoins },
  ] as const;

  return (
    <section
      className="relative isolate overflow-hidden bg-navy text-white"
      style={{
        backgroundImage:
          'radial-gradient(760px 260px at 50% 0%, rgba(0,168,107,.14), transparent 75%), radial-gradient(520px 360px at 100% 100%, rgba(0,168,107,.08), transparent 72%)',
      }}
      aria-labelledby="home-stats-title"
    >
      <GlowSweep />
      <div className="container-page py-12 sm:py-16">
        <div className="mx-auto mb-8 max-w-2xl text-center sm:mb-10">
          <h2 id="home-stats-title" className="font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            {t('title')}
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[#B6C5DA] sm:text-base">
            {t('subtitle')}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5 lg:gap-5">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.key}
                href={item.href}
                className="focus-ring group relative isolate flex min-h-[180px] flex-col items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-white/[0.045] p-4 text-center shadow-lg shadow-black/10 transition-all duration-300 hover:border-emerald-200/40 hover:bg-white/[0.075] motion-safe:hover:-translate-y-1 motion-safe:hover:shadow-xl motion-reduce:transition-none sm:p-5"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-[linear-gradient(145deg,rgba(0,168,107,.16),transparent_62%)] opacity-70 transition-opacity duration-300 group-hover:opacity-100 motion-reduce:transition-none"
                />
                <span className="relative z-10 mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-emerald-100/20 bg-emerald-300/10 text-emerald-200">
                  <Icon aria-hidden="true" className="h-6 w-6" />
                </span>
                <b className="relative z-10 block font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
                  <AnimatedCounter value={item.value} />
                </b>
                <span className="relative z-10 mt-1 text-xs font-medium tracking-wide text-[#B6C5DA] sm:text-sm">
                  {item.label}
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
