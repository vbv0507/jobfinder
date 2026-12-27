const number = value => value == null ? '—' : value.toLocaleString('en-IN');

function Group({ title, note, rows }) {
  return (
    <section className="rounded-xl border border-border bg-surface p-4">
      <h3 className="font-semibold text-textMain">{title}</h3>
      <dl className="my-3 divide-y divide-border">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-3 py-2 text-sm">
            <dt className="text-textMuted">{label}</dt>
            <dd className="font-semibold text-textMain tabular-nums">{number(value)}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-textMuted leading-relaxed">{note}</p>
    </section>
  );
}

export default function JobSummary({ stats, metrics }) {
  const history = stats.scanHistory;
  return (
    <div className="grid gap-4 lg:grid-cols-3 mb-6">
      <Group title="Jobs in storage" rows={[
        ['Distinct job records', stats.totalRawInDatabase],
        ['Added today (IST)', stats.newJobsToday],
        ['Awaiting evaluation', stats.rawJobsCount],
        ['Stored matches', stats.matchedJobsCount],
        ['Matches marked new', stats.newJobsCount],
      ]} note="Job records are keyed by company and job ID. Stored jobs may have closed. Matches are tracked separately." />
      <Group title="Scan activity" rows={[
        ['Latest finished scan', metrics?.['Raw Jobs']],
        ['Recent scan records', history?.recentRuns],
        ['Listings in recent scans', history?.recentListings],
        ['Archived scan records', history?.archivedRuns],
        ['Listings in archived scans', history?.archivedListings],
      ]} note="Every appearance counts. One posting seen in five scans counts five times. The archive cannot identify unique jobs across all scans." />
      <Group title="Profile evaluations" rows={[
        ['Evaluated records', stats.totalProcessed],
        ['Rejected by screening', stats.totalRejected],
        ['Matches including archive', stats.totalMatchedToUser],
        ['Archived matches', stats.archivedMatchedCount],
        ['Match rate', stats.userMatchRate == null ? null : stats.userMatchRate + '%'],
      ]} note="The match rate uses evaluated records only. Matches include jobs you later applied to or dismissed." />
    </div>
  );
}
