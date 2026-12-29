import type { Metadata } from 'next';
import { setRequestLocale } from 'next-intl/server';
import { pageMetadata } from '@/lib/seo';
import { Hero } from '@/components/home/hero';
import { StatsStrip } from '@/components/home/stats-strip';
import { QuickLinks } from '@/components/home/quick-links';
import { FeaturedInnovations } from '@/components/home/featured-innovations';
import { CategoryGrid } from '@/components/home/category-grid';
import { NationalInnovationMap } from '@/components/home/national-innovation-map';
import { ChallengeBanner } from '@/components/home/challenge-banner';
import { NewsSection } from '@/components/home/news-section';
import { PartnersStrip } from '@/components/home/partners-strip';

/**
 * WCAG 2.4.2 Page Titled (2026-11-17) + social link preview (2026-11-29): title, description,
 * canonical/hreflang and the branded Open Graph / Twitter card, all in the page language.
 */
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return pageMetadata(locale, 'home');
}

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  return (
    <>
      <Hero />
      <StatsStrip />
      <QuickLinks />
      <FeaturedInnovations />
      <CategoryGrid />
      <NationalInnovationMap />
      <ChallengeBanner />
      <NewsSection />
      <PartnersStrip />
    </>
  );
}
