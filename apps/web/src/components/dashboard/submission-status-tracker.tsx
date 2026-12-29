'use client';

import { AlertCircle, CheckCircle2, Circle, CircleDot } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

export interface SubmissionStatusStage {
  status: string;
  occurredAt: string | null;
}

export interface SubmissionStatusTrackerData {
  completedStages: SubmissionStatusStage[];
  currentStage: SubmissionStatusStage;
  pendingStages: SubmissionStatusStage[];
  actionRequired: 'COMPLETE_AND_SUBMIT' | 'UPDATE_AND_RESUBMIT' | null;
  latestFeedback: string | null;
}

interface Props {
  tracker?: SubmissionStatusTrackerData;
  compact?: boolean;
  labelForStatus?: (status: string) => string;
}

type StageState = 'completed' | 'current' | 'pending';

function titleCase(value: string) {
  return value.toLowerCase().replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}

function StageIcon({ state }: { state: StageState }) {
  if (state === 'completed') return <CheckCircle2 className="h-5 w-5 text-brand-600" aria-hidden="true" />;
  if (state === 'current') return <CircleDot className="h-5 w-5 text-sun-600" aria-hidden="true" />;
  return <Circle className="h-5 w-5 text-ink-300" aria-hidden="true" />;
}

export function SubmissionStatusTracker({ tracker, compact = false, labelForStatus }: Props) {
  const t = useTranslations('submissionTracker');
  const locale = useLocale();

  if (!tracker) return null;

  const allStages: Array<{ stage: SubmissionStatusStage; state: StageState }> = [
    ...tracker.completedStages.map((stage) => ({ stage, state: 'completed' as const })),
    { stage: tracker.currentStage, state: 'current' },
    ...tracker.pendingStages.map((stage) => ({ stage, state: 'pending' as const })),
  ];
  const total = allStages.length;
  const progress = total ? ((tracker.completedStages.length + 1) / total) * 100 : 0;
  const formatStatus = (status: string) => {
    const label = labelForStatus?.(status) ?? status.replace(/_/g, ' ');
    return titleCase(label);
  };
  const formatDate = (value: string | null) => {
    if (!value) return null;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;
    return new Intl.DateTimeFormat(locale === 'bn' ? 'bn-BD' : 'en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(date);
  };

  if (compact) {
    return (
      <div className="mt-3" aria-label={t('heading')}>
        <div className="flex items-center justify-between gap-3 text-xs">
          <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold text-ink-700">
            <CircleDot className="h-4 w-4 shrink-0 text-sun-600" aria-hidden="true" />
            <span className="truncate">{formatStatus(tracker.currentStage.status)}</span>
          </span>
          <span className="shrink-0 text-ink-500">
            {t('progressCount', {
              completed: tracker.completedStages.length + 1,
              total,
            })}
          </span>
        </div>
        <div
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink-100"
          role="progressbar"
          aria-label={t('heading')}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress)}
        >
          <div
            className="h-full rounded-full bg-brand-500 transition-[width] duration-300 motion-reduce:transition-none"
            style={{ width: `${progress}%` }}
          />
        </div>
        {tracker.actionRequired && (
          <p className="mt-2 flex items-start gap-1.5 text-xs font-medium text-ink-700">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {t('actionRequired')}
          </p>
        )}
      </div>
    );
  }

  return (
    <section className="rounded-2xl border border-ink-100 bg-white p-5 shadow-card sm:p-6">
      <h2 className="font-display text-lg font-bold text-ink-900">{t('heading')}</h2>
      <p className="mt-1 text-sm text-ink-500">
        {t('currentStatus')}: <span className="font-semibold text-ink-800">{formatStatus(tracker.currentStage.status)}</span>
      </p>

      <ol className="mt-5 space-y-0" aria-label={t('heading')}>
        {allStages.map(({ stage, state }, index) => {
          const date = state === 'pending' ? null : formatDate(stage.occurredAt);
          const stateLabel =
            state === 'completed' ? t('completed') : state === 'current' ? t('inProgress') : t('upcoming');
          return (
            <li
              key={`${stage.status}-${state}-${index}`}
              className="relative flex gap-3 pb-5 last:pb-0"
              aria-current={state === 'current' ? 'step' : undefined}
            >
              {index < allStages.length - 1 && (
                <span
                  className={`absolute left-[9px] top-5 h-[calc(100%-1rem)] w-px ${
                    state === 'completed' ? 'bg-brand-300' : 'bg-ink-200'
                  }`}
                  aria-hidden="true"
                />
              )}
              <span className="relative z-10 shrink-0 bg-white">
                <StageIcon state={state} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <span className={`text-sm font-semibold ${state === 'pending' ? 'text-ink-400' : 'text-ink-800'}`}>
                    {formatStatus(stage.status)}
                  </span>
                  <span className="text-xs text-ink-500">
                    {date ?? stateLabel}
                  </span>
                </div>
                {date && <span className="sr-only">{stateLabel}</span>}
              </div>
            </li>
          );
        })}
      </ol>

      {tracker.actionRequired && (
        <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-sun-100 bg-sun-50 p-4 text-sm text-ink-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-bold">{t('actionRequired')}</p>
            <p className="mt-1">
              {tracker.actionRequired === 'COMPLETE_AND_SUBMIT'
                ? t('completeDraftAction')
                : t('resubmitAction')}
            </p>
          </div>
        </div>
      )}

      {tracker.latestFeedback && (
        <div className="mt-5 rounded-xl border border-brand-100 bg-brand-50/60 p-4">
          <h3 className="text-sm font-bold text-ink-800">{t('latestFeedback')}</h3>
          <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-ink-700">
            {tracker.latestFeedback}
          </p>
        </div>
      )}
    </section>
  );
}
