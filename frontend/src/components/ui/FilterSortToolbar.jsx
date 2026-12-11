export default function FilterSortToolbar({ children, className = '' }) {
  return <div className={`sticky top-16 z-10 rounded-xl border border-slate-200/70 bg-white p-3 shadow-sm ${className}`}>
    {children}
  </div>;
}
