'use client';

import { useMemo, useState } from 'react';
import { ChartColumn } from 'lucide-react';
import { toast } from 'sonner';
import type { Usage as Row, UsageFilter } from '@/types';
import { Ranked, SpendColumns } from '@/components/Charts';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Empty, Notice, Page, Select } from '@/components/ui/misc';
import { useApp } from '@/lib/app';
import { backend, errorMessage } from '@/lib/backend';
import { toCsv } from '@/lib/export';
import { compact, count, dateTime, usd } from '@/lib/format';
import { shortModel } from '@/lib/models';
import { inPlan } from '@/lib/providers';
import { columns, csvRow, periodStart, PERIODS, type Period } from '@/lib/usage';
import { useLoad } from '@/lib/useLoad';

const PAGE = 50;
const STATUS = { ok: 'Done', error: 'Failed', stopped: 'Stopped' } as const;
const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default function Usage() {
  // Changes whenever a call finishes, so the page stays current while work runs elsewhere.
  const { monthCost } = useApp();
  const [period, setPeriod] = useState<Period>('30');
  const [pick, setPick] = useState<Pick<UsageFilter, 'model' | 'feature' | 'projectId' | 'status'>>({});
  const [page, setPage] = useState(0);
  const [detail, setDetail] = useState<Row | null>(null);
  const from = useMemo(() => periodStart(period), [period]);
  const filter = useMemo(() => ({ ...pick, from }), [pick, from]);

  // What the menus offer: everything used in the period, whatever else is filtered.
  const all = useLoad(() => backend.usageSummary({ from }), [from, monthCost]);
  const summary = useLoad(() => backend.usageSummary(filter), [filter, monthCost]);
  const log = useLoad(() => backend.usageLog({ ...filter, limit: PAGE, offset: page * PAGE }), [filter, page, monthCost]);
  const choose = (change: typeof pick) => { setPick((p) => ({ ...p, ...change })); setPage(0); };

  const exportCsv = async () => {
    try {
      const { rows } = await backend.usageLog({ ...filter, limit: 100_000 });
      if (await backend.saveFile('ai-usage.csv', new Blob([toCsv(rows.map(csvRow))], { type: 'text/csv' }))) toast.success(`${count(rows.length, 'row')} exported`);
    } catch (e) {
      toast.error('The file was not saved', { description: errorMessage(e) });
    }
  };
  const s = summary.data;
  const filtered = Object.values(pick).some(Boolean);
  const pages = Math.ceil((log.data?.total ?? 0) / PAGE);
  const project = (b: { key: string; label: string | null }) => b.label ?? (b.key ? 'Deleted project' : 'No project');

  return (
    <Page title="Usage" description="What each AI call cost, as billed by OpenRouter." actions={<Button variant="outline" disabled={!log.data?.total} onClick={() => void exportCsv()}>Export CSV</Button>}>
      <div className="mb-8 flex flex-wrap items-center gap-2">
        <Select aria-label="Period" value={period} onChange={(e) => { setPeriod(e.target.value as Period); setPage(0); }}>{PERIODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
        <Select aria-label="Model" className="max-w-56" value={pick.model ?? ''} onChange={(e) => choose({ model: e.target.value || undefined })}>
          <option value="">All models</option>
          {all.data?.byModel.map((b) => <option key={b.key} value={b.key}>{shortModel(b.key)}</option>)}
        </Select>
        <Select aria-label="Feature" value={pick.feature ?? ''} onChange={(e) => choose({ feature: e.target.value || undefined })}>
          <option value="">All features</option>
          {all.data?.byFeature.map((b) => <option key={b.key} value={b.key}>{sentence(b.key)}</option>)}
        </Select>
        <Select aria-label="Project" className="max-w-56" value={pick.projectId ?? ''} onChange={(e) => choose({ projectId: e.target.value || undefined })}>
          <option value="">All projects</option>
          {all.data?.byProject.filter((b) => b.key).map((b) => <option key={b.key} value={b.key}>{project(b)}</option>)}
        </Select>
        <Select aria-label="Result" value={pick.status ?? ''} onChange={(e) => choose({ status: e.target.value || undefined })}>
          <option value="">All results</option>
          {Object.entries(STATUS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </Select>
        {filtered && <Button variant="ghost" size="sm" onClick={() => { setPick({}); setPage(0); }}>Clear filters</Button>}
      </div>
      {(summary.error || log.error) && <Notice tone="error">{summary.error ?? log.error}</Notice>}
      {s && s.calls === 0 && <Empty icon={ChartColumn} title={filtered ? 'No calls match these filters' : 'No AI calls in this period'}>Every search plan, answer, document and image is listed here with its real cost.</Empty>}
      {s && s.calls > 0 && (
        <>
          <div className="grid gap-10 lg:grid-cols-[13rem_minmax(0,1fr)]">
            <dl className="space-y-4">
              <div><dt className="text-muted-foreground">Total cost</dt><dd className="text-3xl font-semibold tracking-tight">{usd(s.cost)}</dd></div>
              <div><dt className="text-muted-foreground">Calls</dt><dd className="text-lg font-medium">{s.calls.toLocaleString('en')}{s.failed > 0 && <span className="ml-2 text-sm font-normal text-muted-foreground">{s.failed} failed</span>}</dd></div>
              <div><dt className="text-muted-foreground">Tokens read and written</dt><dd className="text-lg font-medium">{compact(s.promptTokens)} and {compact(s.completionTokens)}</dd></div>
            </dl>
            <SpendColumns data={columns(s.byDay, from)} />
          </div>
          <div className="mt-12 grid gap-10 md:grid-cols-3">
            <Ranked title="By feature" data={s.byFeature} name={(b) => sentence(b.key)} onPick={(feature) => choose({ feature })} />
            <Ranked title="By model" data={s.byModel} name={(b) => shortModel(b.key)} onPick={(model) => choose({ model })} />
            <Ranked title="By project" data={s.byProject} name={project} onPick={(projectId) => choose({ projectId })} />
          </div>
          <section className="mt-12">
            <h2 className="mb-3 text-base">Every call</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left whitespace-nowrap">
                <thead className="text-xs text-muted-foreground">
                  <tr className="border-b [&>th]:py-2 [&>th]:pr-4 [&>th]:font-medium">
                    <th>When</th><th>Feature</th><th>Model</th><th>Project</th><th className="text-right">Tokens</th><th className="text-right">Time</th><th>Result</th><th className="text-right">Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {log.data?.rows.map((r) => (
                    <tr key={r.id} className="relative border-b hover:bg-surface [&>td]:py-2 [&>td]:pr-4">
                      <td><button type="button" className="after:absolute after:inset-0" onClick={() => setDetail(r)}>{dateTime(r.createdAt)}</button></td>
                      <td>{sentence(r.feature)}</td>
                      <td className="max-w-48 truncate">{shortModel(r.model)}</td>
                      <td className="max-w-40 truncate text-muted-foreground">{r.projectName ?? (r.projectId ? 'Deleted project' : '')}</td>
                      <td className="text-right">{compact(r.promptTokens + r.completionTokens)}</td>
                      <td className="text-right">{(r.durationMs / 1000).toFixed(1)} s</td>
                      <td className={r.status === 'error' ? 'text-destructive' : r.status === 'stopped' ? 'text-warning' : 'text-muted-foreground'}>{STATUS[r.status]}</td>
                      <td className="text-right">{inPlan(r.provider) ? <span className="text-muted-foreground">In your plan</span> : usd(r.cost)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {pages > 1 && (
              <div className="mt-3 flex items-center justify-end gap-2">
                <span className="mr-2 text-muted-foreground">Page {page + 1} of {pages}</span>
                <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(page - 1)}>Newer</Button>
                <Button size="sm" variant="outline" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Older</Button>
              </div>
            )}
          </section>
        </>
      )}
      <Dialog open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent aria-describedby={undefined}>
          <DialogHeader><DialogTitle>{detail && sentence(detail.feature)}</DialogTitle></DialogHeader>
          {detail && (
            <dl className="grid grid-cols-[9rem_minmax(0,1fr)] gap-y-2 [&>dd]:break-words [&>dt]:text-muted-foreground">
              <dt>When</dt><dd>{new Date(detail.createdAt).toLocaleString()}</dd>
              <dt>Model</dt><dd>{detail.model}</dd>
              {detail.provider && <><dt>Provider</dt><dd>{detail.provider}</dd></>}
              {detail.projectName && <><dt>Project</dt><dd>{detail.projectName}</dd></>}
              <dt>Cost</dt><dd>{inPlan(detail.provider) ? `Counts in your plan with ${detail.provider}` : usd(detail.cost)}</dd>
              <dt>Tokens read</dt><dd>{detail.promptTokens.toLocaleString('en')}{detail.cachedTokens > 0 && `, ${detail.cachedTokens.toLocaleString('en')} from cache`}</dd>
              <dt>Tokens written</dt><dd>{detail.completionTokens.toLocaleString('en')}{detail.reasoningTokens > 0 && `, ${detail.reasoningTokens.toLocaleString('en')} for reasoning`}</dd>
              <dt>Time</dt><dd>{(detail.durationMs / 1000).toFixed(1)} s</dd>
              <dt>Result</dt><dd>{STATUS[detail.status]}</dd>
              {detail.error && <><dt>Error</dt><dd className="text-destructive">{detail.error}</dd></>}
              {detail.generationId && <><dt>OpenRouter id</dt><dd className="select-all">{detail.generationId}</dd></>}
            </dl>
          )}
        </DialogContent>
      </Dialog>
    </Page>
  );
}
