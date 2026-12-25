export default function MetricCard({ title, value = '--', icon, color = 'text-primary', badge = null }) {
  return (
    <div className="bg-surface border border-border rounded-lg p-4 shadow-sm hover:border-border/80 transition-colors flex flex-col justify-center">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2 overflow-hidden">
          <div className={`w-6 h-6 rounded-md bg-surfaceHover flex items-center justify-center ${color} shrink-0`}>
            <i className={`fa-solid ${icon} text-xs`} />
          </div>
          <h4 className="text-xs font-medium text-textMuted truncate" title={title}>
            {title}
          </h4>
        </div>
        {badge && (
          <span className="text-[10px] font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 rounded shrink-0">
            {badge}
          </span>
        )}
      </div>
      <p className="text-xl font-bold text-textMain leading-none">{value}</p>
    </div>
  );
}
