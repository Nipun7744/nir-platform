'use client';

import { Download } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useKpis, useFundUtilization, useServiceAnalytics, useUniversityStatistics } from '@/hooks/use-reports';
import { API_BASE_URL } from '@/lib/config';
import { useAuthStore } from '@/store/auth-store';

export default function ReportsPage() {
  const t = useTranslations('reports');
  const { data: kpis } = useKpis() as { data: any };
  const { data: fund } = useFundUtilization() as { data: any };
  const { data: analytics } = useServiceAnalytics() as { data: any };
  const { data: universityStatistics } = useUniversityStatistics() as { data: any };

  const downloadCsv = async () => {
    const accessToken = useAuthStore.getState().accessToken;
    const res = await fetch(`${API_BASE_URL}/reporting/export/innovations.csv`, {
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nir-innovations-report.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-extrabold text-ink-900">Reports & KPIs</h1>
        <button onClick={downloadCsv} className="focus-ring inline-flex items-center gap-1.5 rounded-full bg-ink-900 px-4 py-2 text-sm font-semibold text-white hover:bg-ink-800">
          <Download className="h-4 w-4" /> Export CSV
        </button>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-4">
        <div className="rounded-2xl border border-ink-100 bg-white p-5 shadow-card">
          <p className="text-2xl font-extrabold text-ink-900">{kpis?.avgReviewTimeDays ?? '—'}</p>
          <p className="mt-1 text-xs text-ink-500">Avg. review time (days)</p>
        </div>
        <div className="rounded-2xl border border-ink-100 bg-white p-5 shadow-card">
          <p className="text-2xl font-extrabold text-ink-900">{kpis?.adoptionRate ?? '—'}%</p>
          <p className="mt-1 text-xs text-ink-500">Adoption rate (scaled/commercialized)</p>
        </div>
        <div className="rounded-2xl border border-ink-100 bg-white p-5 shadow-card">
          <p className="text-2xl font-extrabold text-ink-900">{kpis?.publishedCount ?? '—'}</p>
          <p className="mt-1 text-xs text-ink-500">Published innovations</p>
        </div>
        <div className="rounded-2xl border border-ink-100 bg-white p-5 shadow-card">
          <p className="text-2xl font-extrabold text-ink-900">BDT {fund?.totalDisbursed?.toLocaleString() ?? 0}</p>
          <p className="mt-1 text-xs text-ink-500">Total funds disbursed</p>
        </div>
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-2">
        <div>
          <h2 className="font-display text-lg font-bold text-ink-900">Fund utilization by source</h2>
          <div className="mt-3 space-y-2">
            {fund && Object.entries(fund.bySource).map(([source, amount]) => (
              <div key={source} className="flex justify-between rounded-lg border border-ink-100 bg-white px-3 py-2 text-sm">
                <span className="text-ink-600">{source.replace(/_/g, ' ')}</span>
                <span className="font-semibold text-ink-800">BDT {Number(amount).toLocaleString()}</span>
              </div>
            ))}
            {fund && Object.keys(fund.bySource).length === 0 && <p className="text-sm text-ink-400">No disbursements recorded yet.</p>}
          </div>
        </div>

        <div>
          <h2 className="font-display text-lg font-bold text-ink-900">Submissions by status</h2>
          <div className="mt-3 space-y-2">
            {analytics?.byStatus.map((s: any) => (
              <div key={s.status} className="flex justify-between rounded-lg border border-ink-100 bg-white px-3 py-2 text-sm">
                <span className="text-ink-600">{s.status.replace(/_/g, ' ')}</span>
                <span className="font-semibold text-ink-800">{s.count}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <section className="mt-10">
        <h2 className="font-display text-lg font-bold text-ink-900">{t('universityStatsTitle')}</h2>
        <p className="mt-1 text-sm text-ink-500">{t('universityStatsDescription')}</p>
        <div className="mt-3 overflow-x-auto rounded-xl border border-ink-100 bg-white shadow-card">
          <table className="w-full min-w-[32rem] text-left text-sm">
            <thead className="bg-ink-50 text-xs uppercase tracking-wide text-ink-500">
              <tr>
                <th scope="col" className="px-4 py-3">{t('universityName')}</th>
                <th scope="col" className="px-4 py-3">{t('universityType')}</th>
                <th scope="col" className="px-4 py-3 text-right">{t('universitySubmissionCount')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {universityStatistics?.byUniversity.map((university: any) => (
                <tr key={university.universityId}>
                  <td className="px-4 py-3 text-ink-700">{university.nameEn}</td>
                  <td className="px-4 py-3 text-ink-500">
                    {university.type === 'PUBLIC'
                      ? t('publicUniversity')
                      : university.type === 'PRIVATE'
                        ? t('privateUniversity')
                        : '—'}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-ink-800">{university.count}</td>
                </tr>
              ))}
              {universityStatistics?.byUniversity.length === 0 && (
                <tr><td className="px-4 py-4 text-ink-400" colSpan={3}>{t('noUniversitySubmissions')}</td></tr>
              )}
            </tbody>
            {universityStatistics && (
              <tfoot className="border-t border-ink-200 bg-ink-50 text-sm font-medium text-ink-600">
                <tr>
                  <th scope="row" className="px-4 py-3">{t('notApplicableUniversity')}</th>
                  <td className="px-4 py-3">—</td>
                  <td className="px-4 py-3 text-right">{universityStatistics.notApplicableCount}</td>
                </tr>
                <tr>
                  <th scope="row" className="px-4 py-3">{t('universityNotSpecified')}</th>
                  <td className="px-4 py-3">—</td>
                  <td className="px-4 py-3 text-right">{universityStatistics.noUniversityCount}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>
    </div>
  );
}
