'use client';

import Image from 'next/image';
import { useLocale, useTranslations } from 'next-intl';
import { textLang } from '@/lib/text-lang';
import { usePartners } from '@/hooks/use-content';

const FALLBACK_PARTNERS = [
  { id: 'fallback-acclabs', name: 'a2i Accelerator Lab', logoUrl: '/partners/acclabs.png', websiteUrl: undefined },
  { id: 'fallback-buet-rise', name: 'BUET RISE', logoUrl: '/partners/buet-rise.png', websiteUrl: undefined },
  { id: 'fallback-byei', name: 'Bangladesh Youth Environmental Initiative', logoUrl: '/partners/byei.png', websiteUrl: undefined },
  { id: 'fallback-bylc', name: 'Bangladesh Youth Leadership Center', logoUrl: '/partners/bylc.png', websiteUrl: undefined },
  { id: 'fallback-gp', name: 'GP Accelerator Lab', logoUrl: '/partners/gp-accelerator.png', websiteUrl: undefined },
  { id: 'fallback-iit-du', name: 'Institute of Information Technology, DU', logoUrl: '/partners/iit-du.png', websiteUrl: undefined },
  { id: 'fallback-light-castle', name: 'Light Castle Partners', logoUrl: '/partners/light-castle.png', websiteUrl: undefined },
  { id: 'fallback-mist', name: 'MIST Innovation Club', logoUrl: '/partners/mist-innovation-club.png', websiteUrl: undefined },
  { id: 'fallback-sajida', name: 'Sajida Foundation', logoUrl: '/partners/sajida-foundation.png', websiteUrl: undefined },
  { id: 'fallback-youth-colab', name: 'Youth Co:Lab', logoUrl: '/partners/youth-colab.png', websiteUrl: undefined },
  { id: 'fallback-brac', name: 'BRAC Social Innovation Lab', logoUrl: '/partners/brac.png', websiteUrl: undefined },
  { id: 'fallback-r-ventures', name: 'r-ventures', logoUrl: '/partners/r-ventures.jpeg', websiteUrl: undefined },
  { id: 'fallback-yy-ventures', name: 'YY Ventures', logoUrl: '/partners/yy-ventures.png', websiteUrl: undefined },
] as const;

export function PartnersStrip() {
  const t = useTranslations('home.partners');
  const { data } = usePartners();
  const locale = useLocale();
  const partners = data?.length ? data : FALLBACK_PARTNERS;

  return (
    <section
      className="border-t border-greenline bg-mist py-[88px]"
      style={{ backgroundImage: 'radial-gradient(800px 260px at 50% 50%, rgba(255,255,255,.8), transparent 70%)' }}
    >
      <div className="container-page">
        {/* The visible "Ecosystem partners" line is now the section's h2 (same classes, so it looks
            identical — preflight resets heading size/weight) and the logos are a list (2026-11-17). */}
        <h2 id="partners-heading" className="mb-[34px] text-center font-mono text-xs uppercase tracking-[0.08em] text-slate">
          {t('eyebrow')}
        </h2>
        <ul aria-labelledby="partners-heading" className="flex flex-wrap items-center justify-center gap-x-14 gap-y-11">
          {partners.map((partner) => (
            <li key={partner.id} lang={textLang(partner.name, locale)} className="h-[46px] w-24 grayscale opacity-55 transition hover:grayscale-0 hover:opacity-100">
              {partner.websiteUrl ? (
                <a href={partner.websiteUrl} target="_blank" rel="noopener noreferrer" className="relative block h-full w-full focus-ring">
                  <Image src={partner.logoUrl} alt={partner.name} fill className="object-contain" sizes="96px" />
                </a>
              ) : (
                <div className="relative h-full w-full">
                  <Image src={partner.logoUrl} alt={partner.name} fill className="object-contain" sizes="96px" />
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
