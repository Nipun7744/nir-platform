import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, ReviewStatus, ReviewStage, Role } from '@prisma/client';
import slugify from 'slugify';
import { PrismaService } from '../prisma/prisma.service';
import { IdGeneratorService } from '../common/services/id-generator.service';
import { AuditLogService } from '../common/services/audit-log.service';
import { CreateInnovationDto } from './dto/create-innovation.dto';
import { UpdateInnovationDto } from './dto/update-innovation.dto';
import { AddTeamMemberDto } from './dto/add-team-member.dto';
import { AddAttachmentDto } from './dto/add-attachment.dto';
import { ReplaceAttachmentDto } from './dto/replace-attachment.dto';
import { UpdateFeaturedDto } from './dto/update-featured.dto';
import { UpdateStatusDto } from './dto/update-status.dto';
import { UpdateApprovalDto } from './dto/update-approval.dto';
import { RepositoryFilterDto } from './dto/repository-filter.dto';
import { ActivityLogFilterDto } from './dto/activity-log-filter.dto';
import { SettingsService } from '../settings/settings.service';
import { hasAnyRole, isAdmin, REVIEW_PIPELINE_ROLES } from '../common/utils/roles';
import { submissionState } from '../challenges/challenge-rules';
import {
  ALLOWED_TRANSITIONS,
  buildSubmissionStatusTracker,
  extractStatusTransitions,
} from './submission-status-tracker';
import type { StatusAuditEvent } from './submission-status-tracker';

const DETAIL_INCLUDE = {
  category: true,
  university: true,
  region: true,
  organization: true,
  team: {
    include: {
      innovator: {
        include: {
          user: {
            select: { fullName: true, avatarUrl: true, designation: true, institution: true },
          },
        },
      },
    },
  },
  attachments: true,
  tags: { include: { tag: true } },
  sdgTags: { include: { sdgTag: true } },
  successStory: true,
  awards: true,
  challenge: { select: { id: true, slug: true, titleEn: true, titleBn: true } },
} as const;

@Injectable()
export class InnovationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly idGenerator: IdGeneratorService,
    private readonly auditLog: AuditLogService,
    private readonly settings: SettingsService,
  ) {}

  /**
   * Server-side gate for the two submission channels (see PROJECT_CONTEXT.md#business-rules):
   * a GENERAL innovation needs the admin's general-submission switch on; a CHALLENGE innovation
   * needs its challenge to be currently accepting submissions. Admins bypass the general switch
   * (their "Submit & publish" flow is an internal tool, not public submission).
   */
  private async assertChannelOpen(innovation: { challengeId: string | null }, roles: Role[] = []) {
    if (innovation.challengeId) {
      const challenge = await this.prisma.challenge.findUnique({
        where: { id: innovation.challengeId },
        include: { _count: { select: { formFields: true } } },
      });
      const state = challenge
        ? submissionState({ ...challenge, formFieldCount: challenge._count.formFields })
        : { acceptingSubmissions: false, closedReason: 'This challenge no longer exists.', closedCode: null };
      if (!state.acceptingSubmissions) throw new ForbiddenException(state.closedReason);
      return;
    }
    if (isAdmin(roles)) return;
    if (!(await this.settings.isGeneralSubmissionEnabled())) {
      throw new ForbiddenException('General innovation submission is currently closed. Please check the open innovation challenges.');
    }
  }

  private async assertOwnerOrAdmin(innovationId: string, userId: string, roles: Role[]) {
    const innovation = await this.prisma.innovation.findUnique({ where: { id: innovationId } });
    if (!innovation) throw new NotFoundException('Innovation not found');

    const privilegedRoles: Role[] = [
      Role.PLATFORM_ADMIN,
      Role.SYSTEM_ADMIN,
      Role.INSTITUTIONAL_COORDINATOR,
      Role.INNOVATION_MANAGER,
    ];
    const isPrivileged = roles.some((r) => privilegedRoles.includes(r));
    if (innovation.submittedById !== userId && !isPrivileged) {
      throw new ForbiddenException('You do not have access to this innovation');
    }
    return innovation;
  }

  private async validateUniversitySelection(dto: {
    universityId?: string | null;
    universityNotApplicable?: boolean;
  }) {
    if (dto.universityNotApplicable && dto.universityId) {
      throw new BadRequestException('Choose a university or Not Applicable, not both');
    }
    const universityId = dto.universityId?.trim();
    if (universityId && !(await this.prisma.university.findFirst({ where: { id: universityId, isActive: true }, select: { id: true } }))) {
      throw new BadRequestException('The selected university is not available');
    }
  }

  /**
   * Platform/System Admins can create innovations without an Innovator profile (they add an
   * innovation on someone's behalf and publish it directly — see `publishDirect`). No "Lead
   * Innovator" team row is created for them; they add the real team by name on the manage page.
   */
  async create(dto: CreateInnovationDto, userId: string, roles: Role[] = []) {
    const innovator = await this.prisma.innovator.findUnique({
      where: { userId },
      include: { user: { select: { fullName: true } } },
    });
    const actorIsAdmin = isAdmin(roles);
    if (!innovator && !actorIsAdmin) {
      throw new BadRequestException('Only registered innovators can submit an innovation');
    }
    // CreateInnovationDto has no challengeId (whitelisted out), so this is always a GENERAL draft.
    await this.assertChannelOpen({ challengeId: null }, roles);
    await this.validateUniversitySelection(dto);

    const innovationCode = await this.idGenerator.nextInnovationCode();
    const baseSlug = slugify(dto.titleEn, { lower: true, strict: true });
    const slug = `${baseSlug}-${innovationCode.split('-').pop()}`;

    const { tagIds, sdgTagIds, universityId, universityNotApplicable, ...rest } = dto;

    const innovation = await this.prisma.innovation.create({
      data: {
        ...rest,
        universityId: universityId?.trim() || null,
        universityNotApplicable: universityNotApplicable ?? false,
        innovationCode,
        slug,
        submittedById: userId,
        createdByAdmin: !innovator && actorIsAdmin,
        reviewStatus: 'DRAFT',
        team: innovator
          ? {
              create: {
                innovatorId: innovator.id,
                displayName: innovator.user.fullName,
                roleInTeam: 'Lead Innovator',
              },
            }
          : undefined,
        tags: tagIds?.length ? { create: tagIds.map((tagId) => ({ tagId })) } : undefined,
        sdgTags: sdgTagIds?.length ? { create: sdgTagIds.map((sdgTagId) => ({ sdgTagId })) } : undefined,
      },
      include: DETAIL_INCLUDE,
    });

    await this.auditLog.record({
      actorId: userId,
      action: 'INNOVATION_CREATED',
      entityType: 'Innovation',
      entityId: innovation.id,
    });

    return innovation;
  }

  /** Moderation queue — Institutional Coordinator / Platform Admin only (see controller guard). */
  async findAllForModeration(reviewStatus?: ReviewStatus) {
    return this.prisma.innovation.findMany({
      where: reviewStatus ? { reviewStatus } : { reviewStatus: { not: 'DRAFT' } },
      include: DETAIL_INCLUDE,
      orderBy: { submittedAt: 'desc' },
    });
  }

  /**
   * Preliminary review inbox — category-routed to Preliminary Reviewers; admins see everything.
   * `reviewStatus: 'REVIEWED'` is a pseudo-status (not a real `ReviewStatus` enum value) meaning
   * "everything this reviewer already forwarded past UNDER_REVIEW" — backs the "Reviewed" tab.
   */
  async findPreliminaryReviewQueue(viewer: { id: string; roles: Role[] }, reviewStatus?: ReviewStatus | 'REVIEWED') {
    const viewerIsAdmin = isAdmin(viewer.roles);

    let categoryIds: string[] = [];
    if (!viewerIsAdmin) {
      const user = await this.prisma.user.findUnique({
        where: { id: viewer.id },
        select: { preliminaryReviewerCategoryIds: true },
      });
      categoryIds = user?.preliminaryReviewerCategoryIds ?? [];
    }

    const forwardedStatuses: ReviewStatus[] = [
      'AUTHENTICITY_REVIEW',
      'SHORTLISTED',
      'SELECTED',
      'PUBLISHED',
      'ARCHIVED',
    ];
    const statusFilter =
      reviewStatus === 'REVIEWED' ? { in: forwardedStatuses } : reviewStatus ?? 'UNDER_REVIEW';
    // Scope the Rejected tab to rejections this stage is actually responsible for — an admin
    // rejecting an AUTHENTICITY_REVIEW submission shouldn't show up as "rejected" work in a
    // Preliminary Reviewer's queue just because it shares a category. Admins bypass this (same as
    // the category bypass above) since they oversee every stage.
    const stageFilter =
      reviewStatus === 'REJECTED' && !viewerIsAdmin
        ? { rejectedAtStage: 'PRELIMINARY_REVIEW' as ReviewStage }
        : {};

    return this.prisma.innovation.findMany({
      where: {
        reviewStatus: statusFilter,
        ...stageFilter,
        ...(viewerIsAdmin ? {} : { categoryId: { in: categoryIds } }),
      },
      include: DETAIL_INCLUDE,
      orderBy: { submittedAt: 'desc' },
    });
  }

  /**
   * Authenticity review inbox — category-routed to Authenticity Reviewers; admins see everything.
   * Sits between preliminary review and expert evaluation: verifies the innovation is
   * authentic, original, and not a duplicate/redundant submission before it reaches evaluators.
   * `reviewStatus: 'REVIEWED'` is a pseudo-status (not a real `ReviewStatus` enum value) meaning
   * "everything this reviewer already forwarded past AUTHENTICITY_REVIEW" — backs the "Reviewed"
   * tab, mirroring `findPreliminaryReviewQueue`'s same convention.
   */
  async findAuthenticityReviewQueue(viewer: { id: string; roles: Role[] }, reviewStatus?: ReviewStatus | 'REVIEWED') {
    const viewerIsAdmin = isAdmin(viewer.roles);

    let categoryIds: string[] = [];
    if (!viewerIsAdmin) {
      const user = await this.prisma.user.findUnique({
        where: { id: viewer.id },
        select: { authenticityReviewerCategoryIds: true },
      });
      categoryIds = user?.authenticityReviewerCategoryIds ?? [];
    }

    const forwardedStatuses: ReviewStatus[] = ['SHORTLISTED', 'SELECTED', 'PUBLISHED', 'ARCHIVED'];
    const statusFilter =
      reviewStatus === 'REVIEWED' ? { in: forwardedStatuses } : reviewStatus ?? 'AUTHENTICITY_REVIEW';
    // Scope the Rejected tab to rejections made at this stage — see the identical comment in
    // findPreliminaryReviewQueue above.
    const stageFilter =
      reviewStatus === 'REJECTED' && !viewerIsAdmin
        ? { rejectedAtStage: 'AUTHENTICITY_REVIEW' as ReviewStage }
        : {};
    // Scope the Reviewed tab to shortlists this specific reviewer made — a category can have
    // multiple Authenticity Reviewers, and category alone would show one reviewer another's work.
    // Admins bypass, same as everywhere else in this method.
    const personFilter =
      reviewStatus === 'REVIEWED' && !viewerIsAdmin ? { authenticityReviewedById: viewer.id } : {};

    return this.prisma.innovation.findMany({
      where: {
        reviewStatus: statusFilter,
        ...stageFilter,
        ...personFilter,
        ...(viewerIsAdmin ? {} : { categoryId: { in: categoryIds } }),
      },
      include: DETAIL_INCLUDE,
      orderBy: { submittedAt: 'desc' },
    });
  }

  async findMine(userId: string) {
    const innovations = await this.prisma.innovation.findMany({
      where: { submittedById: userId },
      include: DETAIL_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
    if (!innovations.length) return innovations;

    const events = await this.prisma.auditLog.findMany({
      where: {
        entityType: 'Innovation',
        entityId: { in: innovations.map((innovation) => innovation.id) },
        action: {
          in: [
            'INNOVATION_SUBMITTED_FOR_REVIEW',
            'INNOVATION_STATUS_CHANGED',
            'INNOVATION_ADMIN_PUBLISHED',
            'INNOVATION_APPROVAL_UPDATED',
            'EVALUATION_SUBMITTED',
          ],
        },
      },
      select: { entityId: true, action: true, createdAt: true, metadata: true },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    const eventsByInnovation = new Map<string, StatusAuditEvent[]>();
    for (const event of events) {
      if (!event.entityId) continue;
      const list = eventsByInnovation.get(event.entityId) ?? [];
      list.push(event);
      eventsByInnovation.set(event.entityId, list);
    }

    return innovations.map((innovation) => ({
      ...innovation,
      statusTracker: buildSubmissionStatusTracker({
        currentStatus: innovation.reviewStatus,
        transitions: extractStatusTransitions(eventsByInnovation.get(innovation.id) ?? []),
        createdAt: innovation.createdAt,
        submittedAt: innovation.submittedAt,
        publishedAt: innovation.publishedAt,
        latestFeedback: innovation.reviewRemarks,
      }),
    }));
  }

  async findOneForViewer(idOrSlug: string, viewer?: { id: string; roles: Role[] }) {
    const innovation = await this.prisma.innovation.findFirst({
      where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
      include: DETAIL_INCLUDE,
    });
    if (!innovation) throw new NotFoundException('Innovation not found');

    const isPublic = innovation.reviewStatus === 'PUBLISHED';
    const isOwner = viewer?.id === innovation.submittedById;
    // Challenge form answers can hold personal data (email, phone, uploaded documents) — only the
    // submitter, the review pipeline and evaluators see them, even once the innovation is PUBLISHED.
    const canSeeResponses = isOwner || hasAnyRole(viewer?.roles, [...REVIEW_PIPELINE_ROLES, Role.EXPERT_EVALUATOR]);
    if (!isPublic) {
      const hasFullAccess = hasAnyRole(viewer?.roles, REVIEW_PIPELINE_ROLES);
      // Evaluators must never see submissions that haven't passed preliminary review yet. REJECTED
      // is included so an evaluator who just rejected an innovation (submitEvaluation now moves
      // SHORTLISTED -> REJECTED immediately) can still load their own read-only evaluation summary
      // afterward, instead of it 404ing the moment their own decision takes effect. APPROVED is
      // included for the same reason once an Admin records their approval decision.
      const evaluatorVisibleStatuses: ReviewStatus[] = [
        'SHORTLISTED',
        'SELECTED',
        'APPROVED',
        'REJECTED',
        'PUBLISHED',
        'ARCHIVED',
      ];
      const isEvaluatorWithAccess =
        viewer?.roles.includes(Role.EXPERT_EVALUATOR) &&
        evaluatorVisibleStatuses.includes(innovation.reviewStatus);
      if (!isOwner && !hasFullAccess && !isEvaluatorWithAccess) throw new NotFoundException('Innovation not found');
    } else {
      await this.prisma.innovation.update({
        where: { id: innovation.id },
        data: { viewCount: { increment: 1 } },
      });
    }

    // Admin-created innovations (see `create`/`publishDirect`) credit the admin on the public
    // "Submitted by" card instead of the team's lead innovator. Null for every other innovation —
    // including bulk-imported ones whose submittedById is also the admin (see the schema comment on
    // `createdByAdmin`) — which keep showing the lead innovator from `team` exactly as before.
    const submittedByAdmin = innovation.createdByAdmin
      ? await this.prisma.user.findUnique({
          where: { id: innovation.submittedById },
          select: { fullName: true, avatarUrl: true, designation: true, institution: true },
        })
      : null;

    const result = {
      ...innovation,
      challengeResponses: canSeeResponses ? innovation.challengeResponses : null,
      submittedByAdmin,
    };
    if (!isOwner) return result;

    const events = await this.prisma.auditLog.findMany({
      where: {
        entityType: 'Innovation',
        entityId: innovation.id,
        action: {
          in: [
            'INNOVATION_SUBMITTED_FOR_REVIEW',
            'INNOVATION_STATUS_CHANGED',
            'INNOVATION_ADMIN_PUBLISHED',
            'INNOVATION_APPROVAL_UPDATED',
            'EVALUATION_SUBMITTED',
          ],
        },
      },
      select: { action: true, createdAt: true, metadata: true },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });

    return {
      ...result,
      statusTracker: buildSubmissionStatusTracker({
        currentStatus: innovation.reviewStatus,
        transitions: extractStatusTransitions(events),
        createdAt: innovation.createdAt,
        submittedAt: innovation.submittedAt,
        publishedAt: innovation.publishedAt,
        latestFeedback: innovation.reviewRemarks,
      }),
    };
  }

  async update(id: string, dto: UpdateInnovationDto, userId: string, roles: Role[]) {
    const innovation = await this.assertOwnerOrAdmin(id, userId, roles);
    await this.validateUniversitySelection(dto);
    // Owners may only edit a DRAFT or REJECTED submission. Platform/System admins may edit any
    // innovation at any stage — including their own once published (2026-11-17); before this an
    // admin could fix someone else's published innovation but not one they submitted themselves.
    const isAdmin = roles.some((r) => r === Role.PLATFORM_ADMIN || r === Role.SYSTEM_ADMIN);
    if (!isAdmin && !['DRAFT', 'REJECTED'].includes(innovation.reviewStatus) && innovation.submittedById === userId) {
      throw new BadRequestException('This innovation can no longer be edited once submitted for review');
    }

    const { tagIds, sdgTagIds, universityId, universityNotApplicable, ...rest } = dto;

    const updated = await this.prisma.innovation.update({
      where: { id },
      data: {
        ...rest,
        ...(universityId !== undefined ? { universityId: universityId?.trim() || null } : {}),
        ...(universityNotApplicable ? { universityId: null } : {}),
        ...(universityNotApplicable !== undefined ? { universityNotApplicable } : {}),
        ...(tagIds
          ? { tags: { deleteMany: {}, create: tagIds.map((tagId) => ({ tagId })) } }
          : {}),
        ...(sdgTagIds
          ? { sdgTags: { deleteMany: {}, create: sdgTagIds.map((sdgTagId) => ({ sdgTagId })) } }
          : {}),
      },
      include: DETAIL_INCLUDE,
    });

    await this.auditLog.record({
      actorId: userId,
      action: 'INNOVATION_UPDATED',
      entityType: 'Innovation',
      entityId: id,
    });

    return updated;
  }

  /**
   * Delete-draft (R-002) — deliberately stricter than `update`: only a true DRAFT can be removed,
   * for the owner or a privileged role (same ownership rule as `update`, via assertOwnerOrAdmin).
   * REJECTED is editable (see `update` above) but not deletable — a rejected submission still has
   * review history worth keeping, unlike a draft nobody has looked at yet. Every child relation
   * (team, attachments, tags, sdgTags, funding/mentor links) cascades in the schema, so this is a
   * clean hard delete; AuditLog.entityId is a loose string reference (no FK), so the "deleted"
   * record survives the innovation itself.
   */
  async remove(id: string, userId: string, roles: Role[]) {
    const innovation = await this.assertOwnerOrAdmin(id, userId, roles);
    if (innovation.reviewStatus !== 'DRAFT') {
      throw new BadRequestException('Only a draft submission can be deleted');
    }

    await this.prisma.innovation.delete({ where: { id } });

    await this.auditLog.record({
      actorId: userId,
      action: 'INNOVATION_DELETED',
      entityType: 'Innovation',
      entityId: id,
      metadata: { innovationCode: innovation.innovationCode, titleEn: innovation.titleEn },
    });
  }

  async submit(id: string, userId: string, roles: Role[] = []) {
    const innovation = await this.prisma.innovation.findUnique({ where: { id } });
    if (!innovation) throw new NotFoundException('Innovation not found');
    if (innovation.submittedById !== userId) throw new ForbiddenException('Not your submission');
    if (innovation.reviewStatus !== 'DRAFT' && innovation.reviewStatus !== 'REJECTED') {
      throw new BadRequestException('Only a draft or rejected submission can be submitted for review');
    }
    // A GENERAL draft can only be sent while general submission is open. Re-submitting a REJECTED
    // general innovation continues an existing review, so it isn't blocked by the switch. A
    // CHALLENGE innovation always needs its challenge to still be accepting submissions.
    if (innovation.challengeId || innovation.reviewStatus === 'DRAFT') {
      await this.assertChannelOpen(innovation, roles);
    }

    const updated = await this.prisma.innovation.update({
      where: { id },
      data: { reviewStatus: 'UNDER_REVIEW', submittedAt: new Date(), rejectedAtStage: null },
      include: DETAIL_INCLUDE,
    });

    await this.auditLog.record({
      actorId: userId,
      action: 'INNOVATION_SUBMITTED_FOR_REVIEW',
      entityType: 'Innovation',
      entityId: id,
      metadata: { from: innovation.reviewStatus, to: 'UNDER_REVIEW' },
    });

    return updated;
  }

  /**
   * Admin "Submit & publish" — moves an admin's own DRAFT straight to PUBLISHED, bypassing the
   * review pipeline (and ALLOWED_TRANSITIONS, which deliberately has no DRAFT -> PUBLISHED edge for
   * anyone else). Restricted to drafts the admin created themselves, so it can never be used to
   * publish an innovator's unsubmitted draft without their consent. Guarded to PLATFORM_ADMIN/
   * SYSTEM_ADMIN in the controller.
   */
  async publishDirect(id: string, actorId: string) {
    const innovation = await this.prisma.innovation.findUnique({ where: { id } });
    if (!innovation) throw new NotFoundException('Innovation not found');
    if (innovation.submittedById !== actorId) {
      throw new ForbiddenException('Only innovations you created yourself can be published directly');
    }
    if (innovation.reviewStatus !== 'DRAFT') {
      throw new BadRequestException('Only a draft can be published directly');
    }

    const now = new Date();
    const updated = await this.prisma.innovation.update({
      where: { id },
      data: { reviewStatus: 'PUBLISHED', submittedAt: now, publishedAt: now },
      include: DETAIL_INCLUDE,
    });

    await this.auditLog.record({
      actorId,
      action: 'INNOVATION_ADMIN_PUBLISHED',
      entityType: 'Innovation',
      entityId: id,
      metadata: { from: 'DRAFT', to: 'PUBLISHED' },
    });

    return updated;
  }

  async updateStatus(id: string, dto: UpdateStatusDto, actorId: string, actorRoles: Role[] = []) {
    const innovation = await this.prisma.innovation.findUnique({ where: { id } });
    if (!innovation) throw new NotFoundException('Innovation not found');

    const seniorRoles: Role[] = [
      Role.PLATFORM_ADMIN,
      Role.SYSTEM_ADMIN,
      Role.INSTITUTIONAL_COORDINATOR,
      Role.INNOVATION_MANAGER,
    ];
    const isSenior = actorRoles.some((r) => seniorRoles.includes(r));

    // Non-senior reviewers act as whichever review stage the submission is currently in. This is
    // decided by the submission's status, not by "has role X", because one person may hold
    // both reviewer roles. Checking each role independently made every action fail for such a
    // user: the Authenticity check rejected every UNDER_REVIEW submission the Preliminary check
    // had just allowed.
    let reviewerStage: ReviewStage | null = null;
    if (!isSenior) {
      const canPreliminary = actorRoles.includes(Role.PRELIMINARY_REVIEWER);
      const canAuthenticity = actorRoles.includes(Role.AUTHENTICITY_REVIEWER);
      if (innovation.reviewStatus === 'UNDER_REVIEW' && canPreliminary) {
        reviewerStage = 'PRELIMINARY_REVIEW';
        if (!['AUTHENTICITY_REVIEW', 'REJECTED'].includes(dto.reviewStatus)) {
          throw new ForbiddenException('At preliminary review you can only longlist (forward to authenticity review) or reject.');
        }
      } else if (innovation.reviewStatus === 'AUTHENTICITY_REVIEW' && canAuthenticity) {
        reviewerStage = 'AUTHENTICITY_REVIEW';
        if (!['SHORTLISTED', 'REJECTED'].includes(dto.reviewStatus)) {
          throw new ForbiddenException('At authenticity review you can only shortlist or reject.');
        }
      } else {
        // Only the two reviewer roles reach here (the controller admits seniors + reviewers).
        throw new ForbiddenException(
          `This submission is ${innovation.reviewStatus.replace(/_/g, ' ').toLowerCase()}, so it is not at a review stage you can act on.`,
        );
      }

      const reviewer = await this.prisma.user.findUnique({
        where: { id: actorId },
        select: { preliminaryReviewerCategoryIds: true, authenticityReviewerCategoryIds: true },
      });
      const categoryIds =
        reviewerStage === 'PRELIMINARY_REVIEW'
          ? reviewer?.preliminaryReviewerCategoryIds
          : reviewer?.authenticityReviewerCategoryIds;
      if (!categoryIds?.includes(innovation.categoryId)) {
        throw new ForbiddenException('This submission is outside your assigned review categories.');
      }
    }

    const allowed = ALLOWED_TRANSITIONS[innovation.reviewStatus] ?? [];
    if (!allowed.includes(dto.reviewStatus)) {
      throw new BadRequestException(
        `Cannot move from ${innovation.reviewStatus} to ${dto.reviewStatus}`,
      );
    }

    // Which stage's queue this rejection should surface in — derived from the FROM status, not
    // the actor's role, so a senior override (e.g. admin rejecting on a reviewer's behalf) is
    // still attributed to the correct stage. Null (cleared) on any transition away from REJECTED,
    // and also null for a REJECTED reached from neither UNDER_REVIEW nor AUTHENTICITY_REVIEW
    // (e.g. a coordinator rejecting from SHORTLISTED) — that rejection belongs to neither
    // reviewer's queue.
    const rejectedAtStage: ReviewStage | null =
      dto.reviewStatus !== 'REJECTED'
        ? null
        : innovation.reviewStatus === 'UNDER_REVIEW'
          ? 'PRELIMINARY_REVIEW'
          : innovation.reviewStatus === 'AUTHENTICITY_REVIEW'
            ? 'AUTHENTICITY_REVIEW'
            : null;

    // Records exactly which reviewer shortlisted this at the Authenticity stage, since a category
    // can have multiple Authenticity Reviewers assigned — attributed by actor, not role, so a
    // senior override is still credited to whoever actually clicked it. Left untouched on every
    // other transition (including later SELECTED/PUBLISHED moves made by other roles) so the
    // "Reviewed" tab keeps attributing to the original reviewer.
    const authenticityReviewedById =
      innovation.reviewStatus === 'AUTHENTICITY_REVIEW' && dto.reviewStatus === 'SHORTLISTED'
        ? actorId
        : innovation.authenticityReviewedById;

    const updated = await this.prisma.innovation.update({
      where: { id },
      data: {
        reviewStatus: dto.reviewStatus,
        reviewRemarks: dto.note ?? innovation.reviewRemarks,
        rejectedAtStage,
        authenticityReviewedById,
        publishedAt: dto.reviewStatus === 'PUBLISHED' ? new Date() : innovation.publishedAt,
      },
      include: DETAIL_INCLUDE,
    });

    // Preserve each reviewer's note as permanent history — reviewRemarks above only ever
    // holds the single latest note and gets overwritten by the next stage, but Authenticity
    // Reviewers must still see what the Preliminary Reviewer wrote, and Evaluators must still
    // see what both of them wrote, even across later reject/resubmit cycles.
    if (dto.note && reviewerStage) {
      await this.prisma.reviewComment.create({
        data: {
          innovationId: id,
          authorId: actorId,
          stage: reviewerStage,
          note: dto.note,
        },
      });
    }

    await this.auditLog.record({
      actorId,
      action: 'INNOVATION_STATUS_CHANGED',
      entityType: 'Innovation',
      entityId: id,
      metadata: { from: innovation.reviewStatus, to: dto.reviewStatus, note: dto.note },
    });

    return updated;
  }

  /**
   * Mark/unmark an innovation as featured — surfaces it in the homepage Featured section and the
   * public repository (`RepositoryService.featured`/`CARD_SELECT` already read `isFeatured`; this
   * is the first admin-facing way to set it on an *innovation*, mirroring the existing Challenge
   * featured-toggle pattern). Deliberately a separate small endpoint rather than routed through
   * the generic `PATCH /innovations/:id` update, so the audit entry carries a real before/after
   * instead of a bare "updated" with no metadata. Being featured doesn't require `PUBLISHED` —
   * it only becomes visible once the innovation is actually published, same as any other field set
   * ahead of time.
   */
  async updateFeatured(id: string, dto: UpdateFeaturedDto, actorId: string) {
    const innovation = await this.prisma.innovation.findUnique({ where: { id } });
    if (!innovation) throw new NotFoundException('Innovation not found');

    const updated = await this.prisma.innovation.update({
      where: { id },
      data: { isFeatured: dto.featured },
      include: DETAIL_INCLUDE,
    });

    await this.auditLog.record({
      actorId,
      action: 'INNOVATION_FEATURED_CHANGED',
      entityType: 'Innovation',
      entityId: id,
      metadata: { from: innovation.isFeatured, to: dto.featured },
    });

    return updated;
  }

  /**
   * Full comment history from Preliminary Review and Authenticity Review stages, in
   * chronological order — lets Authenticity Reviewers see what Preliminary Reviewers wrote,
   * and lets Evaluators see the full chain of notes from both earlier stages.
   */
  async listReviewComments(innovationId: string) {
    return this.prisma.reviewComment.findMany({
      where: { innovationId },
      include: { author: { select: { id: true, fullName: true } } },
      orderBy: { createdAt: 'asc' },
    });
  }

  /**
   * Admin's Recognition/Mentor/Fund approval decision — see the schema comment on
   * Innovation.recognitionApproved for why these three pairs plus one shared
   * approvalLetterUrl exist. Not gated on the matching "*Needed" flag: the frontend only shows
   * the fields the innovator actually requested, but the endpoint itself stays permissive so an
   * admin can still record a decision if a request was withdrawn/edited after the fact.
   */
  async updateApproval(id: string, dto: UpdateApprovalDto, actorId: string) {
    const innovation = await this.prisma.innovation.findUnique({ where: { id } });
    if (!innovation) throw new NotFoundException('Innovation not found');

    const { finalize, ...approvalFields } = dto;
    // "Save approval decisions" on the Admin Evaluations detail page doubles as the Admin's
    // approval decision (SELECTED -> APPROVED) when `finalize` is set — this is what moves the
    // innovation from the Pending tab to Reviewed, and makes ApprovalSection read-only afterward.
    // Deliberately NOT the same event as publication: APPROVED only means the Admin has recorded a
    // decision on the Recognition/Mentor/Fund requests, not that the innovation is live in the
    // public repository — publishing (APPROVED -> PUBLISHED) remains a separate, later action, not
    // triggered here. Guarded on the innovation still being at SELECTED so this is a no-op if it
    // was already decided, or hasn't reached that stage.
    const shouldApprove = Boolean(finalize) && innovation.reviewStatus === 'SELECTED';

    const updated = await this.prisma.innovation.update({
      where: { id },
      data: {
        ...approvalFields,
        ...(shouldApprove ? { reviewStatus: 'APPROVED' as ReviewStatus } : {}),
      },
      include: DETAIL_INCLUDE,
    });

    await this.auditLog.record({
      actorId,
      action: 'INNOVATION_APPROVAL_UPDATED',
      entityType: 'Innovation',
      entityId: id,
      metadata: { ...approvalFields, approvedViaDecision: shouldApprove },
    });

    return updated;
  }

  async addTeamMember(id: string, dto: AddTeamMemberDto, userId: string, roles: Role[]) {
    await this.assertOwnerOrAdmin(id, userId, roles);
    return this.prisma.innovationTeamMember.create({
      data: { innovationId: id, ...dto },
    });
  }

  async removeTeamMember(id: string, memberId: string, userId: string, roles: Role[]) {
    await this.assertOwnerOrAdmin(id, userId, roles);
    return this.prisma.innovationTeamMember.delete({ where: { id: memberId } });
  }

  async addAttachment(id: string, dto: AddAttachmentDto, userId: string, roles: Role[]) {
    await this.assertOwnerOrAdmin(id, userId, roles);
    const attachment = await this.prisma.innovationAttachment.create({
      data: { innovationId: id, ...dto },
    });

    await this.auditLog.record({
      actorId: userId,
      action: 'INNOVATION_MEDIA_UPLOADED',
      entityType: 'Innovation',
      entityId: id,
      metadata: { attachmentId: attachment.id, kind: attachment.kind, url: attachment.url, caption: attachment.caption },
    });

    return attachment;
  }

  async removeAttachment(id: string, attachmentId: string, userId: string, roles: Role[]) {
    await this.assertOwnerOrAdmin(id, userId, roles);
    const attachment = await this.prisma.innovationAttachment.delete({ where: { id: attachmentId } });

    await this.auditLog.record({
      actorId: userId,
      action: 'INNOVATION_MEDIA_REMOVED',
      entityType: 'Innovation',
      entityId: id,
      metadata: { attachmentId: attachment.id, kind: attachment.kind, url: attachment.url, caption: attachment.caption },
    });

    return attachment;
  }

  /**
   * Swaps the file behind an existing photo/video/document without changing its position in the
   * attachments list — distinct from remove-then-add, which the Repository Management UI needs
   * for a one-click "Replace" action that logs a single before/after audit entry instead of two
   * unrelated remove/add entries.
   */
  async replaceAttachment(id: string, attachmentId: string, dto: ReplaceAttachmentDto, userId: string, roles: Role[]) {
    await this.assertOwnerOrAdmin(id, userId, roles);
    const existing = await this.prisma.innovationAttachment.findUnique({ where: { id: attachmentId } });
    if (!existing || existing.innovationId !== id) throw new NotFoundException('Attachment not found');

    const updated = await this.prisma.innovationAttachment.update({
      where: { id: attachmentId },
      data: {
        url: dto.url,
        caption: dto.caption ?? existing.caption,
        mimeType: dto.mimeType ?? existing.mimeType,
        sizeBytes: dto.sizeBytes ?? existing.sizeBytes,
        kind: dto.kind ?? existing.kind,
      },
    });

    await this.auditLog.record({
      actorId: userId,
      action: 'INNOVATION_MEDIA_REPLACED',
      entityType: 'Innovation',
      entityId: id,
      metadata: { attachmentId, kind: updated.kind, previousUrl: existing.url, newUrl: updated.url },
    });

    return updated;
  }

  /**
   * Repository Management listing (Platform/System Admin only, guarded at the controller) —
   * scoped to innovations the public repository cares about: currently live (`PUBLISHED`),
   * taken down (`UNPUBLISHED`), or approved but never yet published (`APPROVED`) so this is also
   * the module's dedicated first-publish surface (previously only reachable via the Moderation
   * page's generic transition tool — see ROADMAP.md). See PROJECT_CONTEXT.md#business-rules.
   */
  async findForRepositoryManagement(filters: RepositoryFilterDto) {
    const page = filters.page ?? 1;
    const pageSize = filters.pageSize ?? 20;

    const where: Prisma.InnovationWhereInput = {
      reviewStatus: filters.status ? filters.status : { in: ['APPROVED', 'PUBLISHED', 'UNPUBLISHED'] },
      ...(filters.categoryId ? { categoryId: filters.categoryId } : {}),
      ...(filters.q
        ? {
            OR: [
              { titleEn: { contains: filters.q, mode: 'insensitive' } },
              { titleBn: { contains: filters.q, mode: 'insensitive' } },
              { innovationCode: { contains: filters.q, mode: 'insensitive' } },
            ],
          }
        : {}),
      ...(filters.fromDate || filters.toDate
        ? {
            publishedAt: {
              ...(filters.fromDate ? { gte: new Date(`${filters.fromDate}T00:00:00`) } : {}),
              ...(filters.toDate ? { lte: new Date(`${filters.toDate}T23:59:59.999`) } : {}),
            },
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.innovation.findMany({
        where,
        include: DETAIL_INCLUDE,
        // Postgres defaults nulls to the front on DESC — without an explicit `nulls: 'last'`,
        // never-published APPROVED innovations (publishedAt is null) would jump ahead of
        // recently-published ones instead of settling at the bottom.
        orderBy: { publishedAt: { sort: 'desc', nulls: 'last' } },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.innovation.count({ where }),
    ]);

    return { items, total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
  }

  /**
   * Admin activity log — every INNOVATION_* audit entry (status changes, media changes, approval
   * decisions), optionally scoped to one innovation. Backs both the Repository Management page's
   * per-innovation history panel and its "recent activity" feed. Platform/System Admin only.
   */
  async listActivityLog(filters: ActivityLogFilterDto) {
    const page = filters.page ?? 1;
    const pageSize = filters.pageSize ?? 25;

    const where: Prisma.AuditLogWhereInput = {
      entityType: 'Innovation',
      ...(filters.entityId ? { entityId: filters.entityId } : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        include: { actor: { select: { id: true, fullName: true, email: true } } },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return { items, total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
  }
}
