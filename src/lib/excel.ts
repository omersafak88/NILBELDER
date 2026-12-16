import * as XLSX from 'xlsx';

export type ExcelRow = Record<string, string | number>;

export function downloadExcel(fileBase: string, sheets: { name: string; rows: ExcelRow[] }[]) {
  const wb = XLSX.utils.book_new();
  sheets.forEach(({ name, rows }) => {
    const ws = XLSX.utils.json_to_sheet(rows);
    const headers = rows.length > 0 ? Object.keys(rows[0]) : [];
    ws['!cols'] = headers.map(h => ({
      wch: Math.min(50, Math.max(h.length, ...rows.map(r => String(r[h] ?? '').length)) + 2),
    }));
    XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 31));
  });
  const today = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `${fileBase}_${today}.xlsx`);
}

export const round2 = (n: number) => Math.round(n * 100) / 100;

export const fmtExcelDate = (d: string) => (d ? new Date(d).toLocaleDateString('tr-TR') : '');
