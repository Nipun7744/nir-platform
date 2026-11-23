import Image from 'next/image';
import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { GeneralSubmitGate } from './general-submit-gate';
import { GlowSweep } from '@/components/home/glow-sweep';

export function SiteFooter() {
  const t = useTranslations('footer');
  const tNav = useTranslations('nav');
  const locale = useLocale();
  const year = new Date().getFullYear();
  // Accessibility (2026-11-17), nothing visible changes: the column titles are h2 (they were h3
  // with no h2 above them), the link columns are named <nav>s, links get a focus ring on the navy
  // background (white ring + navy offset), and the contact email is marked lang="en" on the Bangla site (the rest of the contact block
  // is translated, 2026-11-23).
  const link =
    'rounded-sm text-[#E4EBF5] no-underline outline-none hover:underline focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-navy';

  return (
    // Glow (user request, 2026-11-23): static green from the top centre + faint amber bottom-right,
    // plus the same moving <GlowSweep /> as the stats strip and challenge banner (behind content,
    // hidden under reduced motion). Footer text (#B9C7DE / #E4EBF5) is lighter than the strip's
    // #9DB3D6 labels, so it keeps more contrast headroom under the same 16% haze.
    <footer
      className="relative isolate overflow-hidden bg-navy text-[#B9C7DE]"
      style={{
        backgroundImage:
          'radial-gradient(900px 220px at 50% 0%, rgba(0,168,107,.12), transparent 75%), radial-gradient(600px 260px at 100% 100%, rgba(247,183,51,.06), transparent 70%)',
      }}
    >
      <GlowSweep />
      <div className="container-page grid grid-cols-1 gap-12 py-16 pb-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
        <div>
          <Image lang={locale === 'en' ? undefined : 'en'} src="/brand/nir-logo.svg" alt="National Innovation Repository" width={180} height={60} className="h-[52px] w-auto rounded-[10px] bg-white px-2.5 py-1.5" />
          <p className="mt-4 max-w-[34ch] text-sm leading-relaxed">{t('tagline')}</p>
        </div>

        <nav aria-labelledby="footer-explore">
          <h2 id="footer-explore" className="mb-4 text-base font-semibold text-white">{t('explore')}</h2>
          <ul className="grid list-none gap-2.5 p-0 text-sm">
            <li><Link href="/repository" className={link}>{tNav('repository')}</Link></li>
            <li><Link href="/challenges" className={link}>{tNav('challenges')}</Link></li>
            <li><Link href="/statistics" className={link}>{tNav('statistics')}</Link></li>
            <li><Link href="/news" className={link}>{t('successStories')}</Link></li>
            <li><Link href="/faq" className={link}>{tNav('faq')}</Link></li>
          </ul>
        </nav>

        <nav aria-labelledby="footer-participate">
          <h2 id="footer-participate" className="mb-4 text-base font-semibold text-white">{t('participate')}</h2>
          <ul className="grid list-none gap-2.5 p-0 text-sm">
            <GeneralSubmitGate>
              <li><Link href="/submit" className={link}>{tNav('submit')}</Link></li>
            </GeneralSubmitGate>
            <li><Link href="/challenges" className={link}>{tNav('challenges')}</Link></li>
            <li><Link href="/register?role=mentor" className={link}>{t('registerInnovator')}</Link></li>
            <li><Link href="/register?role=investor" className={link}>{t('registerInvestor')}</Link></li>
            <li><Link href="/register?role=ministry" className={link}>{t('ministryPortal')}</Link></li>
          </ul>
        </nav>

        <div>
          <h2 className="mb-4 text-base font-semibold text-white">{t('contact')}</h2>
          {/* Translated per locale (footer.contact* keys); the email stays ASCII and is marked English. */}
          <ul className="grid list-none gap-2.5 p-0 text-sm">
            <li>{t('contactOrg')}</li>
            <li>{t('contactAddress1')}<br />{t('contactAddress2')}</li>
            <li>{t('contactPhone')}</li>
            <li><a href="mailto:info@a2i.gov.bd" lang={locale === 'en' ? undefined : 'en'} className={link}>info@a2i.gov.bd</a></li>
          </ul>
        </div>
      </div>

      <div className="container-page flex flex-wrap items-center justify-between gap-4 border-t border-navy-line py-5 text-xs">
        <span>© {year} {t('rights')}</span>
        <span className="text-white/80">Version: v0.1.1</span>
        <span className="flex gap-1">
          <span className="hover:underline">{t('privacy')}</span> · <span className="hover:underline">{t('terms')}</span> · <span className="hover:underline">{t('accessibility')}</span>
        </span>
      </div>
    </footer>
  );
}
