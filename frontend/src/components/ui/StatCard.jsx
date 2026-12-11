export default function StatCard({ label, value, detail, icon: Icon }) {
  return <article className="rounded-xl border border-slate-200/70 bg-white p-4 shadow-sm">
    <div className="flex items-start justify-between gap-3">
      <div>
        <h2 className="text-sm font-medium text-slate-600">{label}</h2>
        <p className="mt-2 text-2xl font-semibold tabular-nums text-charcoal">{value}</p>
        {detail && <p className="mt-1 text-xs text-slate-500">{detail}</p>}
      </div>
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-alice text-dark-cyan">
        {Icon ? <Icon aria-hidden="true" className="h-5 w-5" /> : <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8"><path strokeLinecap="round" strokeLinejoin="round" d="M4 19V9m5 10V5m5 14v-7m5 7V8" /></svg>}
      </span>
    </div>
  </article>;
}
