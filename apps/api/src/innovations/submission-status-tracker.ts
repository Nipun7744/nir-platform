import { ReviewStatus } from '@prisma/client';

// SELECTED -> APPROVED is an approval decision; APPROVED -> PUBLISHED is a separate publication
// action. Direct admin publication is handled by its explicit audit event, not this transition map.
export const ALLOWED_TRANSITIONS: Record<ReviewStatus, ReviewStatus[]> = {
  DRAFT: ['UNDER_REVIEW'],
  UNDER_REVIEW: ['AUTHENTICITY_REVIEW', 'REJECTED', 'ARCHIVED'],
  AUTHENTICITY_REVIEW: ['SHORTLISTED', 'REJECTED', 'ARCHIVED'],
  SHORTLISTED: ['SELECTED', 'REJECTED', 'ARCHIVED'],
  SELECTED: ['APPROVED', 'ARCHIVED'],
  APPROVED: ['PUBLISHED', 'ARCHIVED'],
  REJECTED: ['UNDER_REVIEW', 'ARCHIVED'],
  PUBLISHED: ['UNPUBLISHED', 'ARCHIVED'],
  UNPUBLISHED: ['PUBLISHED', 'ARCHIVED'],
  ARCHIVED: ['UNDER_REVIEW'],
};

export interface StatusTransition {
  from: ReviewStatus;
  to: ReviewStatus;
  occurredAt: Date;
}

export interface WorkflowStage {
  status: ReviewStatus;
  occurredAt: Date | null;
}

export interface SubmissionStatusTracker {
  completedStages: WorkflowStage[];
  currentStage: WorkflowStage;
  pendingStages: WorkflowStage[];
  actionRequired: 'COMPLETE_AND_SUBMIT' | 'UPDATE_AND_RESUBMIT' | null;
  latestFeedback: string | null;
}

export interface StatusAuditEvent {
  action: string;
  createdAt: Date;
  metadata: unknown;
}

const isReviewStatus = (value: unknown): value is ReviewStatus =>
  typeof value === 'string' && Object.values(ReviewStatus).includes(value as ReviewStatus);

function metadataRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function extractStatusTransitions(events: StatusAuditEvent[]): StatusTransition[] {
  let reconstructedStatus: ReviewStatus = 'DRAFT';
  const transitions: StatusTransition[] = [];

  for (const event of events) {
    const metadata = metadataRecord(event.metadata);
    const nestedTransition = metadataRecord(metadata.statusTransition);
    const from = isReviewStatus(nestedTransition.from)
      ? nestedTransition.from
      : isReviewStatus(metadata.from)
        ? metadata.from
        : undefined;
    const to = isReviewStatus(nestedTransition.to)
      ? nestedTransition.to
      : isReviewStatus(metadata.to)
        ? metadata.to
        : undefined;

    if (from && to) {
      transitions.push({ from, to, occurredAt: event.createdAt });
      reconstructedStatus = to;
      continue;
    }

    if (event.action === 'INNOVATION_SUBMITTED_FOR_REVIEW') {
      const source =
        reconstructedStatus === 'DRAFT' || reconstructedStatus === 'REJECTED'
          ? reconstructedStatus
          : undefined;
      if (source) {
        transitions.push({ from: source, to: 'UNDER_REVIEW', occurredAt: event.createdAt });
        reconstructedStatus = 'UNDER_REVIEW';
      }
      continue;
    }

    if (event.action === 'EVALUATION_SUBMITTED' && reconstructedStatus === 'SHORTLISTED') {
      const nextStatus =
        metadata.recommendation === 'SHORTLIST'
          ? 'SELECTED'
          : metadata.recommendation === 'REJECT'
            ? 'REJECTED'
            : null;
      if (nextStatus) {
        transitions.push({ from: 'SHORTLISTED', to: nextStatus, occurredAt: event.createdAt });
        reconstructedStatus = nextStatus;
      }
      continue;
    }

    if (
      event.action === 'INNOVATION_APPROVAL_UPDATED' &&
      metadata.approvedViaDecision === true &&
      reconstructedStatus === 'SELECTED'
    ) {
      transitions.push({ from: 'SELECTED', to: 'APPROVED', occurredAt: event.createdAt });
      reconstructedStatus = 'APPROVED';
    }
  }

  return transitions;
}

export function getPrimaryWorkflowStatuses(): ReviewStatus[] {
  const queue: ReviewStatus[][] = [['DRAFT']];
  const visited = new Set<ReviewStatus>(['DRAFT']);

  while (queue.length) {
    const path = queue.shift()!;
    const current = path[path.length - 1];
    if (current === 'PUBLISHED') return path;

    for (const next of ALLOWED_TRANSITIONS[current]) {
      if (visited.has(next)) continue;
      visited.add(next);
      queue.push([...path, next]);
    }
  }

  throw new Error('Configured innovation workflow has no path from DRAFT to PUBLISHED');
}

export function buildSubmissionStatusTracker(input: {
  currentStatus: ReviewStatus;
  transitions: StatusTransition[];
  createdAt: Date;
  submittedAt: Date | null;
  publishedAt: Date | null;
  latestFeedback: string | null;
}): SubmissionStatusTracker {
  const primaryStatuses = getPrimaryWorkflowStatuses();
  const lastTransitionTo = (status: ReviewStatus) =>
    [...input.transitions].reverse().find((transition) => transition.to === status);
  const isDirectPublication = input.transitions.some(
    (transition) => transition.from === 'DRAFT' && transition.to === 'PUBLISHED',
  );
  const stagesThrough = (status: ReviewStatus) => {
    if (status === 'PUBLISHED' && isDirectPublication) return ['DRAFT', 'PUBLISHED'] as ReviewStatus[];
    const index = primaryStatuses.indexOf(status);
    return index >= 0 ? primaryStatuses.slice(0, index + 1) : [];
  };
  const stage = (status: ReviewStatus, occurredAt?: Date | null): WorkflowStage => {
    if (occurredAt !== undefined) return { status, occurredAt };
    const transitionDate = lastTransitionTo(status)?.occurredAt;
    return {
      status,
      occurredAt:
        transitionDate ??
        (status === 'DRAFT'
          ? input.createdAt
          : status === 'UNDER_REVIEW'
            ? input.submittedAt
            : status === 'PUBLISHED'
              ? input.publishedAt
              : null),
    };
  };

  let completedStatuses: ReviewStatus[] = [];
  let pendingStatuses: ReviewStatus[] = [];
  const currentIndex = primaryStatuses.indexOf(input.currentStatus);

  if (currentIndex >= 0) {
    if (input.currentStatus === 'PUBLISHED' && isDirectPublication) {
      completedStatuses = ['DRAFT'];
    } else {
      completedStatuses = primaryStatuses.slice(0, currentIndex);
    }
    pendingStatuses = primaryStatuses.slice(currentIndex + 1);
  } else if (input.currentStatus === 'REJECTED') {
    const rejectedFrom = lastTransitionTo('REJECTED')?.from;
    const rejectedFromIndex = rejectedFrom ? primaryStatuses.indexOf(rejectedFrom) : -1;
    completedStatuses =
      rejectedFromIndex >= 0 ? primaryStatuses.slice(0, rejectedFromIndex + 1) : [];
    pendingStatuses = primaryStatuses.slice(1);
  } else if (input.currentStatus === 'UNPUBLISHED') {
    completedStatuses = stagesThrough('PUBLISHED');
  } else if (input.currentStatus === 'ARCHIVED') {
    const archivedFrom = lastTransitionTo('ARCHIVED')?.from;
    const lastRejectedFrom = lastTransitionTo('REJECTED')?.from;
    const completedThrough =
      archivedFrom === 'REJECTED'
        ? lastRejectedFrom
        : archivedFrom === 'UNPUBLISHED'
          ? 'PUBLISHED'
          : archivedFrom;
    completedStatuses = completedThrough ? stagesThrough(completedThrough) : [];
  }

  return {
    completedStages: completedStatuses.map((status) => stage(status)),
    currentStage: stage(input.currentStatus),
    pendingStages: pendingStatuses.map((status) => stage(status, null)),
    actionRequired:
      input.currentStatus === 'DRAFT'
        ? 'COMPLETE_AND_SUBMIT'
        : input.currentStatus === 'REJECTED'
          ? 'UPDATE_AND_RESUBMIT'
          : null,
    latestFeedback: input.latestFeedback,
  };
}
