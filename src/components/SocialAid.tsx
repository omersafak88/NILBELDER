import { useState, useEffect, useMemo } from 'react';
import { HeartHandshake, GraduationCap, Search, X, Users, CalendarDays, Wallet, AlertCircle } from 'lucide-react';
import { supabase } from '../lib/supabase';

type AidKind = 'social' | 'education';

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
  const [kindFilter, setKindFilter] = useState<'all' | AidKind>('all');
  const [selected, setSelected] = useState<Recipient | null>(null);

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

  const filtered = useMemo(() => {
    const term = searchTerm.trim().toLocaleLowerCase('tr-TR');
    return recipients.filter(r => {
      if (kindFilter === 'social' && r.socialTotal === 0) return false;
      if (kindFilter === 'education' && r.educationTotal === 0) return false;
      return !term || r.name.toLocaleLowerCase('tr-TR').includes(term);
    });
  }, [recipients, searchTerm, kindFilter]);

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
            {([['all', 'Tümü'], ['social', 'Sosyal'], ['education', 'Eğitim']] as const).map(([k, label]) => (
              <button
                key={k}
                onClick={() => setKindFilter(k)}
                className={`px-4 py-2 text-sm font-semibold transition-colors ${kindFilter === k ? 'bg-slate-800 text-white' : 'text-slate-500 hover:bg-slate-50'}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-slate-50/50 text-slate-400 uppercase text-[10px] font-bold">
              <tr>
                <th className="px-6 py-4">Ad Soyad</th>
                <th className="px-6 py-4">Tür</th>
                <th className="px-6 py-4 text-right">Sosyal Yardım</th>
                <th className="px-6 py-4 text-right">Eğitim Yardımı</th>
                <th className="px-6 py-4 text-right">Son Yardım</th>
                <th className="px-6 py-4 text-center">İşlem</th>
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
