'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { useChallenges } from '@/hooks/use-content';
import { pickPromotedChallenge } from '@/lib/challenge-dates';
import { useChallengeText } from '@/lib/challenge-i18n';
import { textLang } from '@/lib/text-lang';
import { GlowSweep } from './glow-sweep';

export function ChallengeBanner() {
  const t = useTranslations('home.challenge');
  const tx = useChallengeText();
  const formatBannerDate = (value: string) => tx.date(value, { day: '2-digit', month: 'long', year: 'numeric' }).toUpperCase();
  const { data } = useChallenges();
  // Unlike the popup, the banner still shows a (closed) challenge when none is open.
  const challenge = pickPromotedChallenge(data) ?? data?.[0];

  if (!challenge) return null;
  // The headline shortening below was written for the seeded English strings; Bangla text is shown as entered.
  const bnPrize = tx.locale === 'bn' && challenge.prizeInfoBn?.trim();
  const bnOrganizer = tx.locale === 'bn' && challenge.organizingAgencyBn?.trim();
  const prizeHeadline = bnPrize
    ? challenge.prizeInfoBn!
    : challenge.prizeInfoEn?.split(',')[0].replace('Prototype Development Grant (up to ', '').replace(')', '').toUpperCase();
  const organizerHeadline = bnOrganizer
    ? challenge.organizingAgencyBn!
    : challenge.organizingAgency.replace('Aspire to Innovate (a2i), ', 'a2i · ').toUpperCase();

  return (
    <section
      className="relative isolate overflow-hidden bg-navy py-[88px]"
      style={{
        backgroundImage:
          'radial-gradient(720px 420px at 0% 0%, rgba(0,168,107,.14), transparent 70%), radial-gradient(620px 380px at 100% 100%, rgba(247,183,51,.07), transparent 70%)',
      }}
    >
      <GlowSweep />
      {/* Layout (2026-11-22): from lg up, text + buttons on the left and a "challenge card" on the
          right (16:7 image with the key facts in a glass panel below it), so both columns are the
          same height. Below lg everything stacks in source order: text, card, buttons. */}
      <div className="container-page grid gap-x-14 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] lg:grid-rows-[1fr_auto]">
        <div className="lg:col-start-1 lg:row-start-1 lg:self-end">
          <span className="inline-flex items-center gap-2 rounded-full bg-nirgreen-deep px-3 py-1 text-xs font-semibold uppercase tracking-[0.04em] text-white">
            <span className="relative inline-block h-2 w-2 shrink-0 rounded-full bg-white" aria-hidden="true">
              <span className="absolute -inset-1 animate-live-pulse rounded-full border-[1.5px] border-white" />
            </span>
            {t('openForApplications')}
          </span>
          {/* lang: challenge text falls back to English when no Bangla was entered (WCAG 3.1.2). */}
          <h2 className="my-3.5 font-display text-[2.25rem] font-bold text-white" lang={textLang(tx.title(challenge), tx.locale)}>
            {tx.title(challenge)}
          </h2>
          <p className="max-w-[56ch] text-[#B9C7DE]" lang={textLang(tx.description(challenge), tx.locale)}>
            {tx.description(challenge)}
          </p>
        </div>

        <figure className="relative lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-center">
          {/* Soft green glow behind the card, matching the section's corner glows. */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-6 -z-10 rounded-[32px] opacity-70 blur-2xl"
            style={{ background: 'radial-gradient(60% 60% at 70% 40%, rgba(0,168,107,.28), transparent 70%)' }}
          />
          <div className="overflow-hidden rounded-[18px] bg-white/[0.04] shadow-[0_2px_6px_rgba(19,36,63,.08),0_24px_60px_-18px_rgba(0,168,107,.35)] ring-1 ring-white/10 backdrop-blur-sm">
            {/* 16:7 at every width; object-cover crops to fill without distorting. */}
            <div className="relative aspect-[16/7] w-full">
              <Image
                src={challenge.bannerImageUrl || '/challenges/demo-challenge-banner.jpg'}
                alt=""
                fill
                className="object-cover object-center"
                sizes="(min-width: 1200px) 600px, (min-width: 1024px) 50vw, 100vw"
              />
              <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-navy/55 to-transparent" />
            </div>

            {/* Timeline gets its own full-width row (the date range is long); prize and organizer
                sit side by side below it. */}
            <figcaption className="grid grid-cols-2 border-t border-white/10">
              {challenge.deadline && (
                <div className="col-span-2 min-w-0 border-b border-white/10 px-5 py-4">
                  <b className="block font-mono text-sm text-white">
                    {challenge.startDate && `${formatBannerDate(challenge.startDate)} – `}
                    {formatBannerDate(challenge.deadline)}
                  </b>
                  <span className="mt-1 block text-xs uppercase tracking-[0.08em] text-[#9DB3D6]">
                    {challenge.startDate ? t('timeline') : t('deadline')}
                  </span>
                </div>
              )}
              {prizeHeadline && (
                <div className="min-w-0 border-r border-white/10 px-5 py-4">
                  <b className="block font-mono text-sm text-white" lang={textLang(prizeHeadline, tx.locale)}>
                    {prizeHeadline}
                  </b>
                  <span className="mt-1 block text-xs uppercase tracking-[0.08em] text-[#9DB3D6]">{t('prototypeGrant')}</span>
                </div>
              )}
              <div className={`min-w-0 px-5 py-4 ${prizeHeadline ? '' : 'col-span-2'}`}>
                <b className="block font-mono text-sm text-white" lang={textLang(organizerHeadline, tx.locale)}>
                  {organizerHeadline}
                </b>
                <span className="mt-1 block text-xs uppercase tracking-[0.08em] text-[#9DB3D6]">{t('organizer')}</span>
              </div>
            </figcaption>
          </div>
        </figure>

        <div className="flex flex-wrap gap-3.5 lg:col-start-1 lg:row-start-2 lg:self-start">
          {challenge.acceptingSubmissions && (
            <Link
              href={`/challenges/${challenge.slug}/submit`}
              className="focus-ring rounded-full bg-nirgreen-deep px-[26px] py-[13px] text-base font-semibold text-white shadow-glow-sm transition hover:bg-nirgreen-dark"
            >
              {tx.submitLabel(challenge, t('applyNow'))}
            </Link>
          )}
          <Link
            href={`/challenges/${challenge.slug}`}
            className="focus-ring rounded-full border-[1.5px] border-white/50 px-[26px] py-[13px] text-base font-semibold text-white transition hover:bg-white hover:text-navy"
          >
            {t('viewDetails')}
          </Link>
        </div>
      </div>
    </section>
  );
}
