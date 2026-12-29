import React, { useEffect, useMemo, useState } from 'react';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { Printer, Upload, UserPlus, Search, CheckCircle2, AlertTriangle, Eye, XCircle } from 'lucide-react';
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
  validateImportedVoterRows,
  type VoterImportResult,
} from '../../utils/electionMath';

const STANCE_META: Record<VoterStance, { label: string; bg: string; text: string }> = {
  mine: { label: 'আমার সমর্থক', bg: 'bg-[#006A4E]/12 border-[#006A4E]', text: 'text-[#006A4E] dark:text-[#19C37D]' },
  thinking: { label: 'ভাবছে', bg: 'bg-[#F2A900]/18 border-[#F2A900]', text: 'text-[#8C6200] dark:text-[#F5B82E]' },
  opponent: { label: 'প্রতিপক্ষ', bg: 'bg-[#D32F2F]/16 border-[#D32F2F]', text: 'text-[#B71C1C] dark:text-[#FF8A80]' },
  hard: { label: 'কঠিন', bg: 'bg-orange-500/15 border-orange-500', text: 'text-orange-700 dark:text-orange-300' },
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
    candidatePhotoUrl: '',
    votingDate: '২১ জানুয়ারি ২০২৭',
    pressName: BRAND_INFO.defaultPressName,
    pressAddress: BRAND_INFO.defaultPressAddress,
    pressPhone: BRAND_INFO.defaultPressPhone,
  });
  const [form, setForm] = useState({ name: '', guardian: '', voterNo: '', para: '', house: '', center: '', ward: '' });
  const [slipsPerPage, setSlipsPerPage] = useState<4 | 6 | 8>(6);
  const [printPreview, setPrintPreview] = useState(false);
  const [importPreview, setImportPreview] = useState<VoterImportResult | null>(null);
  const [importing, setImporting] = useState(false);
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
    setStatus('প্রার্থী, ছবি, ভোটের তারিখ ও ছাপাখানার তথ্য সেভ হয়েছে।');
  };

  const handlePhotoUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        const max = 260;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          setSettings((prev) => ({ ...prev, candidatePhotoUrl: canvas.toDataURL('image/jpeg', 0.8) }));
          setStatus('প্রার্থীর ছবি যুক্ত হয়েছে — সেভ বাটনে ক্লিক করে সংরক্ষণ করুন।');
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    await addVoter(ownerUid, { ...form, stance: 'mine', voted: false });
    setForm({ name: '', guardian: '', voterNo: '', para: '', house: '', center: '', ward: settings.ward || '' });
    setStatus('ভোটার যোগ করা হয়েছে।');
    load();
  };

  const handleFileImport = async (file: File) => {
    setStatus(null);
    const lower = file.name.toLowerCase();
    try {
      let rows: Record<string, unknown>[] = [];
      if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: 'array' });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
      } else {
        rows = await new Promise<Record<string, unknown>[]>((resolve) => {
          Papa.parse<Record<string, unknown>>(file, {
            header: true,
            skipEmptyLines: true,
            complete: (results) => resolve(results.data),
          });
        });
      }
      const parsed = validateImportedVoterRows(rows.slice(0, 200));
      setImportPreview(parsed);
    } catch {
      setStatus('ফাইল পড়া যায়নি। সঠিক .xlsx, .xls অথবা .csv ফাইল নির্বাচন করুন।');
    }
  };

  const handleConfirmImport = async () => {
    if (!importPreview || importPreview.valid.length === 0) return;
    setImporting(true);
    try {
      const todayIso = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
      for (const row of importPreview.valid) {
        await addVoter(ownerUid, {
          name: row.name,
          guardian: row.guardian,
          voterNo: row.voterNo,
          para: row.para,
          house: row.house,
          center: row.center,
          ward: row.ward,
          phone: row.phone,
          stance: 'thinking',
          voted: false,
          surveyedAt: todayIso,
        });
      }
      const added = importPreview.valid.length;
      setImportPreview(null);
      setStatus(`সফলভাবে ${toBengaliDigits(added)} জন ভোটার আমদানি করা হয়েছে।`);
      await load();
    } finally {
      setImporting(false);
    }
  };

  const todayBn = new Date().toLocaleDateString('bn-BD', { timeZone: 'Asia/Dhaka' });
  const slipHeightClass = slipsPerPage === 8 ? 'min-h-[2.05in]' : slipsPerPage === 6 ? 'min-h-[2.7in]' : 'min-h-[3.8in]';

  return (
    <div className="space-y-6">
      <div className="no-print space-y-5">
        <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-2xl font-extrabold text-[#006A4E] dark:text-[#19C37D]">ভোটার স্লিপ মেকার ও Excel/CSV আমদানি</h2>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setPrintPreview((p) => !p)}
                className={`rounded-full font-bold px-4 py-2.5 min-h-[44px] inline-flex items-center gap-2 cursor-pointer text-sm border ${
                  printPreview ? 'bg-[#006A4E] text-white border-[#006A4E]' : 'bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D] border-transparent'
                }`}
              >
                <Eye className="w-4 h-4" /> {printPreview ? 'সম্পাদনায় ফিরুন' : 'প্রিন্ট প্রিভিউ'}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="rounded-full bg-[#006A4E] text-white font-bold px-5 py-2.5 min-h-[44px] inline-flex items-center gap-2 cursor-pointer text-sm"
              >
                <Printer className="w-4 h-4" /> A4 প্রিন্ট করুন
              </button>
            </div>
          </div>
          <p className="text-sm rounded-xl bg-[#D32F2F]/10 text-[#D32F2F] dark:text-[#EF5350] px-3.5 py-2 font-semibold">
            আইনি নোট: ভোটার স্লিপ সর্বোচ্চ ৫×৩ ইঞ্চি হতে হবে এবং ভোটকেন্দ্রের ৪০০ গজের মধ্যে বিতরণ করা যাবে না। ছাপাখানার নাম, ঠিকানা ও তারিখ বাধ্যতামূলক।
          </p>
          <NoDeleteNotice />
        </div>

        {!printPreview && (
          <>
            {/* Candidate & Press details */}
            <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold text-lg text-[#1A1A1A] dark:text-white">প্রার্থী, ছবি, ভোটের তারিখ ও ছাপাখানার তথ্য</h3>
                <div className="flex items-center gap-2 text-xs font-bold">
                  <span>প্রতি পাতায় স্লিপ:</span>
                  {([4, 6, 8] as const).map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => setSlipsPerPage(cnt)}
                      className={`rounded-full px-3 py-1.5 cursor-pointer ${
                        slipsPerPage === cnt ? 'bg-[#006A4E] text-white' : 'bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D]'
                      }`}
                    >
                      {toBengaliDigits(cnt)}টি
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input value={settings.candidateName || ''} onChange={(e) => setSettings({ ...settings, candidateName: e.target.value })} placeholder="প্রার্থীর নাম" className={inputCls} />
                <input value={settings.union || ''} onChange={(e) => setSettings({ ...settings, union: e.target.value })} placeholder="ইউনিয়ন / পৌরসভা" className={inputCls} />
                <input value={settings.ward || ''} onChange={(e) => setSettings({ ...settings, ward: e.target.value })} placeholder="ওয়ার্ড নম্বর (যেমন: ৯)" className={inputCls} />
                <input value={settings.symbol || ''} onChange={(e) => setSettings({ ...settings, symbol: e.target.value })} placeholder="প্রতীক / মার্কা (যেমন: ফুটবল)" className={inputCls} />
                <input value={settings.votingDate || ''} onChange={(e) => setSettings({ ...settings, votingDate: e.target.value })} placeholder="ভোটের তারিখ (যেমন: ২১ জানুয়ারি ২০২৭)" className={inputCls} />
                <input value={settings.candidatePhotoUrl || ''} onChange={(e) => setSettings({ ...settings, candidatePhotoUrl: e.target.value })} placeholder="প্রার্থীর ছবির URL (বা নিচে আপলোড)" className={inputCls} />
                <input value={settings.pressName || ''} onChange={(e) => setSettings({ ...settings, pressName: e.target.value })} placeholder="ছাপাখানার নাম *" className={inputCls} />
                <input value={settings.pressAddress || ''} onChange={(e) => setSettings({ ...settings, pressAddress: e.target.value })} placeholder="ছাপাখানার ঠিকানা *" className={inputCls} />
                <input value={settings.pressPhone || ''} onChange={(e) => setSettings({ ...settings, pressPhone: e.target.value })} placeholder="ছাপাখানার নম্বর" className={inputCls} />
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <label className="rounded-full bg-[#FFF8EC] dark:bg-[#0B1F17] border border-[#006A4E]/40 px-4 py-2 text-xs font-bold text-[#006A4E] dark:text-[#19C37D] cursor-pointer">
                  প্রার্থীর ছবি আপলোড করুন
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handlePhotoUpload(f);
                    }}
                  />
                </label>
                {settings.candidatePhotoUrl && (
                  <img src={settings.candidatePhotoUrl} alt="প্রার্থীর ছবি" className="w-10 h-10 rounded-full object-cover border border-[#006A4E]" />
                )}
                <button
                  type="button"
                  onClick={handleSaveSettings}
                  className="rounded-full bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D] font-bold px-5 py-2 min-h-[42px] cursor-pointer"
                >
                  তথ্য সংরক্ষণ করুন
                </button>
              </div>
            </div>

            {/* Add single voter + Excel/CSV Import */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <form onSubmit={handleAdd} className="lg:col-span-2 rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-3">
                <h3 className="font-bold text-lg text-[#1A1A1A] dark:text-white flex items-center gap-2">
                  <UserPlus className="w-5 h-5 text-[#006A4E]" /> হাতে ভোটার যোগ করুন
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="ভোটারের নাম *" className={inputCls} />
                  <input value={form.guardian} onChange={(e) => setForm({ ...form, guardian: e.target.value })} placeholder="পিতা / স্বামীর নাম" className={inputCls} />
                  <input value={form.voterNo} onChange={(e) => setForm({ ...form, voterNo: e.target.value })} placeholder="ভোটার ক্রমিক নম্বর" className={inputCls} />
                  <input required value={form.para} onChange={(e) => setForm({ ...form, para: e.target.value })} placeholder="পাড়া / এলাকা *" className={inputCls} />
                  <input value={form.house} onChange={(e) => setForm({ ...form, house: e.target.value })} placeholder="বাড়ির নাম" className={inputCls} />
                  <input value={form.center} onChange={(e) => setForm({ ...form, center: e.target.value })} placeholder="ভোটকেন্দ্রের নাম" className={inputCls} />
                  <input value={form.ward} onChange={(e) => setForm({ ...form, ward: e.target.value })} placeholder="ওয়ার্ড" className={inputCls} />
                </div>
                <button type="submit" className="rounded-full bg-[#006A4E] text-white font-bold px-6 py-2.5 min-h-[44px] cursor-pointer">
                  স্লিপ তালিকায় যোগ করুন
                </button>
              </form>

              <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 flex flex-col justify-between gap-3">
                <div>
                  <h3 className="font-bold text-lg text-[#1A1A1A] dark:text-white flex items-center gap-2">
                    <Upload className="w-5 h-5 text-[#006A4E]" /> Excel / CSV আমদানি
                  </h3>
                  <p className="text-xs text-[#555555] dark:text-[#B6C7BE] mt-2">
                    সমর্থিত কলাম: name/নাম, serial/ক্রমিক, center/ভোটকেন্দ্র, ward/ওয়ার্ড, house/area/পাড়া, mobile/মোবাইল (ঐচ্ছিক)।
                  </p>
                </div>
                <label className="rounded-2xl border-2 border-dashed border-[#006A4E]/40 p-5 text-center cursor-pointer hover:bg-[#E6F4EA]/50 dark:hover:bg-[#16372A]">
                  <span className="text-sm font-bold text-[#006A4E] dark:text-[#19C37D] block">Excel (.xlsx/.xls) বা CSV নির্বাচন করুন</span>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleFileImport(f);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
            </div>

            {/* Import Preview & Error Report */}
            {importPreview && (
              <div className="rounded-3xl bg-white dark:bg-[#122B21] border-2 border-[#006A4E] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-extrabold text-lg text-[#006A4E] dark:text-[#19C37D]">
                    আমদানি প্রিভিউ ও ত্রুটি প্রতিবেদন
                  </h3>
                  <button
                    type="button"
                    onClick={() => setImportPreview(null)}
                    className="text-xs font-bold text-[#D32F2F] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <XCircle className="w-4 h-4" /> বাতিল করুন
                  </button>
                </div>

                <div className="flex flex-wrap gap-3 text-sm font-bold">
                  <span className="rounded-full bg-[#E6F4EA] text-[#006A4E] px-4 py-1.5">
                    সঠিক ভোটার: {toBengaliDigits(importPreview.valid.length)} জন
                  </span>
                  <span className="rounded-full bg-[#D32F2F]/12 text-[#D32F2F] px-4 py-1.5">
                    ত্রুটিপূর্ণ সারি: {toBengaliDigits(importPreview.errors.length)} টি
                  </span>
                </div>

                {importPreview.errors.length > 0 && (
                  <div className="rounded-2xl bg-[#D32F2F]/8 border border-[#D32F2F]/30 p-3 space-y-1 max-h-40 overflow-y-auto">
                    <p className="text-xs font-extrabold text-[#B71C1C]">ত্রুটি প্রতিবেদন (আমদানি হবে না):</p>
                    {importPreview.errors.map((err, i) => (
                      <p key={i} className="text-xs text-[#B71C1C] dark:text-[#FF8A80]">
                        সারি {toBengaliDigits(err.row)}: {err.reason}
                      </p>
                    ))}
                  </div>
                )}

                {importPreview.valid.length > 0 && (
                  <>
                    <div className="overflow-x-auto border border-[#DCE6DE] dark:border-[#214738] rounded-2xl">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D]">
                          <tr>
                            <th className="p-2.5">নাম</th>
                            <th className="p-2.5">ক্রমিক</th>
                            <th className="p-2.5">ভোটকেন্দ্র</th>
                            <th className="p-2.5">ওয়ার্ড</th>
                            <th className="p-2.5">পাড়া/বাড়ি</th>
                            <th className="p-2.5">মোবাইল</th>
                          </tr>
                        </thead>
                        <tbody>
                          {importPreview.valid.slice(0, 15).map((r, i) => (
                            <tr key={i} className="border-t border-[#DCE6DE] dark:border-[#214738]">
                              <td className="p-2.5 font-bold">{r.name}</td>
                              <td className="p-2.5 tabular-nums">{r.voterNo || '—'}</td>
                              <td className="p-2.5">{r.center || '—'}</td>
                              <td className="p-2.5">{r.ward || '—'}</td>
                              <td className="p-2.5">{r.para}</td>
                              <td className="p-2.5 tabular-nums">{r.phone || '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {importPreview.valid.length > 15 && (
                      <p className="text-xs text-[#555555]">প্রথম ১৫ জন দেখানো হচ্ছে (মোট {toBengaliDigits(importPreview.valid.length)} জন আমদানি হবে)।</p>
                    )}
                    <button
                      type="button"
                      disabled={importing}
                      onClick={handleConfirmImport}
                      className="rounded-full bg-[#006A4E] text-white font-extrabold px-6 py-2.5 min-h-[44px] cursor-pointer disabled:opacity-60"
                    >
                      {importing ? 'আমদানি হচ্ছে...' : `নিশ্চিত করে ${toBengaliDigits(importPreview.valid.length)} জন আমদানি করুন`}
                    </button>
                  </>
                )}
              </div>
            )}
          </>
        )}

        {status && (
          <p className="text-sm font-semibold text-[#006A4E] dark:text-[#19C37D] bg-[#E6F4EA] dark:bg-[#16372A] px-4 py-2.5 rounded-xl">
            {status}
          </p>
        )}
      </div>

      {/* Print-ready A4 grid of voter slips with cut lines */}
      <div className={`print-area ${printPreview ? 'max-w-[820px] mx-auto bg-white p-6 rounded-2xl shadow-lg border border-[#DCE6DE]' : ''}`}>
        {loading ? (
          <p className="text-center py-8 text-[#555555]">ভোটার তালিকা লোড হচ্ছে...</p>
        ) : voters.length === 0 ? (
          <div className="rounded-3xl bg-white dark:bg-[#122B21] p-8 text-center text-[#555555] dark:text-[#B6C7BE] border border-[#DCE6DE] dark:border-[#214738]">
            এখনো কোনো ভোটার যোগ করা হয়নি। উপরের ফর্ম বা Excel/CSV দিয়ে যোগ করুন।
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {voters.map((v) => (
              <div
                key={v.id}
                className={`print-slip rounded-lg border-2 border-dashed border-[#006A4E] bg-white text-[#1A1A1A] p-3.5 flex flex-col justify-between gap-2 ${slipHeightClass}`}
              >
                <div className="flex items-start justify-between gap-2 border-b border-[#006A4E]/40 pb-1.5">
                  <div>
                    <p className="font-extrabold text-[#006A4E] text-sm">ভোটার স্লিপ</p>
                    <p className="text-[11px] font-bold text-[#D32F2F] tabular-nums">
                      ক্রমিক নং: {v.voterNo ? toBengaliDigits(v.voterNo) : '—'}
                    </p>
                  </div>
                  {settings.candidatePhotoUrl && (
                    <img
                      src={settings.candidatePhotoUrl}
                      alt={settings.candidateName || 'প্রার্থী'}
                      className="w-12 h-12 rounded-md object-cover border border-[#006A4E] shrink-0"
                    />
                  )}
                </div>

                <div className="space-y-0.5">
                  <p className="text-base font-extrabold">{v.name}</p>
                  <p className="text-xs">পিতা/স্বামী: {v.guardian || '—'}</p>
                  <p className="text-xs">
                    পাড়া: {v.para} {v.house ? `· বাড়ি: ${v.house}` : ''} {(v.ward || settings.ward) ? `· ওয়ার্ড: ${v.ward || settings.ward}` : ''}
                  </p>
                  <p className="text-xs font-bold">ভোটকেন্দ্র: {v.center || '—'}</p>
                  <p className="text-[11px] font-semibold text-[#006A4E]">
                    ভোটের তারিখ: {settings.votingDate || '২১ জানুয়ারি ২০২৭'}
                  </p>
                </div>

                <div className="pt-1 border-t border-slate-200 space-y-0.5">
                  {(settings.candidateName || settings.symbol) && (
                    <p className="text-xs font-bold text-[#006A4E]">
                      সৌজন্যে: {settings.candidateName || 'প্রার্থী'} {settings.symbol ? `· মার্কা: ${settings.symbol}` : ''} {settings.union ? `· ${settings.union}` : ''}
                    </p>
                  )}
                  <p className="text-[10px] text-slate-600">
                    মুদ্রণে: {settings.pressName || BRAND_INFO.defaultPressName}, {settings.pressAddress || BRAND_INFO.defaultPressAddress} · ফোন: {settings.pressPhone || BRAND_INFO.defaultPressPhone} · প্রিন্ট: {todayBn}
                  </p>
                </div>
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
  const [form, setForm] = useState({ name: '', para: '', house: '', phone: '', note: '', stance: 'mine' as VoterStance });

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
    const todayIso = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
    await addVoter(ownerUid, { ...form, surveyedAt: todayIso, voted: false });
    setForm({ name: '', para: '', house: '', phone: '', note: '', stance: 'mine' });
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
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'মোট এন্ট্রি', val: summary.total, extra: '', cls: 'text-[#1A1A1A] dark:text-white' },
          { label: 'আমার সমর্থক', val: summary.mine, extra: `${toBengaliDigits(summary.minePercent)}%`, cls: 'text-[#006A4E] dark:text-[#19C37D]' },
          { label: 'ভাবছে', val: summary.thinking, extra: '', cls: 'text-[#9A6B00] dark:text-[#F5B82E]' },
          { label: 'প্রতিপক্ষ', val: summary.opponent, extra: '', cls: 'text-[#D32F2F] dark:text-[#EF5350]' },
          { label: 'কঠিন', val: summary.hard, extra: '', cls: 'text-orange-600 dark:text-orange-300' },
          { label: 'ভোট দিয়েছেন', val: summary.voted, extra: `${toBengaliDigits(summary.votedPercent)}%`, cls: 'text-[#006A4E] dark:text-[#19C37D]' },
        ].map((c) => (
          <div key={c.label} className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4">
            <p className="text-xs font-semibold text-[#555555] dark:text-[#B6C7BE]">{c.label}</p>
            <p className={`text-2xl font-extrabold tabular-nums mt-1 ${c.cls}`}>
              {toBengaliDigits(c.val)}
              {c.extra && <span className="text-xs font-bold ml-1 opacity-80">({c.extra})</span>}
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
        <h3 className="font-bold text-lg">নতুন ভোটার/বাড়ি জরিপ যোগ</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="নাম *" className={inputCls} />
          <input required value={form.para} onChange={(e) => setForm({ ...form, para: e.target.value })} placeholder="পাড়া *" className={inputCls} />
          <input value={form.house} onChange={(e) => setForm({ ...form, house: e.target.value })} placeholder="বাড়ি" className={inputCls} />
          <select value={form.stance} onChange={(e) => setForm({ ...form, stance: e.target.value as VoterStance })} className={inputCls}>
            <option value="mine">আমার সমর্থক</option>
            <option value="thinking">ভাবছে</option>
            <option value="opponent">প্রতিপক্ষ</option>
            <option value="hard">কঠিন</option>
            <option value="away">এলাকায় নেই</option>
          </select>
          <input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="সাক্ষাতের নোট (ঐচ্ছিক)" className={inputCls} />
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
        {(['all', 'mine', 'thinking', 'opponent', 'hard', 'away'] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setFilterStance(s)}
            className={`rounded-full px-3.5 py-2 min-h-[40px] text-xs font-bold cursor-pointer border ${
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
              {(v.note || v.surveyedByName || v.surveyedAt) && (
                <p className="text-[11px] text-[#7A847D] mt-0.5">
                  {v.note ? `নোট: ${v.note}` : ''}
                  {v.surveyedByName ? `${v.note ? ' · ' : ''}কর্মী: ${v.surveyedByName}` : ''}
                  {v.surveyedAt ? ` · তারিখ: ${v.surveyedAt}` : ''}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(['mine', 'thinking', 'opponent', 'hard', 'away'] as VoterStance[]).map((st) => (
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
