import type { Metadata } from 'next';
import { detailMetadata, fetchPublic, pick } from '@/lib/seo';

interface InnovationPreview {
  slug: string;
  titleEn: string;
  titleBn: string | null;
  summaryEn: string | null;
  summaryBn: string | null;
  imageUrl: string | null;
}

/**
 * Link preview for one innovation: its title, summary and first photo. Reads
 * GET /repository/preview/:slug, which (unlike GET /innovations/:slug) never counts as a view, so
 * crawlers and this metadata fetch don't inflate viewCount.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  const item = await fetchPublic<InnovationPreview>(`/repository/preview/${encodeURIComponent(slug)}`);
  return detailMetadata(
    locale,
    'repository',
    `/repository/${item?.slug ?? slug}`,
    item && {
      title: pick(locale, item.titleEn, item.titleBn),
      description: pick(locale, item.summaryEn, item.summaryBn),
      imageUrl: item.imageUrl,
    },
  );
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
