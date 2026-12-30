'use client';

import { useQuery } from '@tanstack/react-query';
import type { ChallengeDetailField } from '@nir/shared';
import { api } from '@/lib/api-client';

export interface PublicStats {
  totalInnovations: number;
  totalInnovators: number;
  totalOrganizations: number;
  totalCategories: number;
  openChallenges: number;
  ideasFunded: number;
}

export interface CategoryDto {
  id: string;
  slug: string;
  icon: string;
  nameEn: string;
  nameBn: string;
  descriptionEn: string;
  examplesEn?: string;
}

export interface InnovationCardDto {
  id: string;
  innovationCode: string;
  slug: string;
  titleEn: string;
  titleBn?: string;
  summaryEn: string;
  developmentStage: string;
  innovationType: string;
  viewCount: number;
  publishedAt: string;
  category: { id: string; slug: string; nameEn: string; nameBn: string; icon: string };
  university?: { id: string; nameEn: string; nameBn?: string | null; type: 'PUBLIC' | 'PRIVATE' } | null;
  region?: { nameEn: string; nameBn: string } | null;
  organization?: { name: string; type: string; logoUrl?: string } | null;
  attachments?: { url: string; kind: string }[];
}

export interface ChallengeDto {
  id: string;
  slug: string;
  titleEn: string;
  organizingAgency: string;
  organizingAgencyBn?: string | null;
  descriptionEn: string;
  status: string;
  categoryId?: string | null;
  isFeatured?: boolean;
  isPublished?: boolean;
  isActive?: boolean;
  submissionsEnabled?: boolean;
  /** Computed server-side (see challenge-rules.ts submissionState). */
  acceptingSubmissions?: boolean;
  closedReason?: string | null;
  /** Stable code for closedReason, so it can be shown in Bangla (2026-11-15). */
  closedCode?: string | null;
  formFieldCount?: number;
  submissionCount?: number;
  startDate?: string;
  deadline?: string;
  bannerImageUrl?: string;
  prizeInfoEn?: string;
  prizeInfoBn?: string | null;
  applyUrl?: string;
  /** Custom label for the "submit to this challenge" button (2026-11-16); null → default label. */
  submitButtonLabelEn?: string | null;
  submitButtonLabelBn?: string | null;
  titleBn?: string | null;
  descriptionBn?: string | null;
  /**
   * Configurable details-page fields (2026-11-18), set up per challenge by admins. Public reads
   * carry only the filled fields, without placeholder / help text / validation rules.
   */
  detailFields?: ChallengeDetailField[] | null;
  /** The Contact box (2026-11-18): admin-defined fields only; same shape as detailFields, no sections. */
  contactFields?: ChallengeDetailField[] | null;
  timelinePhases?: ChallengeTimelinePhase[] | null;
  faqs?: ChallengeFaq[] | null;
  resources?: ChallengeResource[] | null;
}

// *Bn keys (2026-11-15): Bangla text, falling back to English when blank (see lib/challenge-i18n).
export interface ChallengeTimelinePhase {
  label: string;
  labelBn?: string;
  /** YYYY-MM-DD */
  date?: string;
  description?: string;
  descriptionBn?: string;
}
export interface ChallengeFaq {
  question: string;
  questionBn?: string;
  answer: string;
  answerBn?: string;
}
export interface ChallengeResource {
  label: string;
  labelBn?: string;
  url: string;
}

export interface NewsPostDto {
  id: string;
  slug: string;
  titleEn: string;
  titleBn?: string;
  bodyEn: string;
  bodyBn?: string;
  coverImageUrl?: string;
  eventDate?: string;
  publishedAt?: string;
  category: string;
}

export interface PartnerDto {
  id: string;
  name: string;
  logoUrl: string;
  websiteUrl?: string;
}

export function usePublicStats() {
  return useQuery({ queryKey: ['public-stats'], queryFn: () => api.get<PublicStats>('/reporting/public-stats') });
}

export interface PublicBreakdown {
  byCategory: { categoryId: string; nameEn: string; nameBn: string; count: number }[];
  byStage: { stage: string; count: number }[];
  byRegion: { regionId: string; nameEn: string; nameBn: string; count: number }[];
}

export function usePublicBreakdown() {
  return useQuery({
    queryKey: ['public-breakdown'],
    queryFn: () => api.get<PublicBreakdown>('/reporting/public-breakdown'),
  });
}

export function useCategories() {
  return useQuery({ queryKey: ['categories'], queryFn: () => api.get<CategoryDto[]>('/categories') });
}

export function useFeaturedInnovations(limit = 3) {
  return useQuery({
    queryKey: ['featured-innovations', limit],
    queryFn: () => api.get<InnovationCardDto[]>(`/repository/featured?limit=${limit}`),
  });
}

export function useChallenges() {
  return useQuery({ queryKey: ['challenges'], queryFn: () => api.get<ChallengeDto[]>('/challenges') });
}

export function useChallenge(slug: string) {
  return useQuery({ queryKey: ['challenge', slug], queryFn: () => api.get<ChallengeDto>(`/challenges/${slug}`) });
}

export function useChallengeForm(slug: string) {
  return useQuery({
    queryKey: ['challenge-form', slug],
    queryFn: () =>
      api.get<{ challenge: ChallengeDto; fields: import('@/components/challenge-form/types').ChallengeFormFieldDto[] }>(
        `/challenges/${slug}/form`,
      ),
  });
}

export function useNews(page = 1, pageSize = 9) {
  return useQuery({
    queryKey: ['news', page, pageSize],
    queryFn: () =>
      api.get<{ items: NewsPostDto[]; total: number; totalPages: number }>(
        `/news?page=${page}&pageSize=${pageSize}`,
      ),
  });
}

export function useNewsPost(slug: string) {
  return useQuery({ queryKey: ['news-post', slug], queryFn: () => api.get<NewsPostDto>(`/news/${slug}`) });
}

export function usePartners() {
  return useQuery({ queryKey: ['partners'], queryFn: () => api.get<PartnerDto[]>('/partners') });
}

export function useResources(type?: string) {
  return useQuery({
    queryKey: ['resources', type],
    queryFn: () => api.get(`/resources${type ? `?type=${type}` : ''}`),
  });
}

export interface FaqDto {
  id: string;
  categoryLabel: string;
  questionEn: string;
  questionBn?: string;
  answerEn: string;
  answerBn?: string;
  sortOrder: number;
}

export function useFaqs() {
  return useQuery({ queryKey: ['faqs'], queryFn: () => api.get<FaqDto[]>('/faqs') });
}

export interface RegionDto {
  id: string;
  type: string;
  nameEn: string;
  nameBn: string;
  parentId?: string | null;
}

export function useRegions() {
  return useQuery({ queryKey: ['regions'], queryFn: () => api.get<RegionDto[]>('/regions') });
}

export interface UniversityNoticeDto {
  title: string;
  description: string;
  note_type: string;
}

export interface UniversityDto {
  id: string;
  ugcId: number;
  type: 'PUBLIC' | 'PRIVATE';
  nameEn: string;
  nameBn?: string | null;
  aliases: string[];
  marker?: string | null;
  notices: UniversityNoticeDto[];
}

export function useUniversities() {
  return useQuery({
    queryKey: ['universities'],
    queryFn: () => api.get<UniversityDto[]>('/universities'),
    staleTime: 60 * 60 * 1000,
  });
}

export interface MinistryDto {
  id: string;
  code: string;
  nameEn: string;
  nameBn: string;
}

export function useMinistries() {
  return useQuery({ queryKey: ['ministries'], queryFn: () => api.get<MinistryDto[]>('/ministries') });
}

export interface TagDto {
  id: string;
  type: 'THEMATIC' | 'TECHNOLOGY';
  nameEn: string;
  nameBn: string;
}

export function useTags() {
  return useQuery({ queryKey: ['tags'], queryFn: () => api.get<TagDto[]>('/tags') });
}
