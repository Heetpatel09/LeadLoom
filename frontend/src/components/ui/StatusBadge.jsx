const statusStyles = {
  emerald: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  amber: 'border-amber-200 bg-amber-50 text-amber-700',
  rose: 'border-rose-200 bg-rose-50 text-rose-700',
  neutral: 'border-slate-200 bg-slate-50 text-slate-600'
};

function getTone(value) {
  const normalized = String(value || '').trim().toLowerCase();
  if (['high intent', 'approved', 'completed', 'active', 'converted', 'customer'].includes(normalized)) return 'emerald';
  if (['medium intent', 'pending', 'in progress', 'prospect', 'draft', 'qualified', 'contacted', 'proposal', 'negotiation'].includes(normalized)) return 'amber';
  if (['low intent', 'rejected', 'overdue', 'lost', 'inactive'].includes(normalized)) return 'rose';
  return 'neutral';
}

export default function StatusBadge({ children, value, className = '' }) {
  const label = value ?? children ?? 'Unknown';
  const tier = typeof label === 'number'
    ? label >= 70 ? 'emerald' : label >= 40 ? 'amber' : 'rose'
    : getTone(label);
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium ${statusStyles[tier]} ${className}`}>
    {label}
  </span>;
}
