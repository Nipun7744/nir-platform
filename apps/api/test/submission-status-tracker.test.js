// Unit tests for src/innovations/submission-status-tracker.ts (run against compiled dist output).
// Run: npm run build && node --test test/submission-status-tracker.test.js (from apps/api)
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const {
  buildSubmissionStatusTracker,
  extractStatusTransitions,
  getPrimaryWorkflowStatuses,
} = require('../dist/innovations/submission-status-tracker');

const date = (value) => new Date(`2026-12-${value}T12:00:00.000Z`);

describe('submission status tracker', () => {
  test('uses the configured workflow and leaves pending-stage dates empty', () => {
    const transitions = [
      { from: 'DRAFT', to: 'UNDER_REVIEW', occurredAt: date('02') },
      { from: 'UNDER_REVIEW', to: 'AUTHENTICITY_REVIEW', occurredAt: date('04') },
    ];
    const tracker = buildSubmissionStatusTracker({
      currentStatus: 'AUTHENTICITY_REVIEW',
      transitions,
      createdAt: date('01'),
      submittedAt: date('02'),
      publishedAt: null,
      latestFeedback: null,
    });

    assert.deepEqual(getPrimaryWorkflowStatuses(), [
      'DRAFT',
      'UNDER_REVIEW',
      'AUTHENTICITY_REVIEW',
      'SHORTLISTED',
      'SELECTED',
      'APPROVED',
      'PUBLISHED',
    ]);
    assert.deepEqual(tracker.completedStages.map((stage) => stage.status), ['DRAFT', 'UNDER_REVIEW']);
    assert.equal(tracker.currentStage.occurredAt.getTime(), date('04').getTime());
    assert.ok(tracker.pendingStages.every((stage) => stage.occurredAt === null));
  });

  test('marks rejected submissions for revision and preserves the latest permitted feedback', () => {
    const transitions = [
      { from: 'DRAFT', to: 'UNDER_REVIEW', occurredAt: date('02') },
      { from: 'UNDER_REVIEW', to: 'AUTHENTICITY_REVIEW', occurredAt: date('04') },
      { from: 'AUTHENTICITY_REVIEW', to: 'REJECTED', occurredAt: date('06') },
    ];
    const tracker = buildSubmissionStatusTracker({
      currentStatus: 'REJECTED',
      transitions,
      createdAt: date('01'),
      submittedAt: date('02'),
      publishedAt: null,
      latestFeedback: 'Please clarify the impact.',
    });

    assert.equal(tracker.actionRequired, 'UPDATE_AND_RESUBMIT');
    assert.equal(tracker.currentStage.status, 'REJECTED');
    assert.deepEqual(tracker.completedStages.map((stage) => stage.status), [
      'DRAFT',
      'UNDER_REVIEW',
      'AUTHENTICITY_REVIEW',
    ]);
    assert.equal(tracker.pendingStages[0].status, 'UNDER_REVIEW');
    assert.equal(tracker.latestFeedback, 'Please clarify the impact.');
  });

  test('does not mark review stages complete for a direct admin publication', () => {
    const tracker = buildSubmissionStatusTracker({
      currentStatus: 'PUBLISHED',
      transitions: [{ from: 'DRAFT', to: 'PUBLISHED', occurredAt: date('03') }],
      createdAt: date('01'),
      submittedAt: date('03'),
      publishedAt: date('03'),
      latestFeedback: null,
    });

    assert.deepEqual(tracker.completedStages.map((stage) => stage.status), ['DRAFT']);
    assert.equal(tracker.currentStage.status, 'PUBLISHED');
    assert.deepEqual(tracker.pendingStages, []);
  });

  test('preserves direct-publication history after the innovation is unpublished', () => {
    const tracker = buildSubmissionStatusTracker({
      currentStatus: 'UNPUBLISHED',
      transitions: [
        { from: 'DRAFT', to: 'PUBLISHED', occurredAt: date('03') },
        { from: 'PUBLISHED', to: 'UNPUBLISHED', occurredAt: date('05') },
      ],
      createdAt: date('01'),
      submittedAt: date('03'),
      publishedAt: date('03'),
      latestFeedback: null,
    });

    assert.deepEqual(tracker.completedStages.map((stage) => stage.status), ['DRAFT', 'PUBLISHED']);
    assert.equal(tracker.currentStage.status, 'UNPUBLISHED');
  });

  test('reconstructs evaluator decisions from the evaluation audit event', () => {
    const transitions = extractStatusTransitions([
      { action: 'INNOVATION_SUBMITTED_FOR_REVIEW', createdAt: date('02'), metadata: {} },
      { action: 'INNOVATION_STATUS_CHANGED', createdAt: date('04'), metadata: { from: 'UNDER_REVIEW', to: 'AUTHENTICITY_REVIEW' } },
      { action: 'INNOVATION_STATUS_CHANGED', createdAt: date('05'), metadata: { from: 'AUTHENTICITY_REVIEW', to: 'SHORTLISTED' } },
      { action: 'EVALUATION_SUBMITTED', createdAt: date('06'), metadata: { recommendation: 'SHORTLIST' } },
    ]);

    assert.deepEqual(transitions.slice(-1), [
      { from: 'SHORTLISTED', to: 'SELECTED', occurredAt: date('06') },
    ]);
  });
});
