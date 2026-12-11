import { useEffect } from 'react';

export default function Modal({ title, onClose, children, className = '' }) {
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return <div className="fixed inset-0 z-40 flex items-center justify-center bg-charcoal/40 p-4" onMouseDown={(event) => {
    if (event.target === event.currentTarget) onClose();
  }}>
    <section role="dialog" aria-modal="true" aria-labelledby="modal-title" className={`max-h-[92vh] w-full overflow-auto rounded-xl border border-slate-200/70 bg-white p-6 shadow-xl ${className}`}>
      <div className="mb-5 flex items-center justify-between gap-4">
        <h2 id="modal-title" className="text-xl font-semibold text-charcoal">{title}</h2>
        <button type="button" aria-label="Close dialog" onClick={onClose} className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-50">Close</button>
      </div>
      {children}
    </section>
  </div>;
}
