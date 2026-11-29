import type { Metadata } from 'next';
import { detailMetadata, fetchPublic, pick } from '@/lib/seo';

interface ChallengePreview {
  slug: string;
  titleEn: string;
  titleBn?: string | null;
  descriptionEn?: string | null;
  descriptionBn?: string | null;
  bannerImageUrl?: string | null;
  startDate?: string | null;
}

/** Link preview for one challenge: title, description and banner (also covers /submit below it). */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  const item = await fetchPublic<ChallengePreview>(`/challenges/${encodeURIComponent(slug)}`);
  return detailMetadata(
    locale,
    'challenges',
    `/challenges/${item?.slug ?? slug}`,
    item && {
      title: pick(locale, item.titleEn, item.titleBn),
      description: pick(locale, item.descriptionEn, item.descriptionBn),
      imageUrl: item.bannerImageUrl,
      publishedTime: item.startDate,
    },
  );
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
