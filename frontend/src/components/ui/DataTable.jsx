export default function DataTable({ columns, rows, rowKey, emptyText = 'No records found.', getRowClassName }) {
  return <div className="max-h-[calc(100vh-250px)] overflow-auto rounded-xl border border-slate-200/70 bg-white shadow-sm">
    <table className="w-full text-left text-sm">
      <thead className="sticky top-0 z-[1] bg-alice text-charcoal">
        <tr>{columns.map((column) => <th key={column.key} className={`px-3 py-3 font-semibold ${column.className || ''}`}>{column.label}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map((row) => <tr key={rowKey(row)} className={`border-t border-slate-100 hover:bg-[#DBEEFA]/25 ${getRowClassName?.(row) || ''}`}>
          {columns.map((column) => <td key={column.key} className={`px-3 py-3 ${column.cellClassName || ''}`}>{column.render ? column.render(row) : row[column.key]}</td>)}
        </tr>)}
        {!rows.length && <tr><td className="px-4 py-10 text-center text-slate-500" colSpan={columns.length}>{emptyText}</td></tr>}
      </tbody>
    </table>
  </div>;
}
