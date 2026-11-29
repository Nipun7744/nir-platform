import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';

/**
 * Page title (WCAG 2.4.2) + SEO/social link preview (Open Graph, Twitter Card) for this section,
 * in the page language — see lib/seo.ts. Detail pages below this one override it with their own.
 */
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return pageMetadata(locale, 'forgotPassword');
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
