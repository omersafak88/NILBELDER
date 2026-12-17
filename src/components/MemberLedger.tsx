// project/src/components/MemberLedger.tsx
import { useState, useEffect, useMemo, useCallback, Fragment } from 'react';
import { BookOpen, Search, X, User, TrendingUp, TrendingDown, DollarSign, Receipt, MousePointerClick, HandHeart, HeartHandshake, ChevronDown, RotateCcw, Eye } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { HeaderCell, FilterPopover, RangeInputs, OptionList, ExportButton, anchorFrom, type SortDir, type PopoverAnchor } from './TableColumnHeader';
import { downloadExcel, round2 } from '../lib/excel';

interface MemberSummary {
  id: string;
  full_name: string;
  is_active: boolean;
  totalDuesAccrued: number;
  totalDuesPaid: number;
  totalDuesOwed: number;
  totalDonationsMade: number;
  totalSocialAidReceived: number;
  contributionsProvided: number;
  contributionsReceived: number;
}

type StatusFilter = 'all' | 'active' | 'passive';
const STATUS_OPTIONS = [['all', 'Tümü'], ['active', 'Aktif üyeler'], ['passive', 'Pasif üyeler']] as const;

function StatusBadge({ active }: { active: boolean }) {
  return active ? (
    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-emerald-50 text-emerald-700 border border-emerald-100">
      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Aktif
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-slate-100 text-slate-600 border border-slate-200">
      <span className="w-1.5 h-1.5 rounded-full bg-slate-400" /> Pasif
    </span>
  );
}

type TabType = 'accrual' | 'payment' | 'donation' | 'expense' | 'provided' | 'received';

type NumericKey = 'totalDuesAccrued' | 'totalDuesPaid' | 'totalDuesOwed' | 'totalDonationsMade' | 'totalSocialAidReceived' | 'contributionsProvided' | 'contributionsReceived';
type ColumnKey = 'full_name' | 'status' | NumericKey;
type Range = { min: string; max: string };

const NUMERIC_COLUMNS: { key: NumericKey; label: string; unit: 'TL' | 'adet' }[] = [
  { key: 'totalDuesAccrued', label: 'Tahakkuk', unit: 'TL' },
  { key: 'totalDuesPaid', label: 'Ödenen', unit: 'TL' },
  { key: 'totalDuesOwed', label: 'Borç', unit: 'TL' },
  { key: 'totalDonationsMade', label: 'Bağış', unit: 'TL' },
  { key: 'totalSocialAidReceived', label: 'Yardım', unit: 'TL' },
  { key: 'contributionsProvided', label: 'Sağladığı Katkı', unit: 'adet' },
  { key: 'contributionsReceived', label: 'Sağlanan Katkı', unit: 'adet' },
];

const COLUMN_TITLE: Record<ColumnKey, string> = {
  full_name: 'Üye',
  status: 'Üye Durumu',
  ...Object.fromEntries(NUMERIC_COLUMNS.map(c => [c.key, c.label])) as Record<NumericKey, string>,
};

const EMPTY_RANGES = Object.fromEntries(NUMERIC_COLUMNS.map(c => [c.key, { min: '', max: '' }])) as Record<NumericKey, Range>;

const inRange = (v: number, r: Range) => (r.min === '' || v >= Number(r.min)) && (r.max === '' || v <= Number(r.max));

const fmtTL = (n: number) => n.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const CELL = 'px-3 py-3';
const STICKY_LEFT = 'sticky left-0 z-10 shadow-[1px_0_0_0_#e2e8f0]';
const STICKY_RIGHT = 'sticky right-0 z-10 shadow-[-1px_0_0_0_#e2e8f0]';

function ContribDetail({ c, colSpan }: { c: any; colSpan: number }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-4 pb-4 pt-0 bg-slate-50/60">
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
          <div>
            <p className="text-[10px] font-bold uppercase text-slate-400 mb-1">Açıklama</p>
            <p className="text-slate-600 whitespace-pre-wrap leading-relaxed">{c.description || '-'}</p>
          </div>
          {c.type === 'request' && (
            <div className="pt-3 border-t border-slate-100">
              <p className="text-[10px] font-bold uppercase text-slate-400 mb-1.5">Sonuç</p>
              {c.result_status ? (
                <span className={`inline-flex items-center px-2 py-1 rounded-md text-[10px] font-bold ${c.result_status === 'positive' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                  {c.result_status === 'positive' ? 'OLUMLU' : 'OLUMSUZ'}
                </span>
              ) : (
                <span className="inline-flex items-center px-2 py-1 rounded-md text-[10px] font-bold bg-amber-100 text-amber-700">BEKLEMEDE</span>
              )}
              {c.result_description && (
                <p className="text-slate-600 mt-2 whitespace-pre-wrap leading-relaxed">{c.result_description}</p>
              )}
            </div>
          )}
        </div>
      </td>
    </tr>
  );
}

export default function MemberLedger({ isAdmin }: { isAdmin: boolean }) {
  const [members, setMembers] = useState<MemberSummary[]>([]);
  const [allDues, setAllDues] = useState<any[]>([]); 
  const [allTransactions, setAllTransactions] = useState<any[]>([]); 
  const [allContributions, setAllContributions] = useState<any[]>([]); 
  const [categories, setCategories] = useState<any[]>([]); 
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [ranges, setRanges] = useState<Record<NumericKey, Range>>(EMPTY_RANGES);
  const [sort, setSort] = useState<{ key: ColumnKey; dir: SortDir }>({ key: 'full_name', dir: 'asc' });
  const [popover, setPopover] = useState<PopoverAnchor<ColumnKey> | null>(null);
  const closePopover = useCallback(() => setPopover(null), []);
  
  // Seçili üye ve aktif sekme durumu
  const [selectedMember, setSelectedMember] = useState<MemberSummary | null>(null);
  const [activeTab, setActiveTab] = useState<TabType>('accrual');
  const [expandedContribId, setExpandedContribId] = useState<string | null>(null);

  useEffect(() => {
    if (isAdmin) loadMemberLedger();
  }, [isAdmin]);

  // Yardımcı Fonksiyon: Limitsiz veri çekme
  const fetchAllFromTable = async (tableName: string, query: string = '*') => {
    let allData: any[] = [];
    let from = 0;
    const step = 1000;
    let hasMore = true;

    while (hasMore) {
      const { data, error } = await supabase
        .from(tableName)
        .select(query)
        .range(from, from + step - 1);

      if (error || !data || data.length === 0) {
        hasMore = false;
      } else {
        allData = [...allData, ...data];
        from += step;
        if (data.length < step) hasMore = false;
      }
    }
    return allData;
  };

  const loadMemberLedger = async () => {
    setLoading(true);

    const [membersRes, categoriesRes] = await Promise.all([
      supabase.from('members').select('id, full_name, is_active').order('full_name'),
      supabase.from('transaction_categories').select('id, name').in('name', ['Aidat', 'Bağış'])
    ]);

    const duesData = await fetchAllFromTable('dues', '*');
    const transData = await fetchAllFromTable('transactions', '*');
    const contribData = await fetchAllFromTable('requests_activities', '*');

    if (!membersRes.data) return setLoading(false);
    
    setAllDues(duesData);
    setAllTransactions(transData);
    setAllContributions(contribData);
    if (categoriesRes.data) setCategories(categoriesRes.data);

    const aidatCatId = categoriesRes.data?.find(c => c.name === 'Aidat')?.id;
    const bagisCatId = categoriesRes.data?.find(c => c.name === 'Bağış')?.id;

    const duesTotalMap = new Map<string, number>();
    const paidTotalMap = new Map<string, number>();
    const donationTotalMap = new Map<string, number>();
    const expenseTotalMap = new Map<string, number>();
    const providedCountMap = new Map<string, number>();
    const receivedCountMap = new Map<string, number>();

    contribData.forEach(c => {
      const contributorIds = new Set<string>((c.contributors || []).map((p: any) => p.member_id).filter(Boolean));
      const beneficiaryIds = new Set<string>((c.beneficiaries || []).map((p: any) => p.member_id).filter(Boolean));
      contributorIds.forEach(id => providedCountMap.set(id, (providedCountMap.get(id) || 0) + 1));
      beneficiaryIds.forEach(id => receivedCountMap.set(id, (receivedCountMap.get(id) || 0) + 1));
    });

    duesData.forEach(d => {
      duesTotalMap.set(d.member_id, (duesTotalMap.get(d.member_id) || 0) + Number(d.amount || 0));
    });

    transData.forEach(t => {
      const amount = Number(t.amount || 0);
      if (t.type === 'income') {
        if (t.category_id === aidatCatId) {
          paidTotalMap.set(t.member_id, (paidTotalMap.get(t.member_id) || 0) + amount);
        } else if (t.category_id === bagisCatId) {
          donationTotalMap.set(t.member_id, (donationTotalMap.get(t.member_id) || 0) + amount);
        }
      } else if (t.type === 'expense') {
        expenseTotalMap.set(t.member_id, (expenseTotalMap.get(t.member_id) || 0) + amount);
      }
    });

    const summaries: MemberSummary[] = membersRes.data.map(m => {
      const accrued = duesTotalMap.get(m.id) || 0;
      const paid = paidTotalMap.get(m.id) || 0;
      return {
        id: m.id,
        full_name: m.full_name,
        is_active: m.is_active !== false,
        totalDuesAccrued: accrued,
        totalDuesPaid: paid,
        totalDuesOwed: accrued - paid,
        totalDonationsMade: donationTotalMap.get(m.id) || 0,
        totalSocialAidReceived: expenseTotalMap.get(m.id) || 0,
        contributionsProvided: providedCountMap.get(m.id) || 0,
        contributionsReceived: receivedCountMap.get(m.id) || 0
      };
    });

    setMembers(summaries);
    setLoading(false);
  };

  const handleOpenDetail = (member: MemberSummary) => {
    setSelectedMember(member);
    setActiveTab('accrual'); // Her açılışta varsayılan olarak tahakkuku göster
    setExpandedContribId(null);
  };

  const isFilterActive = (key: ColumnKey) =>
    key === 'full_name' ? searchTerm.trim() !== ''
      : key === 'status' ? statusFilter !== 'all'
      : ranges[key].min !== '' || ranges[key].max !== '';
  const anyFilterActive = (Object.keys(COLUMN_TITLE) as ColumnKey[]).some(isFilterActive);

  const clearFilter = (key: ColumnKey) => {
    if (key === 'full_name') setSearchTerm('');
    else if (key === 'status') setStatusFilter('all');
    else setRanges(r => ({ ...r, [key]: { min: '', max: '' } }));
  };

  const clearAllFilters = () => {
    setSearchTerm('');
    setStatusFilter('all');
    setRanges(EMPTY_RANGES);
  };

  const toggleSort = (key: ColumnKey) =>
    setSort(s => s.key === key
      ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' }
      : { key, dir: key === 'full_name' || key === 'status' ? 'asc' : 'desc' });

  const setRange = (key: NumericKey, part: keyof Range, value: string) =>
    setRanges(r => ({ ...r, [key]: { ...r[key], [part]: value } }));

  const filtered = useMemo(() => {
    const term = searchTerm.trim().toLocaleLowerCase('tr-TR');
    const byName = (a: MemberSummary, b: MemberSummary) => a.full_name.localeCompare(b.full_name, 'tr-TR');
    const dir = sort.dir === 'asc' ? 1 : -1;
    return members
      .filter(m => (!term || m.full_name.toLocaleLowerCase('tr-TR').includes(term))
        && (statusFilter === 'all' || (statusFilter === 'active') === m.is_active)
        && NUMERIC_COLUMNS.every(c => inRange(m[c.key], ranges[c.key])))
      .sort((a, b) => {
        const diff = sort.key === 'full_name' ? byName(a, b)
          : sort.key === 'status' ? Number(b.is_active) - Number(a.is_active)
          : a[sort.key] - b[sort.key];
        return diff * dir || byName(a, b);
      });
  }, [members, searchTerm, statusFilter, ranges, sort]);

  const header = (key: ColumnKey, align: 'left' | 'right' = 'right') => (
    <HeaderCell
      key={key}
      label={NUMERIC_COLUMNS.find(c => c.key === key)?.unit === 'TL' ? `${COLUMN_TITLE[key]} ₺` : COLUMN_TITLE[key]}
      align={align}
      sorted={sort.key === key ? sort.dir : null}
      filterActive={isFilterActive(key)}
      filterOpen={popover?.key === key}
      onSort={() => toggleSort(key)}
      onFilter={el => setPopover(p => (p?.key === key ? null : anchorFrom(key, el)))}
      className={key === 'full_name'
        ? `${CELL} ${STICKY_LEFT} bg-slate-50 min-w-[170px]`
        : `${CELL} align-bottom`}
    />
  );

  const handleExport = () => {
    const rows = filtered.map(m => ({
      'Üye': m.full_name,
      'Üye Durumu': m.is_active ? 'Aktif' : 'Pasif',
      ...Object.fromEntries(NUMERIC_COLUMNS.map(c => [
        `${c.label} (${c.unit === 'TL' ? 'TL' : 'Adet'})`,
        c.unit === 'TL' ? round2(m[c.key]) : m[c.key],
      ])),
    }));
    downloadExcel('Uye_Kutugu', [{ name: 'Üye Kütüğü', rows }]);
  };

  const renderFilterBody = (key: ColumnKey) => {
    if (key === 'status') {
      return <OptionList value={statusFilter} options={STATUS_OPTIONS} onChange={setStatusFilter} />;
    }
    if (key === 'full_name') {
      return (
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
      );
    }
    const unit = NUMERIC_COLUMNS.find(c => c.key === key)!.unit;
    return (
      <RangeInputs
        type="number"
        minLabel={`En az (${unit})`}
        maxLabel={`En çok (${unit})`}
        min={ranges[key].min}
        max={ranges[key].max}
        onMin={v => setRange(key, 'min', v)}
        onMax={v => setRange(key, 'max', v)}
      />
    );
  };

  // --- DETAY VERİLERİ ---
  const selectedMemberDues = selectedMember 
    ? allDues.filter(d => d.member_id === selectedMember.id).sort((a, b) => b.period_year - a.period_year || b.period_month - a.period_month)
    : [];

  const aidatCatId = categories.find(c => c.name === 'Aidat')?.id;
  const bagisCatId = categories.find(c => c.name === 'Bağış')?.id;

  const memberTransactions = selectedMember && allTransactions.length > 0
    ? allTransactions
        .filter(t => t.member_id === selectedMember.id)
        .sort((a, b) => new Date(b.transaction_date).getTime() - new Date(a.transaction_date).getTime())
    : [];

  const paymentsList = memberTransactions.filter(t => t.type === 'income' && t.category_id === aidatCatId);
  const donationsList = memberTransactions.filter(t => t.type === 'income' && t.category_id === bagisCatId);
  const receivedAidList = memberTransactions.filter(t => t.type === 'expense');

  const providedList = selectedMember
    ? allContributions
        .filter(c => (c.contributors || []).some((p: any) => p.member_id === selectedMember.id))
        .sort((a, b) => new Date(b.event_date || b.created_at).getTime() - new Date(a.event_date || a.created_at).getTime())
    : [];
  const receivedContribList = selectedMember
    ? allContributions
        .filter(c => (c.beneficiaries || []).some((p: any) => p.member_id === selectedMember.id))
        .sort((a, b) => new Date(b.event_date || b.created_at).getTime() - new Date(a.event_date || a.created_at).getTime())
    : [];

  if (!isAdmin) return <div className="p-8 text-center text-slate-500 font-medium">Yetkiniz yok.</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div className="p-3 bg-slate-800 text-white rounded-2xl shadow-lg"><BookOpen className="w-6 h-6" /></div>
        <h2 className="text-2xl font-bold text-slate-800">Üye Kütüğü</h2>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-4 bg-slate-50 border-b flex flex-col sm:flex-row gap-3 sm:items-center">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-2.5 text-slate-400 w-5 h-5" />
            <input type="text" placeholder="Üye adı..." value={searchTerm} className="w-full pl-10 pr-4 py-2 border rounded-xl outline-none focus:ring-2 focus:ring-slate-400 transition-all" onChange={(e) => setSearchTerm(e.target.value)} />
          </div>
          <div className="sm:ml-auto flex items-center gap-3 text-xs text-slate-500">
            <span><span className="font-bold text-slate-700">{filtered.length}</span> / {members.length} üye</span>
            {anyFilterActive && (
              <button onClick={clearAllFilters} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-orange-50 text-orange-700 font-semibold hover:bg-orange-100 transition-colors">
                <RotateCcw className="w-3 h-3" /> Filtreleri temizle
              </button>
            )}
            <ExportButton onClick={handleExport} disabled={loading || filtered.length === 0} />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-400 uppercase text-[10px] font-bold">
              <tr>
                {header('full_name', 'left')}
                {header('status', 'left')}
                {NUMERIC_COLUMNS.map(c => header(c.key))}
                <th className={`${CELL} ${STICKY_RIGHT} bg-slate-50 text-center`}>Detay</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={10} className="py-12 text-center text-slate-400 animate-pulse">Veritabanı taranıyor...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={10} className="py-12 text-center text-slate-400">Filtrelere uyan üye bulunamadı.</td></tr>
              ) : filtered.map(m => (
                <tr key={m.id} onClick={() => handleOpenDetail(m)} className="group cursor-pointer tabular-nums whitespace-nowrap">
                  <td className={`${CELL} ${STICKY_LEFT} bg-white group-hover:bg-slate-50 transition-colors font-bold text-slate-800 whitespace-normal`}>{m.full_name}</td>
                  <td className={`${CELL} group-hover:bg-slate-50 transition-colors`}><StatusBadge active={m.is_active} /></td>
                  <td className={`${CELL} group-hover:bg-slate-50 transition-colors text-right font-medium text-slate-700`}>{fmtTL(m.totalDuesAccrued)}</td>
                  <td className={`${CELL} group-hover:bg-slate-50 transition-colors text-right text-emerald-600 font-bold`}>{fmtTL(m.totalDuesPaid)}</td>
                  <td className={`${CELL} group-hover:bg-slate-50 transition-colors text-right font-black ${m.totalDuesOwed > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>{fmtTL(m.totalDuesOwed)}</td>
                  <td className={`${CELL} group-hover:bg-slate-50 transition-colors text-right text-blue-600 font-bold`}>{fmtTL(m.totalDonationsMade)}</td>
                  <td className={`${CELL} group-hover:bg-slate-50 transition-colors text-right text-orange-600 font-bold`}>{fmtTL(m.totalSocialAidReceived)}</td>
                  <td className={`${CELL} group-hover:bg-slate-50 transition-colors text-right font-bold text-emerald-700`}>{m.contributionsProvided}</td>
                  <td className={`${CELL} group-hover:bg-slate-50 transition-colors text-right font-bold text-amber-700`}>{m.contributionsReceived}</td>
                  <td className={`${CELL} ${STICKY_RIGHT} bg-white group-hover:bg-slate-50 transition-colors text-center`}>
                    <button onClick={(e) => { e.stopPropagation(); handleOpenDetail(m); }} title="Detay" className="p-1.5 bg-slate-100 text-slate-600 rounded-lg hover:bg-slate-800 hover:text-white transition-colors">
                      <Eye className="w-4 h-4" />
                    </button>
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

      {selectedMember && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl shadow-2xl max-w-3xl w-full max-h-[90vh] overflow-hidden flex flex-col animate-in fade-in zoom-in duration-200">
            
            {/* Modal Header */}
            <div className="p-6 border-b flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-slate-800 text-white rounded-lg"><User className="w-5 h-5" /></div>
                <div>
                  <h3 className="text-xl font-bold text-slate-800 flex items-center gap-2">{selectedMember.full_name} <StatusBadge active={selectedMember.is_active} /></h3>
                  <p className="text-xs text-slate-500 font-medium">Finansal Hareket Dökümü</p>
                </div>
              </div>
              <button onClick={() => setSelectedMember(null)} className="p-2 hover:bg-slate-200 rounded-full transition-colors"><X className="text-slate-500 w-5 h-5" /></button>
            </div>
            
            <div className="p-6 overflow-y-auto space-y-6 flex-1">
              
              {/* Sekme Butonları (Kartlar) */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {/* 1. Tahakkuk Kartı */}
                <button 
                  onClick={() => setActiveTab('accrual')}
                  className={`p-3 rounded-xl border text-left transition-all ${activeTab === 'accrual' ? 'bg-slate-800 text-white ring-2 ring-slate-400 ring-offset-2 scale-105 shadow-lg' : 'bg-slate-50 hover:bg-slate-100 text-slate-800'}`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <p className={`text-[10px] font-bold uppercase ${activeTab === 'accrual' ? 'text-slate-300' : 'text-slate-400'}`}>Tahakkuk</p>
                    {activeTab === 'accrual' && <Receipt className="w-3 h-3 text-slate-300" />}
                  </div>
                  <p className="text-sm font-black">{selectedMember.totalDuesAccrued.toFixed(2)} TL</p>
                </button>

                {/* 2. Ödenen Kartı */}
                <button 
                  onClick={() => setActiveTab('payment')}
                  className={`p-3 rounded-xl border text-left transition-all ${activeTab === 'payment' ? 'bg-emerald-600 text-white ring-2 ring-emerald-400 ring-offset-2 scale-105 shadow-lg' : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-100'}`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <p className={`text-[10px] font-bold uppercase ${activeTab === 'payment' ? 'text-emerald-100' : 'text-emerald-600'}`}>Ödenen</p>
                    {activeTab === 'payment' && <TrendingUp className="w-3 h-3 text-emerald-100" />}
                  </div>
                  <p className="text-sm font-black">{selectedMember.totalDuesPaid.toFixed(2)} TL</p>
                </button>

                {/* 3. Bağış Kartı */}
                <button 
                  onClick={() => setActiveTab('donation')}
                  className={`p-3 rounded-xl border text-left transition-all ${activeTab === 'donation' ? 'bg-blue-600 text-white ring-2 ring-blue-400 ring-offset-2 scale-105 shadow-lg' : 'bg-blue-50 hover:bg-blue-100 text-blue-800 border-blue-100'}`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <p className={`text-[10px] font-bold uppercase ${activeTab === 'donation' ? 'text-blue-100' : 'text-blue-600'}`}>Bağış</p>
                    {activeTab === 'donation' && <DollarSign className="w-3 h-3 text-blue-100" />}
                  </div>
                  <p className="text-sm font-black">{selectedMember.totalDonationsMade.toFixed(2)} TL</p>
                </button>

                {/* 4. Yardım Kartı */}
                <button 
                  onClick={() => setActiveTab('expense')}
                  className={`p-3 rounded-xl border text-left transition-all ${activeTab === 'expense' ? 'bg-orange-600 text-white ring-2 ring-orange-400 ring-offset-2 scale-105 shadow-lg' : 'bg-orange-50 hover:bg-orange-100 text-orange-800 border-orange-100'}`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <p className={`text-[10px] font-bold uppercase ${activeTab === 'expense' ? 'text-orange-100' : 'text-orange-600'}`}>Yardım</p>
                    {activeTab === 'expense' && <TrendingDown className="w-3 h-3 text-orange-100" />}
                  </div>
                  <p className="text-sm font-black">{selectedMember.totalSocialAidReceived.toFixed(2)} TL</p>
                </button>

                {/* 5. Sağladığı Katkı Kartı */}
                <button
                  onClick={() => { setActiveTab('provided'); setExpandedContribId(null); }}
                  className={`p-3 rounded-xl border text-left transition-all ${activeTab === 'provided' ? 'bg-emerald-700 text-white ring-2 ring-emerald-400 ring-offset-2 scale-105 shadow-lg' : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-100'}`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <p className={`text-[10px] font-bold uppercase ${activeTab === 'provided' ? 'text-emerald-100' : 'text-emerald-600'}`}>Sağladığı Katkı</p>
                    {activeTab === 'provided' && <HandHeart className="w-3 h-3 text-emerald-100" />}
                  </div>
                  <p className="text-sm font-black">{selectedMember.contributionsProvided} adet</p>
                </button>

                {/* 6. Sağlanan Katkı Kartı */}
                <button
                  onClick={() => { setActiveTab('received'); setExpandedContribId(null); }}
                  className={`p-3 rounded-xl border text-left transition-all ${activeTab === 'received' ? 'bg-amber-600 text-white ring-2 ring-amber-400 ring-offset-2 scale-105 shadow-lg' : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-100'}`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <p className={`text-[10px] font-bold uppercase ${activeTab === 'received' ? 'text-amber-100' : 'text-amber-600'}`}>Sağlanan Katkı</p>
                    {activeTab === 'received' && <HeartHandshake className="w-3 h-3 text-amber-100" />}
                  </div>
                  <p className="text-sm font-black">{selectedMember.contributionsReceived} adet</p>
                </button>
              </div>

              <div className="flex items-center gap-2 text-xs text-slate-400">
                <MousePointerClick className="w-3 h-3" />
                <span>Detayını görmek istediğiniz başlığa tıklayınız.</span>
              </div>

              {/* Dinamik Liste Alanı */}
              <div className="border rounded-2xl overflow-hidden bg-white shadow-sm min-h-[300px]">
                
                {/* 1. TAHAKKUK LİSTESİ */}
                {activeTab === 'accrual' && (
                  <div>
                    <div className="px-4 py-3 bg-slate-50 border-b flex items-center justify-between">
                      <h4 className="font-bold text-slate-700 text-sm uppercase flex items-center gap-2">
                        <Receipt className="w-4 h-4" /> Tahakkuk Geçmişi
                      </h4>
                      <span className="text-xs font-bold text-slate-400">{selectedMemberDues.length} Kayıt</span>
                    </div>
                    <div className="overflow-y-auto max-h-[300px]">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 text-slate-400 font-bold uppercase sticky top-0 shadow-sm z-10">
                          <tr>
                            <th className="px-4 py-3">Dönem</th>
                            <th className="px-4 py-3 text-right">Tutar</th>
                            <th className="px-4 py-3 text-center">Durum</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {selectedMemberDues.length === 0 ? (
                            <tr><td colSpan={3} className="px-4 py-8 text-slate-400 text-center">Kayıt bulunamadı.</td></tr>
                          ) : selectedMemberDues.map(d => (
                            <tr key={d.id} className="hover:bg-slate-50">
                              <td className="px-4 py-3 font-medium text-slate-600">{d.period_month}/{d.period_year}</td>
                              <td className="px-4 py-3 font-bold text-right text-slate-800">{d.amount.toFixed(2)} TL</td>
                              <td className="px-4 py-3 text-center">
                                <span className={`px-2 py-1 rounded-md text-[10px] font-bold ${d.status === 'paid' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                                  {d.status === 'paid' ? 'ÖDENDİ' : 'BEKLEYOR'}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* 2. ÖDEME LİSTESİ */}
                {activeTab === 'payment' && (
                  <div>
                     <div className="px-4 py-3 bg-emerald-50 border-b border-emerald-100 flex items-center justify-between">
                      <h4 className="font-bold text-emerald-700 text-sm uppercase flex items-center gap-2">
                        <TrendingUp className="w-4 h-4" /> Yapılan Aidat Ödemeleri
                      </h4>
                      <span className="text-xs font-bold text-emerald-600 opacity-70">{paymentsList.length} İşlem</span>
                    </div>
                    <div className="overflow-y-auto max-h-[300px]">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-emerald-50 text-emerald-600 font-bold uppercase sticky top-0 shadow-sm z-10">
                          <tr>
                            <th className="px-4 py-3">Tarih</th>
                            <th className="px-4 py-3">Açıklama</th>
                            <th className="px-4 py-3 text-right">Tutar</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-emerald-50">
                          {paymentsList.length === 0 ? (
                            <tr><td colSpan={3} className="px-4 py-8 text-emerald-400/70 text-center">Ödeme kaydı yok.</td></tr>
                          ) : paymentsList.map(t => (
                            <tr key={t.id} className="hover:bg-emerald-50/50">
                              <td className="px-4 py-3 font-medium text-slate-600">{new Date(t.transaction_date).toLocaleDateString('tr-TR')}</td>
                              <td className="px-4 py-3 text-slate-500">{t.description || 'Aidat Ödemesi'}</td>
                              <td className="px-4 py-3 text-right font-black text-emerald-600">{t.amount.toFixed(2)} TL</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* 3. BAĞIŞ LİSTESİ */}
                {activeTab === 'donation' && (
                  <div>
                    <div className="px-4 py-3 bg-blue-50 border-b border-blue-100 flex items-center justify-between">
                      <h4 className="font-bold text-blue-700 text-sm uppercase flex items-center gap-2">
                        <DollarSign className="w-4 h-4" /> Yapılan Bağışlar
                      </h4>
                      <span className="text-xs font-bold text-blue-600 opacity-70">{donationsList.length} İşlem</span>
                    </div>
                    <div className="overflow-y-auto max-h-[300px]">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-blue-50 text-blue-600 font-bold uppercase sticky top-0 shadow-sm z-10">
                          <tr>
                            <th className="px-4 py-3">Tarih</th>
                            <th className="px-4 py-3">Açıklama</th>
                            <th className="px-4 py-3 text-right">Tutar</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-blue-50">
                          {donationsList.length === 0 ? (
                            <tr><td colSpan={3} className="px-4 py-8 text-blue-400/70 text-center">Bağış kaydı yok.</td></tr>
                          ) : donationsList.map(t => (
                            <tr key={t.id} className="hover:bg-blue-50/50">
                              <td className="px-4 py-3 font-medium text-slate-600">{new Date(t.transaction_date).toLocaleDateString('tr-TR')}</td>
                              <td className="px-4 py-3 text-slate-500">{t.description || 'Bağış'}</td>
                              <td className="px-4 py-3 text-right font-black text-blue-600">{t.amount.toFixed(2)} TL</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* 4. YARDIM LİSTESİ */}
                {activeTab === 'expense' && (
                  <div>
                    <div className="px-4 py-3 bg-orange-50 border-b border-orange-100 flex items-center justify-between">
                      <h4 className="font-bold text-orange-700 text-sm uppercase flex items-center gap-2">
                        <TrendingDown className="w-4 h-4" /> Alınan Sosyal Yardımlar
                      </h4>
                      <span className="text-xs font-bold text-orange-600 opacity-70">{receivedAidList.length} İşlem</span>
                    </div>
                    <div className="overflow-y-auto max-h-[300px]">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-orange-50 text-orange-600 font-bold uppercase sticky top-0 shadow-sm z-10">
                          <tr>
                            <th className="px-4 py-3">Tarih</th>
                            <th className="px-4 py-3">Açıklama</th>
                            <th className="px-4 py-3 text-right">Tutar</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-orange-50">
                          {receivedAidList.length === 0 ? (
                            <tr><td colSpan={3} className="px-4 py-8 text-orange-400/70 text-center">Yardım kaydı yok.</td></tr>
                          ) : receivedAidList.map(t => (
                            <tr key={t.id} className="hover:bg-orange-50/50">
                              <td className="px-4 py-3 font-medium text-slate-600">{new Date(t.transaction_date).toLocaleDateString('tr-TR')}</td>
                              <td className="px-4 py-3 text-slate-500 max-w-[200px] truncate" title={t.description}>{t.description || 'Sosyal Yardım'}</td>
                              <td className="px-4 py-3 text-right font-black text-orange-600">{t.amount.toFixed(2)} TL</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* 5. SAĞLADIĞI KATKI LİSTESİ */}
                {activeTab === 'provided' && (
                  <div>
                    <div className="px-4 py-3 bg-emerald-50 border-b border-emerald-100 flex items-center justify-between">
                      <h4 className="font-bold text-emerald-700 text-sm uppercase flex items-center gap-2">
                        <HandHeart className="w-4 h-4" /> Sağladığı Katkılar
                      </h4>
                      <span className="text-xs font-bold text-emerald-600 opacity-70">{providedList.length} Kayıt</span>
                    </div>
                    <div className="overflow-y-auto max-h-[300px]">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-emerald-50 text-emerald-600 font-bold uppercase sticky top-0 shadow-sm z-10">
                          <tr>
                            <th className="px-4 py-3">Tarih</th>
                            <th className="px-4 py-3">Açıklama</th>
                            <th className="px-4 py-3">Katkı Sağlanan</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-emerald-50">
                          {providedList.length === 0 ? (
                            <tr><td colSpan={3} className="px-4 py-8 text-emerald-400/70 text-center">Kayıt bulunamadı.</td></tr>
                          ) : providedList.map(c => (
                            <Fragment key={c.id}>
                              <tr
                                onClick={() => setExpandedContribId(expandedContribId === c.id ? null : c.id)}
                                className="hover:bg-emerald-50/50 cursor-pointer"
                              >
                                <td className="px-4 py-3 font-medium text-slate-600">{new Date(c.event_date || c.created_at).toLocaleDateString('tr-TR')}</td>
                                <td className="px-4 py-3 text-slate-500">
                                  <div className="flex items-center gap-1.5">
                                    <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform flex-shrink-0 ${expandedContribId === c.id ? 'rotate-180' : ''}`} />
                                    <span className={`max-w-[200px] ${expandedContribId === c.id ? '' : 'truncate'}`} title={c.description}>{c.description}</span>
                                  </div>
                                </td>
                                <td className="px-4 py-3 text-slate-500">{(c.beneficiaries || []).map((p: any) => p.name).join(', ') || '-'}</td>
                              </tr>
                              {expandedContribId === c.id && <ContribDetail c={c} colSpan={3} />}
                            </Fragment>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* 6. SAĞLANAN KATKI LİSTESİ */}
                {activeTab === 'received' && (
                  <div>
                    <div className="px-4 py-3 bg-amber-50 border-b border-amber-100 flex items-center justify-between">
                      <h4 className="font-bold text-amber-700 text-sm uppercase flex items-center gap-2">
                        <HeartHandshake className="w-4 h-4" /> Dernek Tarafından Sağlanan Katkılar
                      </h4>
                      <span className="text-xs font-bold text-amber-600 opacity-70">{receivedContribList.length} Kayıt</span>
                    </div>
                    <div className="overflow-y-auto max-h-[300px]">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-amber-50 text-amber-600 font-bold uppercase sticky top-0 shadow-sm z-10">
                          <tr>
                            <th className="px-4 py-3">Tarih</th>
                            <th className="px-4 py-3">Açıklama</th>
                            <th className="px-4 py-3">Katkı Sağlayan</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-amber-50">
                          {receivedContribList.length === 0 ? (
                            <tr><td colSpan={3} className="px-4 py-8 text-amber-400/70 text-center">Kayıt bulunamadı.</td></tr>
                          ) : receivedContribList.map(c => (
                            <Fragment key={c.id}>
                              <tr
                                onClick={() => setExpandedContribId(expandedContribId === c.id ? null : c.id)}
                                className="hover:bg-amber-50/50 cursor-pointer"
                              >
                                <td className="px-4 py-3 font-medium text-slate-600">{new Date(c.event_date || c.created_at).toLocaleDateString('tr-TR')}</td>
                                <td className="px-4 py-3 text-slate-500">
                                  <div className="flex items-center gap-1.5">
                                    <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform flex-shrink-0 ${expandedContribId === c.id ? 'rotate-180' : ''}`} />
                                    <span className={`max-w-[200px] ${expandedContribId === c.id ? '' : 'truncate'}`} title={c.description}>{c.description}</span>
                                  </div>
                                </td>
                                <td className="px-4 py-3 text-slate-500">{(c.contributors || []).map((p: any) => p.name).join(', ') || '-'}</td>
                              </tr>
                              {expandedContribId === c.id && <ContribDetail c={c} colSpan={3} />}
                            </Fragment>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

              </div>
            </div>

            <div className="p-4 bg-slate-50 border-t flex justify-end">
              <button onClick={() => setSelectedMember(null)} className="px-8 py-2.5 bg-slate-800 text-white rounded-xl font-bold hover:bg-slate-900 transition-colors">Kapat</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}