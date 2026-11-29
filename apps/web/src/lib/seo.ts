import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { routing } from '@/i18n/routing';

/**
 * SEO + social link previews (Open Graph / Twitter Card), added 2026-11-29.
 *
 * Every public page builds its metadata through `pageMetadata` (static sections) or
 * `buildMetadata` (detail pages with their own title/summary/image), so each page gets the same
 * full tag set: title, description, canonical + hreflang (en/bn), og:* and twitter:*.
 * Copy lives in the `seo` namespace of messages/{en,bn}.json. The branded share cards in
 * public/og/ are generated from that same copy by scripts/generate-og-images.mjs.
 */

/**
 * Absolute public origin of the web app. Crawlers (Facebook, LinkedIn, X, WhatsApp) need absolute
 * og:url / og:image URLs, and Next resolves relative ones against `metadataBase` = this value.
 * Set NEXT_PUBLIC_SITE_URL per deployment (it is read at build time for static pages).
 */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '') ||
  'http://localhost:3000'
).replace(/\/+$/, '');

/** og:locale values (language_TERRITORY). */
const OG_LOCALE: Record<string, string> = { en: 'en_US', bn: 'bn_BD' };

/** Sections that have a branded card in public/og/<section>-<locale>.jpg. */
export type SeoSection =
  | 'home'
  | 'about'
  | 'repository'
  | 'challenges'
  | 'news'
  | 'resources'
  | 'statistics'
  | 'faq'
  | 'contact'
  | 'submit';
export type SeoPage = SeoSection | 'signIn' | 'register' | 'forgotPassword' | 'dashboard';

const CARD_FOR_PAGE: Record<SeoPage, SeoSection> = {
  home: 'home',
  about: 'about',
  repository: 'repository',
  challenges: 'challenges',
  news: 'news',
  resources: 'resources',
  statistics: 'statistics',
  faq: 'faq',
  contact: 'contact',
  submit: 'submit',
  signIn: 'home',
  register: 'home',
  forgotPassword: 'home',
  dashboard: 'home',
};

const PATH_FOR_PAGE: Record<SeoPage, string> = {
  home: '/',
  about: '/about',
  repository: '/repository',
  challenges: '/challenges',
  news: '/news',
  resources: '/resources',
  statistics: '/statistics',
  faq: '/faq',
  contact: '/contact',
  submit: '/submit',
  signIn: '/sign-in',
  register: '/register',
  forgotPassword: '/forgot-password',
  dashboard: '/dashboard',
};

/** Locale-prefixed path, matching next-intl's `localePrefix: 'as-needed'` (English unprefixed). */
export function localizedPath(locale: string, path: string): string {
  const clean = path === '/' ? '' : path.replace(/\/+$/, '');
  return locale === routing.defaultLocale ? clean || '/' : `/${locale}${clean}`;
}

/** Collapse whitespace and cut at a word boundary — og:description is shown at ~1–2 lines. */
export function clip(text: string | null | undefined, max = 200): string {
  const flat = (text ?? '').replace(/\s+/g, ' ').trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max - 1);
  const atWord = cut.slice(0, cut.lastIndexOf(' ')) || cut;
  return `${atWord.replace(/[\s,;:.—–-]+$/, '')}…`;
}

export function cardImage(section: SeoSection, locale: string, alt: string) {
  return { url: `/og/${section}-${locale}.jpg`, width: 1200, height: 630, alt, type: 'image/jpeg' };
}

/**
 * An item's own image as a share image. Same-site paths go through /share-image.jpg, which
 * returns a 1200x630 JPEG small enough for WhatsApp; external URLs are passed through as-is.
 */
export function shareImage(src: string, alt: string) {
  if (/^https?:\/\//i.test(src)) return { url: src, alt };
  const path = src.startsWith('/') ? src : `/${src}`;
  return { url: `/share-image.jpg?src=${encodeURIComponent(path)}`, width: 1200, height: 630, alt, type: 'image/jpeg' };
}

type OgImage ={ url: string; width?: number; height?: number; alt?: string; type?: string };

export interface BuildMetadataInput {
  locale: string;
  /** The page's own title, without the site name. */
  title: string;
  description: string;
  /** Path without locale prefix, e.g. `/repository/my-innovation`. */
  path: string;
  image: OgImage;
  siteName: string;
  /** Show only `title` as <title> (the home page's title already names the site). */
  bareTitle?: boolean;
  /**
   * Detail pages (2026-11-29): og:title / twitter:title are the item's own title alone (the site
   * is already in og:site_name), and <title> gets this short suffix ("NIR" / "এনআইআর") instead of
   * the full site name, keeping long item titles under the ~60–70 characters X, LinkedIn and
   * Google show before truncating.
   */
  shortSuffix?: string;
  type?: 'website' | 'article';
  publishedTime?: string;
  noIndex?: boolean;
}

export function buildMetadata(input: BuildMetadataInput): Metadata {
  const { locale, description, path, image, siteName } = input;
  const fullTitle = input.bareTitle
    ? input.title
    : `${input.title} | ${input.shortSuffix ?? siteName}`;
  const socialTitle = input.shortSuffix ? input.title : fullTitle;
  const url = localizedPath(locale, path);
  const languages = Object.fromEntries(routing.locales.map((l) => [l, localizedPath(l, path)]));

  return {
    title: { absolute: fullTitle },
    description,
    alternates: {
      canonical: url,
      languages: { ...languages, 'x-default': localizedPath(routing.defaultLocale, path) },
    },
    openGraph: {
      type: input.type ?? 'website',
      siteName,
      title: socialTitle,
      description,
      url,
      locale: OG_LOCALE[locale] ?? locale,
      alternateLocale: routing.locales.filter((l) => l !== locale).map((l) => OG_LOCALE[l] ?? l),
      images: [image],
      ...(input.type === 'article' && input.publishedTime ? { publishedTime: input.publishedTime } : {}),
    },
    twitter: {
      card: 'summary_large_image',
      title: socialTitle,
      description,
      images: [{ url: image.url, alt: image.alt }],
    },
    ...(input.noIndex ? { robots: { index: false, follow: false } } : {}),
  };
}

/** Full metadata for a static page/section, from the `seo` message namespace. */
export async function pageMetadata(locale: string, page: SeoPage, opts: { noIndex?: boolean } = {}): Promise<Metadata> {
  const t = await getTranslations({ locale, namespace: 'seo' });
  return buildMetadata({
    locale,
    title: t(`pages.${page}.title`),
    description: t(`pages.${page}.description`),
    path: PATH_FOR_PAGE[page],
    image: cardImage(CARD_FOR_PAGE[page], locale, t('imageAlt')),
    siteName: t('siteName'),
    bareTitle: page === 'home',
    noIndex: opts.noIndex,
  });
}

/**
 * Metadata for a detail page (innovation, challenge, news post) from its own title/summary/image,
 * falling back to the section's metadata when the item can't be loaded (not found, unpublished,
 * API down) — a share preview should never break the page or show a blank card.
 */
export async function detailMetadata(
  locale: string,
  section: SeoSection,
  path: string,
  item: { title?: string | null; description?: string | null; imageUrl?: string | null; publishedTime?: string | null } | null,
): Promise<Metadata> {
  const title = item?.title?.replace(/\s+/g, ' ').trim();
  if (!item || !title) return pageMetadata(locale, section);
  const t = await getTranslations({ locale, namespace: 'seo' });
  return buildMetadata({
    locale,
    title,
    shortSuffix: t('siteShort'),
    // ~155: what Google, Facebook and LinkedIn show before cutting a description off.
    description: clip(item.description, 155) || t(`pages.${section}.description`),
    path,
    // The item's own photo/banner when it has one, otherwise the section's branded card.
    image: item.imageUrl ? shareImage(item.imageUrl, title) : cardImage(section, locale, t('imageAlt')),
    siteName: t('siteName'),
    type: section === 'repository' ? 'website' : 'article',
    publishedTime: item.publishedTime ?? undefined,
  });
}

/** Bangla text when present, else English — same rule the pages use for parallel *En/*Bn columns. */
export function pick(locale: string, en?: string | null, bn?: string | null): string | null {
  return (locale === 'bn' && bn?.trim() ? bn : en) ?? null;
}

/**
 * Server-side read of a public API endpoint for metadata. Cached for 5 minutes, short timeout,
 * and null on any failure so metadata falls back instead of erroring the page.
 */
export async function fetchPublic<T>(path: string): Promise<T | null> {
  const base = process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
  try {
    const res = await fetch(`${base.replace(/\/+$/, '')}/api/v1${path}`, {
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}
