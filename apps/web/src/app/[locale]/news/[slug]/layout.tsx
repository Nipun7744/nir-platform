import type { Metadata } from 'next';
import { detailMetadata, fetchPublic, pick } from '@/lib/seo';

interface NewsPreview {
  slug: string;
  titleEn: string;
  titleBn?: string | null;
  bodyEn?: string | null;
  bodyBn?: string | null;
  coverImageUrl?: string | null;
  publishedAt?: string | null;
}

/** Link preview for one news post / event: title, opening of the body, cover image. */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  const item = await fetchPublic<NewsPreview>(`/news/${encodeURIComponent(slug)}`);
  return detailMetadata(
    locale,
    'news',
    `/news/${item?.slug ?? slug}`,
    item && {
      title: pick(locale, item.titleEn, item.titleBn),
      description: pick(locale, item.bodyEn, item.bodyBn),
      imageUrl: item.coverImageUrl,
      publishedTime: item.publishedAt,
    },
  );
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
