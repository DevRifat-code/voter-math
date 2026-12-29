import React, { useEffect, useMemo, useState } from 'react';
import Papa from 'papaparse';
import { Printer, Upload, UserPlus, Search, CheckCircle2, AlertTriangle } from 'lucide-react';
import {
  BRAND_INFO,
  type CampaignSettings,
  type VoterRecord,
  type VoterStance,
} from '../../types/app';
import {
  addVoter,
  fetchMyCollection,
  getCampaignSettings,
  saveCampaignSettings,
  updateVoter,
} from '../../lib/db';
import {
  calculateWinTarget,
  groupVotersByParaHouse,
  summarizeVoters,
  toBengaliDigits,
} from '../../utils/electionMath';

const STANCE_META: Record<VoterStance, { label: string; bg: string; text: string }> = {
  mine: { label: 'আমার', bg: 'bg-[#006A4E]/12 border-[#006A4E]', text: 'text-[#006A4E] dark:text-[#19C37D]' },
  thinking: { label: 'ভাবছে', bg: 'bg-[#F2A900]/18 border-[#F2A900]', text: 'text-[#8C6200] dark:text-[#F5B82E]' },
  hard: { label: 'কঠিন', bg: 'bg-[#D32F2F]/12 border-[#D32F2F]', text: 'text-[#D32F2F] dark:text-[#EF5350]' },
  away: { label: 'এলাকায় নেই', bg: 'bg-slate-200/70 dark:bg-slate-700/40 border-slate-400', text: 'text-slate-700 dark:text-slate-200' },
};

const inputCls =
  'w-full min-h-[44px] rounded-xl border border-[#DCE6DE] dark:border-[#214738] bg-[#FFFDF8] dark:bg-[#0B1F17] px-3.5 py-2 text-sm text-[#1A1A1A] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#006A4E]';

function NoDeleteNotice() {
  return (
    <p className="text-xs rounded-xl bg-[#F2A900]/15 text-[#7A5500] dark:text-[#F5B82E] px-3 py-2 flex items-center gap-2">
      <AlertTriangle className="w-4 h-4 shrink-0" />
      একবার যোগ করলে নিজে ডিলিট করা যাবে না — ভুল হলে অ্যাডমিনকে জানান ({BRAND_INFO.phonePrimary})।
    </p>
  );
}

export function VoterSlipMaker({ ownerUid }: { ownerUid: string }) {
  const [voters, setVoters] = useState<VoterRecord[]>([]);
  const [settings, setSettings] = useState<CampaignSettings>({
    ownerUid,
    candidateName: '',
    post: 'মেম্বার',
    union: '',
    ward: '',
    symbol: '',
    pressName: BRAND_INFO.defaultPressName,
    pressAddress: BRAND_INFO.defaultPressAddress,
    pressPhone: BRAND_INFO.defaultPressPhone,
  });
  const [form, setForm] = useState({ name: '', guardian: '', voterNo: '', para: '', house: '', center: '' });
  const [status, setStatus] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const [list, camp] = await Promise.all([
      fetchMyCollection<VoterRecord>('voters', ownerUid, 300),
      getCampaignSettings(ownerUid),
    ]);
    setVoters(list);
    if (camp) setSettings((prev) => ({ ...prev, ...camp }));
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, [ownerUid]);

  const handleSaveSettings = async () => {
    await saveCampaignSettings(ownerUid, settings);
    setStatus('প্রার্থী ও ছাপাখানার তথ্য সেভ হয়েছে।');
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    await addVoter(ownerUid, { ...form, stance: 'mine', voted: false });
    setForm({ name: '', guardian: '', voterNo: '', para: '', house: '', center: '' });
    setStatus('ভোটার যোগ করা হয়েছে।');
    load();
  };

  const handleCsv = (file: File) => {
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        const rows = results.data.slice(0, 60);
        let added = 0;
        for (const r of rows) {
          const name = r.name || r['নাম'] || '';
          if (!name.trim()) continue;
          await addVoter(ownerUid, {
            name,
            guardian: r.guardian || r['পিতা'] || r['পিতা/স্বামী'] || '',
            voterNo: r.voterNo || r['ভোটার নম্বর'] || '',
            para: r.para || r['পাড়া'] || 'সাধারণ পাড়া',
            house: r.house || r['বাড়ি'] || '',
            center: r.center || r['কেন্দ্র'] || '',
            stance: 'thinking',
            voted: false,
          });
          added += 1;
        }
        setStatus(`CSV থেকে ${toBengaliDigits(added)} জন ভোটার যোগ হয়েছে।`);
        load();
      },
    });
  };

  const todayBn = new Date().toLocaleDateString('bn-BD', { timeZone: 'Asia/Dhaka' });

  return (
    <div className="space-y-6">
      <div className="no-print space-y-5">
        <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-2xl font-extrabold text-[#006A4E] dark:text-[#19C37D]">ভোটার স্লিপ মেকার</h2>
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-full bg-[#006A4E] text-white font-bold px-5 py-2.5 min-h-[44px] inline-flex items-center gap-2 cursor-pointer"
            >
              <Printer className="w-4 h-4" /> A4 প্রিন্ট করুন
            </button>
          </div>
          <p className="text-sm rounded-xl bg-[#D32F2F]/10 text-[#D32F2F] dark:text-[#EF5350] px-3.5 py-2 font-semibold">
            আইনি নোট: ভোটার স্লিপ সর্বোচ্চ ৫×৩ ইঞ্চি হতে হবে এবং ভোটকেন্দ্রের ৪০০ গজের মধ্যে বিতরণ করা যাবে না। ছাপাখানার নাম, ঠিকানা ও তারিখ বাধ্যতামূলক।
          </p>
          <NoDeleteNotice />
        </div>

        {/* Candidate & Press details */}
        <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-4">
          <h3 className="font-bold text-lg text-[#1A1A1A] dark:text-white">প্রার্থী ও ছাপাখানার তথ্য</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input value={settings.candidateName || ''} onChange={(e) => setSettings({ ...settings, candidateName: e.target.value })} placeholder="প্রার্থীর নাম" className={inputCls} />
            <input value={settings.union || ''} onChange={(e) => setSettings({ ...settings, union: e.target.value })} placeholder="ইউনিয়ন / ওয়ার্ড" className={inputCls} />
            <input value={settings.symbol || ''} onChange={(e) => setSettings({ ...settings, symbol: e.target.value })} placeholder="প্রতীক (যদি থাকে)" className={inputCls} />
            <input value={settings.pressName || ''} onChange={(e) => setSettings({ ...settings, pressName: e.target.value })} placeholder="ছাপাখানার নাম *" className={inputCls} />
            <input value={settings.pressAddress || ''} onChange={(e) => setSettings({ ...settings, pressAddress: e.target.value })} placeholder="ছাপাখানার ঠিকানা *" className={inputCls} />
            <input value={settings.pressPhone || ''} onChange={(e) => setSettings({ ...settings, pressPhone: e.target.value })} placeholder="ছাপাখানার নম্বর" className={inputCls} />
          </div>
          <button
            type="button"
            onClick={handleSaveSettings}
            className="rounded-full bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D] font-bold px-5 py-2 min-h-[42px] cursor-pointer"
          >
            তথ্য সংরক্ষণ করুন
          </button>
        </div>

        {/* Add single voter + CSV */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <form onSubmit={handleAdd} className="lg:col-span-2 rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-3">
            <h3 className="font-bold text-lg text-[#1A1A1A] dark:text-white flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-[#006A4E]" /> হাতে ভোটার যোগ করুন
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="ভোটারের নাম *" className={inputCls} />
              <input value={form.guardian} onChange={(e) => setForm({ ...form, guardian: e.target.value })} placeholder="পিতা / স্বামীর নাম" className={inputCls} />
              <input value={form.voterNo} onChange={(e) => setForm({ ...form, voterNo: e.target.value })} placeholder="ভোটার নম্বর" className={inputCls} />
              <input required value={form.para} onChange={(e) => setForm({ ...form, para: e.target.value })} placeholder="পাড়া / এলাকা *" className={inputCls} />
              <input value={form.house} onChange={(e) => setForm({ ...form, house: e.target.value })} placeholder="বাড়ির নাম" className={inputCls} />
              <input value={form.center} onChange={(e) => setForm({ ...form, center: e.target.value })} placeholder="ভোটকেন্দ্রের নাম" className={inputCls} />
            </div>
            <button type="submit" className="rounded-full bg-[#006A4E] text-white font-bold px-6 py-2.5 min-h-[44px] cursor-pointer">
              স্লিপ তালিকায় যোগ করুন
            </button>
          </form>

          <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 flex flex-col justify-between gap-3">
            <div>
              <h3 className="font-bold text-lg text-[#1A1A1A] dark:text-white flex items-center gap-2">
                <Upload className="w-5 h-5 text-[#006A4E]" /> CSV আপলোড
              </h3>
              <p className="text-xs text-[#555555] dark:text-[#B6C7BE] mt-2">
                কলামের নাম: name/নাম, guardian/পিতা/স্বামী, voterNo/ভোটার নম্বর, para/পাড়া, house/বাড়ি, center/কেন্দ্র।
              </p>
            </div>
            <label className="rounded-2xl border-2 border-dashed border-[#006A4E]/40 p-5 text-center cursor-pointer hover:bg-[#E6F4EA]/50 dark:hover:bg-[#16372A]">
              <span className="text-sm font-bold text-[#006A4E] dark:text-[#19C37D] block">CSV ফাইল নির্বাচন করুন</span>
              <input
                type="file"
                accept=".csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleCsv(f);
                }}
              />
            </label>
          </div>
        </div>

        {status && (
          <p className="text-sm font-semibold text-[#006A4E] dark:text-[#19C37D] bg-[#E6F4EA] dark:bg-[#16372A] px-4 py-2.5 rounded-xl">
            {status}
          </p>
        )}
      </div>

      {/* Print-ready A4 grid of 5x3 inch voter slips with cut lines */}
      <div className="print-area">
        {loading ? (
          <p className="text-center py-8 text-[#555555]">ভোটার তালিকা লোড হচ্ছে...</p>
        ) : voters.length === 0 ? (
          <div className="rounded-3xl bg-white dark:bg-[#122B21] p-8 text-center text-[#555555] dark:text-[#B6C7BE] border border-[#DCE6DE] dark:border-[#214738]">
            এখনো কোনো ভোটার যোগ করা হয়নি। উপরের ফর্ম বা CSV দিয়ে যোগ করুন।
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {voters.map((v) => (
              <div
                key={v.id}
                className="print-slip rounded-lg border-2 border-dashed border-[#006A4E] bg-white text-[#1A1A1A] p-4 space-y-1.5"
                style={{ minHeight: '2.7in' }}
              >
                <div className="flex items-center justify-between border-b border-[#006A4E]/40 pb-1">
                  <p className="font-extrabold text-[#006A4E] text-sm">ভোটার স্লিপ</p>
                  <p className="text-[11px] font-bold text-[#D32F2F] tabular-nums">
                    নং: {v.voterNo ? toBengaliDigits(v.voterNo) : '—'}
                  </p>
                </div>
                <p className="text-base font-extrabold">{v.name}</p>
                <p className="text-xs">পিতা/স্বামী: {v.guardian || '—'}</p>
                <p className="text-xs">পাড়া: {v.para} {v.house ? `· বাড়ি: ${v.house}` : ''}</p>
                <p className="text-xs font-semibold">ভোটকেন্দ্র: {v.center || '—'}</p>
                {settings.candidateName && (
                  <p className="text-xs pt-1 border-t border-slate-200 font-semibold text-[#006A4E]">
                    সৌজন্যে: {settings.candidateName} {settings.symbol ? `(${settings.symbol})` : ''} {settings.union ? `· ${settings.union}` : ''}
                  </p>
                )}
                <p className="text-[10px] text-slate-600 pt-1 border-t border-slate-200">
                  মুদ্রণে: {settings.pressName || BRAND_INFO.defaultPressName}, {settings.pressAddress || BRAND_INFO.defaultPressAddress} · ফোন: {settings.pressPhone || BRAND_INFO.defaultPressPhone} · তারিখ: {todayBn}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function VoterCounterTool({ ownerUid }: { ownerUid: string }) {
  const [voters, setVoters] = useState<VoterRecord[]>([]);
  const [search, setSearch] = useState('');
  const [filterStance, setFilterStance] = useState<VoterStance | 'all'>('all');
  const [voteDayMode, setVoteDayMode] = useState(false);
  const [totalForCalc, setTotalForCalc] = useState(2500);
  const [turnoutPct, setTurnoutPct] = useState(75);
  const [candidatesCount, setCandidatesCount] = useState(3);
  const [form, setForm] = useState({ name: '', para: '', house: '', phone: '', stance: 'mine' as VoterStance });

  const load = async () => {
    setVoters(await fetchMyCollection<VoterRecord>('voters', ownerUid, 300));
  };

  useEffect(() => {
    load();
  }, [ownerUid]);

  const summary = useMemo(() => summarizeVoters(voters), [voters]);
  const target = useMemo(
    () => calculateWinTarget(totalForCalc, turnoutPct, candidatesCount),
    [totalForCalc, turnoutPct, candidatesCount],
  );

  const filtered = voters.filter((v) => {
    if (filterStance !== 'all' && v.stance !== filterStance) return false;
    if (voteDayMode && v.voted) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        v.name.toLowerCase().includes(q) ||
        v.para.toLowerCase().includes(q) ||
        (v.house ?? '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.para.trim()) return;
    await addVoter(ownerUid, { ...form, voted: false });
    setForm({ name: '', para: '', house: '', phone: '', stance: 'mine' });
    load();
  };

  const setStance = async (id: string, stance: VoterStance) => {
    setVoters((prev) => prev.map((v) => (v.id === id ? { ...v, stance } : v)));
    await updateVoter(id, { stance });
  };

  const toggleVoted = async (id: string, current: boolean) => {
    setVoters((prev) => prev.map((v) => (v.id === id ? { ...v, voted: !current } : v)));
    await updateVoter(id, { voted: !current });
  };

  return (
    <div className="space-y-6">
      <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-2xl font-extrabold text-[#006A4E] dark:text-[#19C37D]">ভোটার হিসাব ও জয়ের লক্ষ্য</h2>
          <button
            type="button"
            onClick={() => setVoteDayMode(!voteDayMode)}
            className={`rounded-full px-5 py-2.5 min-h-[44px] font-bold text-sm cursor-pointer transition ${
              voteDayMode ? 'bg-[#D32F2F] text-white' : 'bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D]'
            }`}
          >
            {voteDayMode ? 'ভোটের দিনের মোড চালু (আসেনি তালিকা)' : 'ভোটের দিনের মোড চালু করুন'}
          </button>
        </div>
        <NoDeleteNotice />
      </div>

      {/* Summary counters */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { label: 'মোট এন্ট্রি', val: summary.total, extra: '', cls: 'text-[#1A1A1A] dark:text-white' },
          { label: 'আমার (সবুজ)', val: summary.mine, extra: `${toBengaliDigits(summary.minePercent)}%`, cls: 'text-[#006A4E] dark:text-[#19C37D]' },
          { label: 'ভাবছে (হলুদ)', val: summary.thinking, extra: '', cls: 'text-[#9A6B00] dark:text-[#F5B82E]' },
          { label: 'কঠিন (লাল)', val: summary.hard, extra: '', cls: 'text-[#D32F2F] dark:text-[#EF5350]' },
          { label: 'ভোট দিয়েছেন', val: summary.voted, extra: `${toBengaliDigits(summary.votedPercent)}%`, cls: 'text-[#006A4E] dark:text-[#19C37D]' },
        ].map((c) => (
          <div key={c.label} className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4">
            <p className="text-xs font-semibold text-[#555555] dark:text-[#B6C7BE]">{c.label}</p>
            <p className={`text-2xl font-extrabold tabular-nums mt-1 ${c.cls}`}>
              {toBengaliDigits(c.val)}
              {c.extra && <span className="text-sm font-bold ml-1.5 opacity-80">({c.extra})</span>}
            </p>
          </div>
        ))}
      </div>

      {/* Win target calculator */}
      <div className="rounded-3xl bg-[#E6F4EA] dark:bg-[#16372A] p-5 space-y-4">
        <h3 className="text-lg font-extrabold text-[#006A4E] dark:text-[#19C37D]">জয়ের লক্ষ্য ক্যালকুলেটর</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="text-sm font-semibold">
            মোট ভোটার
            <input type="number" min={10} value={totalForCalc} onChange={(e) => setTotalForCalc(Number(e.target.value))} className={`${inputCls} mt-1 tabular-nums`} />
          </label>
          <label className="text-sm font-semibold">
            উপস্থিতির হার (%)
            <input type="number" min={10} max={100} value={turnoutPct} onChange={(e) => setTurnoutPct(Number(e.target.value))} className={`${inputCls} mt-1 tabular-nums`} />
          </label>
          <label className="text-sm font-semibold">
            প্রতিদ্বন্দ্বী প্রার্থী সংখ্যা
            <input type="number" min={2} max={20} value={candidatesCount} onChange={(e) => setCandidatesCount(Number(e.target.value))} className={`${inputCls} mt-1 tabular-nums`} />
          </label>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-center">
          <div className="rounded-2xl bg-white dark:bg-[#122B21] p-3">
            <p className="text-xs text-[#555555] dark:text-[#B6C7BE]">সম্ভাব্য প্রদত্ত ভোট</p>
            <p className="text-2xl font-extrabold tabular-nums">{toBengaliDigits(target.expectedVotes)}</p>
          </div>
          <div className="rounded-2xl bg-white dark:bg-[#122B21] p-3">
            <p className="text-xs text-[#555555] dark:text-[#B6C7BE]">আনুমানিক জয়ের লক্ষ্য</p>
            <p className="text-2xl font-extrabold text-[#006A4E] dark:text-[#19C37D] tabular-nums">{toBengaliDigits(target.winTarget)}</p>
          </div>
          <div className="rounded-2xl bg-white dark:bg-[#122B21] p-3">
            <p className="text-xs text-[#555555] dark:text-[#B6C7BE]">নিরাপদ লক্ষ্য</p>
            <p className="text-2xl font-extrabold text-[#D32F2F] dark:text-[#EF5350] tabular-nums">{toBengaliDigits(target.safeTarget)}</p>
          </div>
        </div>
      </div>

      {/* Quick add voter */}
      <form onSubmit={handleAdd} className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-3">
        <h3 className="font-bold text-lg">নতুন ভোটার/বাড়ি যোগ</h3>
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
          <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="নাম *" className={inputCls} />
          <input required value={form.para} onChange={(e) => setForm({ ...form, para: e.target.value })} placeholder="পাড়া *" className={inputCls} />
          <input value={form.house} onChange={(e) => setForm({ ...form, house: e.target.value })} placeholder="বাড়ি" className={inputCls} />
          <select value={form.stance} onChange={(e) => setForm({ ...form, stance: e.target.value as VoterStance })} className={inputCls}>
            <option value="mine">আমার (সবুজ)</option>
            <option value="thinking">ভাবছে (হলুদ)</option>
            <option value="hard">কঠিন (লাল)</option>
            <option value="away">এলাকায় নেই</option>
          </select>
          <button type="submit" className="rounded-full bg-[#006A4E] text-white font-bold px-5 min-h-[44px] cursor-pointer">
            যোগ করুন
          </button>
        </div>
      </form>

      {/* Search & filter */}
      <div className="flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 absolute left-3.5 top-3.5 text-[#7A847D]" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="নাম, পাড়া বা বাড়ি খুঁজুন..." className={`${inputCls} pl-10`} />
        </div>
        {(['all', 'mine', 'thinking', 'hard', 'away'] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setFilterStance(s)}
            className={`rounded-full px-4 py-2 min-h-[40px] text-xs font-bold cursor-pointer border ${
              filterStance === s ? 'bg-[#006A4E] border-[#006A4E] text-white' : 'bg-white dark:bg-[#122B21] border-[#DCE6DE] dark:border-[#214738]'
            }`}
          >
            {s === 'all' ? 'সব' : STANCE_META[s].label}
          </button>
        ))}
      </div>

      {/* Voter rows (NO delete button anywhere!) */}
      <div className="space-y-2.5">
        {filtered.map((v) => (
          <div key={v.id} className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="font-bold text-base text-[#1A1A1A] dark:text-white">{v.name}</p>
              <p className="text-xs text-[#555555] dark:text-[#B6C7BE]">
                {v.para} {v.house ? `· ${v.house}` : ''} {v.phone ? `· ${v.phone}` : ''}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(['mine', 'thinking', 'hard', 'away'] as VoterStance[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStance(v.id, st)}
                  className={`rounded-full px-3 py-1.5 min-h-[36px] text-xs font-bold border cursor-pointer ${
                    v.stance === st ? `${STANCE_META[st].bg} ${STANCE_META[st].text}` : 'border-transparent bg-black/5 dark:bg-white/5 text-[#555555] dark:text-[#B6C7BE]'
                  }`}
                >
                  {STANCE_META[st].label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => toggleVoted(v.id, v.voted)}
                className={`rounded-full px-3 py-1.5 min-h-[36px] text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${
                  v.voted ? 'bg-[#006A4E] text-white' : 'bg-[#F2A900]/20 text-[#8C6200] dark:text-[#F5B82E]'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {v.voted ? 'ভোট দিয়েছে' : 'দেয়নি'}
              </button>
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-8 text-center text-[#555555] dark:text-[#B6C7BE]">
            কোনো ভোটার পাওয়া যায়নি।
          </div>
        )}
      </div>
    </div>
  );
}

export function ParaCollectionTool({ ownerUid }: { ownerUid: string }) {
  const [voters, setVoters] = useState<VoterRecord[]>([]);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'total' | 'support'>('total');

  useEffect(() => {
    fetchMyCollection<VoterRecord>('voters', ownerUid, 300).then(setVoters);
  }, [ownerUid]);

  const groups = useMemo(() => {
    let g = groupVotersByParaHouse(voters);
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      g = g.filter((p) => p.para.toLowerCase().includes(q) || p.houses.some((h) => h.house.toLowerCase().includes(q)));
    }
    if (sortBy === 'support') g = [...g].sort((a, b) => b.supportPercent - a.supportPercent);
    return g;
  }, [voters, search, sortBy]);

  return (
    <div className="space-y-5">
      <div className="no-print rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-2xl font-extrabold text-[#006A4E] dark:text-[#19C37D]">পাড়া ও বাড়িভিত্তিক অটো কালেকশন</h2>
          <button type="button" onClick={() => window.print()} className="rounded-full bg-[#006A4E] text-white font-bold px-5 py-2.5 min-h-[44px] inline-flex items-center gap-2 cursor-pointer">
            <Printer className="w-4 h-4" /> প্রিন্ট তালিকা
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="পাড়া বা বাড়ি খুঁজুন..." className={`${inputCls} flex-1 min-w-[200px]`} />
          <button type="button" onClick={() => setSortBy('total')} className={`rounded-full px-4 py-2 text-sm font-bold cursor-pointer ${sortBy === 'total' ? 'bg-[#006A4E] text-white' : 'bg-[#E6F4EA] dark:bg-[#16372A]'}`}>
            ভোটার সংখ্যা অনুযায়ী
          </button>
          <button type="button" onClick={() => setSortBy('support')} className={`rounded-full px-4 py-2 text-sm font-bold cursor-pointer ${sortBy === 'support' ? 'bg-[#006A4E] text-white' : 'bg-[#E6F4EA] dark:bg-[#16372A]'}`}>
            সমর্থন % অনুযায়ী
          </button>
        </div>
      </div>

      <div className="print-area space-y-4">
        {groups.map((g) => (
          <div key={g.para} className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCE6DE] dark:border-[#214738] pb-3">
              <h3 className="text-xl font-extrabold text-[#1A1A1A] dark:text-white">{g.para}</h3>
              <div className="text-sm font-bold flex flex-wrap gap-3 tabular-nums">
                <span>মোট: {toBengaliDigits(g.total)}</span>
                <span className="text-[#006A4E] dark:text-[#19C37D]">আমার: {toBengaliDigits(g.mine)} ({toBengaliDigits(g.supportPercent)}%)</span>
                <span className="text-[#9A6B00] dark:text-[#F5B82E]">ভাবছে: {toBengaliDigits(g.thinking)}</span>
                <span className="text-[#D32F2F] dark:text-[#EF5350]">কঠিন: {toBengaliDigits(g.hard)}</span>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {g.houses.map((h) => (
                <div key={h.house} className="rounded-2xl bg-[#FFF8EC] dark:bg-[#0B1F17] p-3.5">
                  <div className="flex items-center justify-between text-sm font-bold">
                    <span>{h.house}</span>
                    <span className="text-[#006A4E] dark:text-[#19C37D] tabular-nums">{toBengaliDigits(h.supportPercent)}% সমর্থন</span>
                  </div>
                  <p className="text-xs text-[#555555] dark:text-[#B6C7BE] mt-1 tabular-nums">
                    মোট {toBengaliDigits(h.total)} · আমার {toBengaliDigits(h.mine)} · ভাবছে {toBengaliDigits(h.thinking)} · কঠিন {toBengaliDigits(h.hard)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        ))}
        {groups.length === 0 && (
          <div className="rounded-3xl bg-white dark:bg-[#122B21] p-8 text-center text-[#555555] dark:text-[#B6C7BE] border border-[#DCE6DE] dark:border-[#214738]">
            পাড়াভিত্তিক তালিকা দেখতে প্রথমে ভোটার হিসাব বা স্লিপ মেকারে ভোটার যোগ করুন।
          </div>
        )}
      </div>
    </div>
  );
}
