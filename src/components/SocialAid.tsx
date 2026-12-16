import { useState, useEffect, useMemo, useCallback } from 'react';
import { HeartHandshake, GraduationCap, Search, X, Users, CalendarDays, Wallet, AlertCircle, RotateCcw } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { HeaderCell, FilterPopover, OptionList, RangeInputs, ExportButton, anchorFrom, type SortDir, type PopoverAnchor } from './TableColumnHeader';
import { downloadExcel, round2, fmtExcelDate } from '../lib/excel';

type AidKind = 'social' | 'education';
type ColumnKey = 'name' | 'kind' | 'social' | 'education' | 'lastDate';
type KindFilter = 'all' | AidKind | 'both';
type MemberFilter = 'all' | 'member' | 'nonmember';

const COLUMN_TITLE: Record<ColumnKey, string> = {
  name: 'Ad Soyad',
  kind: 'Tür',
  social: 'Sosyal Yardım',
  education: 'Eğitim Yardımı',
  lastDate: 'Son Yardım',
};

const KIND_OPTIONS = [['all', 'Tümü'], ['social', 'Sosyal yardım alanlar'], ['education', 'Eğitim yardımı alanlar'], ['both', 'Her ikisini alanlar']] as const;
const MEMBER_OPTIONS = [['all', 'Tümü'], ['member', 'Dernek üyeleri'], ['nonmember', 'Üye dışı']] as const;

const inRange = (v: number, min: string, max: string) =>
  (min === '' || v >= Number(min)) && (max === '' || v <= Number(max));

const kindRank = (r: Recipient) => (r.socialTotal > 0 && r.educationTotal > 0 ? 1 : r.socialTotal > 0 ? 0 : 2);

interface AidEntry {
  id: string;
  date: string;
  amount: number;
  kind: AidKind;
  description: string;
}

interface Recipient {
  key: string;
  name: string;
  isMember: boolean;
  entries: AidEntry[];
  socialTotal: number;
  educationTotal: number;
  lastDate: string;
}

const KIND_LABEL: Record<AidKind, string> = { social: 'Sosyal Yardım', education: 'Eğitim Yardımı' };

const fmtMoney = (n: number) =>
  n.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' TL';

const fmtMonth = (ym: string) => {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' });
};

const classifyCategory = (name: string): AidKind | null => {
  const n = name.toLocaleLowerCase('tr-TR');
  if (n.includes('sosyal yardım')) return 'social';
  if (n.includes('eğitim')) return 'education';
  return null;
};

function KindBadge({ kind }: { kind: AidKind }) {
  return kind === 'social' ? (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-orange-100 text-orange-700">
      <HeartHandshake className="w-3 h-3" /> Sosyal
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-sky-100 text-sky-700">
      <GraduationCap className="w-3 h-3" /> Eğitim
    </span>
  );
}

export default function SocialAid({ isAdmin }: { isAdmin: boolean }) {
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  const [memberFilter, setMemberFilter] = useState<MemberFilter>('all');
  const [socialRange, setSocialRange] = useState({ min: '', max: '' });
  const [eduRange, setEduRange] = useState({ min: '', max: '' });
  const [dateRange, setDateRange] = useState({ min: '', max: '' });
  const [sort, setSort] = useState<{ key: ColumnKey; dir: SortDir }>({ key: 'name', dir: 'asc' });
  const [popover, setPopover] = useState<PopoverAnchor<ColumnKey> | null>(null);
  const [selected, setSelected] = useState<Recipient | null>(null);
  const closePopover = useCallback(() => setPopover(null), []);

  useEffect(() => {
    if (isAdmin) loadData();
  }, [isAdmin]);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const { data: cats, error: catErr } = await supabase
        .from('transaction_categories')
        .select('id, name')
        .eq('type', 'expense');
      if (catErr) throw catErr;

      const kindByCat = new Map<string, AidKind>();
      (cats || []).forEach(c => {
        const k = classifyCategory(c.name);
        if (k) kindByCat.set(c.id, k);
      });

      if (kindByCat.size === 0) {
        setRecipients([]);
        return;
      }

      const { data: members, error: memErr } = await supabase.from('members').select('id, full_name');
      if (memErr) throw memErr;
      const memberName = new Map<string, string>((members || []).map(m => [m.id, m.full_name]));

      const txs: any[] = [];
      const step = 1000;
      for (let from = 0; ; from += step) {
        const { data, error: txErr } = await supabase
          .from('transactions')
          .select('id, amount, description, transaction_date, member_id, category_id')
          .in('category_id', Array.from(kindByCat.keys()))
          .order('transaction_date', { ascending: false })
          .range(from, from + step - 1);
        if (txErr) throw txErr;
        txs.push(...(data || []));
        if (!data || data.length < step) break;
      }

      const map = new Map<string, Recipient>();
      txs.forEach(t => {
        const linkedName = t.member_id ? memberName.get(t.member_id) : undefined;
        const rawName = (linkedName || t.description || '').trim();
        const name = rawName || 'İsim belirtilmemiş';
        const key = name.toLocaleUpperCase('tr-TR').replace(/\s+/g, ' ');
        const kind = kindByCat.get(t.category_id)!;
        const amount = Number(t.amount || 0);

        let r = map.get(key);
        if (!r) {
          r = { key, name, isMember: !!linkedName, entries: [], socialTotal: 0, educationTotal: 0, lastDate: t.transaction_date };
          map.set(key, r);
        }
        if (linkedName) r.isMember = true;
        r.entries.push({ id: t.id, date: t.transaction_date, amount, kind, description: t.description || '' });
        if (kind === 'social') r.socialTotal += amount;
        else r.educationTotal += amount;
        if (t.transaction_date > r.lastDate) r.lastDate = t.transaction_date;
      });

      setRecipients(Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'tr-TR')));
    } catch (err) {
      console.error('Sosyal yardım verileri yüklenemedi:', err);
      setError('Yardım kayıtları yüklenirken bir sorun oluştu. Lütfen sayfayı yenileyin.');
    } finally {
      setLoading(false);
    }
  };

  const activeFilters: Record<ColumnKey, boolean> = {
    name: searchTerm.trim() !== '' || memberFilter !== 'all',
    kind: kindFilter !== 'all',
    social: socialRange.min !== '' || socialRange.max !== '',
    education: eduRange.min !== '' || eduRange.max !== '',
    lastDate: dateRange.min !== '' || dateRange.max !== '',
  };
  const anyFilterActive = Object.values(activeFilters).some(Boolean);

  const clearFilter = (key: ColumnKey) => {
    if (key === 'name') { setSearchTerm(''); setMemberFilter('all'); }
    if (key === 'kind') setKindFilter('all');
    if (key === 'social') setSocialRange({ min: '', max: '' });
    if (key === 'education') setEduRange({ min: '', max: '' });
    if (key === 'lastDate') setDateRange({ min: '', max: '' });
  };

  const clearAllFilters = () => (Object.keys(COLUMN_TITLE) as ColumnKey[]).forEach(clearFilter);

  const toggleSort = (key: ColumnKey) =>
    setSort(s => s.key === key
      ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' }
      : { key, dir: key === 'name' || key === 'kind' ? 'asc' : 'desc' });

  const openFilter = (key: ColumnKey, el: HTMLElement) =>
    setPopover(p => (p?.key === key ? null : anchorFrom(key, el)));

  const filtered = useMemo(() => {
    const term = searchTerm.trim().toLocaleLowerCase('tr-TR');
    const list = recipients.filter(r => {
      if (kindFilter === 'social' && r.socialTotal === 0) return false;
      if (kindFilter === 'education' && r.educationTotal === 0) return false;
      if (kindFilter === 'both' && (r.socialTotal === 0 || r.educationTotal === 0)) return false;
      if (memberFilter === 'member' && !r.isMember) return false;
      if (memberFilter === 'nonmember' && r.isMember) return false;
      if (!inRange(r.socialTotal, socialRange.min, socialRange.max)) return false;
      if (!inRange(r.educationTotal, eduRange.min, eduRange.max)) return false;
      const d = r.lastDate.slice(0, 10);
      if (dateRange.min && d < dateRange.min) return false;
      if (dateRange.max && d > dateRange.max) return false;
      return !term || r.name.toLocaleLowerCase('tr-TR').includes(term);
    });

    const byName = (a: Recipient, b: Recipient) => a.name.localeCompare(b.name, 'tr-TR');
    const compare: Record<ColumnKey, (a: Recipient, b: Recipient) => number> = {
      name: byName,
      kind: (a, b) => kindRank(a) - kindRank(b),
      social: (a, b) => a.socialTotal - b.socialTotal,
      education: (a, b) => a.educationTotal - b.educationTotal,
      lastDate: (a, b) => a.lastDate.localeCompare(b.lastDate),
    };
    const dir = sort.dir === 'asc' ? 1 : -1;
    return list.sort((a, b) => compare[sort.key](a, b) * dir || byName(a, b));
  }, [recipients, searchTerm, kindFilter, memberFilter, socialRange, eduRange, dateRange, sort]);

  const handleExport = () => {
    const summary = filtered.map(r => ({
      'Ad Soyad': r.name,
      'Üyelik': r.isMember ? 'Dernek üyesi' : 'Üye dışı',
      'Tür': [r.socialTotal > 0 && 'Sosyal', r.educationTotal > 0 && 'Eğitim'].filter(Boolean).join(', '),
      'Ödeme Sayısı': r.entries.length,
      'Sosyal Yardım (TL)': round2(r.socialTotal),
      'Eğitim Yardımı (TL)': round2(r.educationTotal),
      'Toplam (TL)': round2(r.socialTotal + r.educationTotal),
      'Son Yardım': fmtExcelDate(r.lastDate),
    }));
    const details = filtered.flatMap(r =>
      [...r.entries].sort((a, b) => b.date.localeCompare(a.date)).map(e => ({
        'Ad Soyad': r.name,
        'Tarih': fmtExcelDate(e.date),
        'Ay': fmtMonth(e.date.slice(0, 7)),
        'Tür': KIND_LABEL[e.kind],
        'Tutar (TL)': round2(e.amount),
        'Açıklama': e.description,
      }))
    );
    downloadExcel('Sosyal_Yardim', [
      { name: 'Yardım Alanlar', rows: summary },
      { name: 'Ödeme Detayı', rows: details },
    ]);
  };

  const renderFilterBody = (key: ColumnKey) => {
    switch (key) {
      case 'name':
        return (
          <>
            <div className="relative">
              <Search className="absolute left-3 top-2.5 text-slate-400 w-4 h-4" />
              <input
                type="text"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder="İsim içerir..."
                autoFocus
                className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 transition-all"
              />
            </div>
            <p className="text-[11px] font-semibold text-slate-500 pt-1">Üyelik durumu</p>
            <OptionList value={memberFilter} options={MEMBER_OPTIONS} onChange={setMemberFilter} />
          </>
        );
      case 'kind':
        return <OptionList value={kindFilter} options={KIND_OPTIONS} onChange={setKindFilter} />;
      case 'social':
        return <RangeInputs type="number" minLabel="En az (TL)" maxLabel="En çok (TL)" min={socialRange.min} max={socialRange.max}
          onMin={v => setSocialRange(r => ({ ...r, min: v }))} onMax={v => setSocialRange(r => ({ ...r, max: v }))} />;
      case 'education':
        return <RangeInputs type="number" minLabel="En az (TL)" maxLabel="En çok (TL)" min={eduRange.min} max={eduRange.max}
          onMin={v => setEduRange(r => ({ ...r, min: v }))} onMax={v => setEduRange(r => ({ ...r, max: v }))} />;
      case 'lastDate':
        return <RangeInputs type="date" minLabel="Başlangıç" maxLabel="Bitiş" min={dateRange.min} max={dateRange.max}
          onMin={v => setDateRange(r => ({ ...r, min: v }))} onMax={v => setDateRange(r => ({ ...r, max: v }))} />;
    }
  };

  const header = (key: ColumnKey, align: 'left' | 'right' = 'left') => (
    <HeaderCell
      key={key}
      label={COLUMN_TITLE[key]}
      align={align}
      sorted={sort.key === key ? sort.dir : null}
      filterActive={activeFilters[key]}
      filterOpen={popover?.key === key}
      onSort={() => toggleSort(key)}
      onFilter={el => openFilter(key, el)}
    />
  );

  const totals = useMemo(() => ({
    social: recipients.reduce((s, r) => s + r.socialTotal, 0),
    education: recipients.reduce((s, r) => s + r.educationTotal, 0),
  }), [recipients]);

  const months = useMemo(() => {
    if (!selected) return [];
    const byMonth = new Map<string, AidEntry[]>();
    selected.entries.forEach(e => {
      const ym = e.date.slice(0, 7);
      byMonth.set(ym, [...(byMonth.get(ym) || []), e]);
    });
    return Array.from(byMonth.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([ym, entries]) => ({
        ym,
        entries: entries.sort((a, b) => b.date.localeCompare(a.date)),
        total: entries.reduce((s, e) => s + e.amount, 0),
      }));
  }, [selected]);

  if (!isAdmin) return <div className="p-8 text-center text-slate-500 font-medium">Yetkiniz yok.</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div className="p-3 bg-orange-600 text-white rounded-2xl shadow-lg"><HeartHandshake className="w-6 h-6" /></div>
        <div>
          <h2 className="text-2xl font-bold text-slate-800">Sosyal Yardım</h2>
          <p className="text-sm text-slate-500">Sosyal yardım ve eğitim yardımı alan kişiler</p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center gap-2 text-slate-400 text-[11px] font-bold uppercase"><Users className="w-4 h-4" /> Yardım Alan Kişi</div>
          <p className="text-2xl font-black text-slate-800 mt-2">{recipients.length}</p>
        </div>
        <div className="bg-orange-50 rounded-2xl border border-orange-100 p-5 shadow-sm">
          <div className="flex items-center gap-2 text-orange-600 text-[11px] font-bold uppercase"><HeartHandshake className="w-4 h-4" /> Toplam Sosyal Yardım</div>
          <p className="text-2xl font-black text-orange-700 mt-2">{fmtMoney(totals.social)}</p>
        </div>
        <div className="bg-sky-50 rounded-2xl border border-sky-100 p-5 shadow-sm">
          <div className="flex items-center gap-2 text-sky-600 text-[11px] font-bold uppercase"><GraduationCap className="w-4 h-4" /> Toplam Eğitim Yardımı</div>
          <p className="text-2xl font-black text-sky-700 mt-2">{fmtMoney(totals.education)}</p>
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-4 bg-slate-50 border-b flex flex-col sm:flex-row gap-3 sm:items-center">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-2.5 text-slate-400 w-5 h-5" />
            <input
              type="text"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="İsim ara..."
              className="w-full pl-10 pr-4 py-2 border rounded-xl outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 transition-all"
            />
          </div>
          <div className="flex bg-white border border-slate-200 rounded-xl overflow-hidden self-start">
            {([['all', 'Tümü'], ['social', 'Sosyal'], ['education', 'Eğitim'], ['both', 'Her İkisi']] as const).map(([k, label]) => (
              <button
                key={k}
                onClick={() => setKindFilter(k)}
                className={`px-4 py-2 text-sm font-semibold transition-colors ${kindFilter === k ? 'bg-slate-800 text-white' : 'text-slate-500 hover:bg-slate-50'}`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="sm:ml-auto flex items-center gap-3 text-xs text-slate-500">
            <span><span className="font-bold text-slate-700">{filtered.length}</span> / {recipients.length} kişi</span>
            {anyFilterActive && (
              <button onClick={clearAllFilters} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-orange-50 text-orange-700 font-semibold hover:bg-orange-100 transition-colors">
                <RotateCcw className="w-3 h-3" /> Filtreleri temizle
              </button>
            )}
            <ExportButton onClick={handleExport} disabled={loading || filtered.length === 0} />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-slate-50/50 text-slate-400 uppercase text-[10px] font-bold">
              <tr>
                {header('name')}
                {header('kind')}
                {header('social', 'right')}
                {header('education', 'right')}
                {header('lastDate', 'right')}
                <th className="px-6 py-3 text-center">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={6} className="py-12 text-center text-slate-400 animate-pulse">Yükleniyor...</td></tr>
              ) : error ? (
                <tr><td colSpan={6} className="py-12 text-center text-rose-600"><span className="inline-flex items-center gap-2"><AlertCircle className="w-4 h-4" />{error}</span></td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={6} className="py-12 text-center text-slate-400">Kayıt bulunamadı.</td></tr>
              ) : filtered.map(r => (
                <tr key={r.key} onClick={() => setSelected(r)} className="hover:bg-slate-50 transition-colors cursor-pointer">
                  <td className="px-6 py-4">
                    <p className="font-bold text-slate-800">{r.name}</p>
                    <p className="text-[11px] text-slate-400">{r.isMember ? 'Dernek üyesi' : 'Üye dışı'} · {r.entries.length} ödeme</p>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex flex-wrap gap-1">
                      {r.socialTotal > 0 && <KindBadge kind="social" />}
                      {r.educationTotal > 0 && <KindBadge kind="education" />}
                    </div>
                  </td>
                  <td className="px-6 py-4 text-right font-bold text-orange-600">{r.socialTotal > 0 ? fmtMoney(r.socialTotal) : '-'}</td>
                  <td className="px-6 py-4 text-right font-bold text-sky-600">{r.educationTotal > 0 ? fmtMoney(r.educationTotal) : '-'}</td>
                  <td className="px-6 py-4 text-right text-sm text-slate-500">{new Date(r.lastDate).toLocaleDateString('tr-TR')}</td>
                  <td className="px-6 py-4 text-center">
                    <button className="px-3 py-1 bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-800 hover:text-white text-xs font-bold transition-colors">DETAY</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {popover && (
        <FilterPopover
          title={`${COLUMN_TITLE[popover.key]} filtresi`}
          top={popover.top}
          left={popover.left}
          onClose={closePopover}
          onClear={() => clearFilter(popover.key)}
        >
          {renderFilterBody(popover.key)}
        </FilterPopover>
      )}

      {selected && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4" onClick={() => setSelected(null)}>
          <div className="bg-white rounded-3xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-hidden flex flex-col" onClick={e => e.stopPropagation()}>
            <div className="p-6 border-b flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-orange-600 text-white rounded-lg"><HeartHandshake className="w-5 h-5" /></div>
                <div>
                  <h3 className="text-xl font-bold text-slate-800">{selected.name}</h3>
                  <p className="text-xs text-slate-500 font-medium">Aylık Yardım Dökümü</p>
                </div>
              </div>
              <button onClick={() => setSelected(null)} className="p-2 hover:bg-slate-200 rounded-full transition-colors"><X className="text-slate-500 w-5 h-5" /></button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3 rounded-xl bg-orange-50 border border-orange-100">
                  <p className="text-[10px] font-bold uppercase text-orange-600">Sosyal Yardım</p>
                  <p className="text-sm font-black text-orange-800">{fmtMoney(selected.socialTotal)}</p>
                </div>
                <div className="p-3 rounded-xl bg-sky-50 border border-sky-100">
                  <p className="text-[10px] font-bold uppercase text-sky-600">Eğitim Yardımı</p>
                  <p className="text-sm font-black text-sky-800">{fmtMoney(selected.educationTotal)}</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-800 text-white">
                  <p className="text-[10px] font-bold uppercase text-slate-300">Genel Toplam</p>
                  <p className="text-sm font-black">{fmtMoney(selected.socialTotal + selected.educationTotal)}</p>
                </div>
              </div>

              <div className="space-y-4">
                {months.map(m => (
                  <div key={m.ym} className="border border-slate-200 rounded-2xl overflow-hidden">
                    <div className="px-4 py-3 bg-slate-50 border-b flex items-center justify-between">
                      <h4 className="font-bold text-slate-700 text-sm flex items-center gap-2 capitalize">
                        <CalendarDays className="w-4 h-4 text-slate-400" /> {fmtMonth(m.ym)}
                      </h4>
                      <span className="text-xs font-black text-slate-700 flex items-center gap-1"><Wallet className="w-3.5 h-3.5 text-slate-400" />{fmtMoney(m.total)}</span>
                    </div>
                    <table className="w-full text-xs text-left">
                      <tbody className="divide-y divide-slate-100">
                        {m.entries.map(e => (
                          <tr key={e.id}>
                            <td className="px-4 py-3 text-slate-600 font-medium w-24">{new Date(e.date).toLocaleDateString('tr-TR')}</td>
                            <td className="px-4 py-3"><KindBadge kind={e.kind} /></td>
                            <td className="px-4 py-3 text-slate-500 hidden sm:table-cell">{KIND_LABEL[e.kind]}</td>
                            <td className={`px-4 py-3 text-right font-black ${e.kind === 'social' ? 'text-orange-600' : 'text-sky-600'}`}>{fmtMoney(e.amount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-4 bg-slate-50 border-t flex justify-end">
              <button onClick={() => setSelected(null)} className="px-8 py-2.5 bg-slate-800 text-white rounded-xl font-bold hover:bg-slate-900 transition-colors">Kapat</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
