import MetricCard from './MetricCard';

export default function JobSummary({ stats }) {
  const cards = [
    ['Distinct jobs', stats.totalRawInDatabase, 'fa-briefcase'],
    ['Added today (IST)', stats.newJobsToday, 'fa-calendar-plus'],
    ['Awaiting evaluation', stats.rawJobsCount, 'fa-clock'],
    ['Profile matches', stats.matchedJobsCount, 'fa-user-check'],
    ['New matches', stats.newJobsCount, 'fa-star'],
    ['Applied', stats.appliedJobsCount, 'fa-paper-plane'],
  ];
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold text-textMain">Distinct jobs in storage</h2>
      <p className="text-xs text-textMuted">Each posting counts once, even when seen on multiple scans. Stored jobs may have closed.</p>
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {cards.map(([title, value, icon]) => (
          <MetricCard key={title} title={title} value={value?.toLocaleString('en-IN')} icon={icon} />
        ))}
      </div>
    </section>
  );
}
