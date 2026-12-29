import React, { useEffect, useMemo, useState } from 'react';
import {
  Printer,
  ClipboardList,
  ShieldCheck,
  CalendarClock,
  AlertTriangle,
  Copy,
  MessageCircle,
  Check,
} from 'lucide-react';
import {
  BRAND_INFO,
  type LedgerRecord,
  type LedgerType,
  type PostStatus,
  type PromiseCategory,
  type PromiseRecord,
  type PromiseStatus,
  type ScheduledPostRecord,
} from '../../types/app';
import {
  addLedgerEntry,
  addPromise,
  addScheduledPost,
  fetchMyCollection,
  updatePromiseStatus,
  updateScheduledPostStatus,
} from '../../lib/db';
import { POST_TEMPLATES } from '../../data/guideData';
import { toBengaliDigits } from '../../utils/electionMath';

const inputCls =
  'w-full min-h-[44px] rounded-xl border border-[#DCE6DE] dark:border-[#214738] bg-[#FFFDF8] dark:bg-[#0B1F17] px-3.5 py-2 text-sm text-[#1A1A1A] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#006A4E]';

const PROMISE_CATS: Record<PromiseCategory, string> = {
  road: 'রাস্তা',
  drain: 'ড্রেন',
  water: 'পানি',
  education: 'শিক্ষা',
  health: 'স্বাস্থ্য',
  drug: 'মাদকবিরোধী',
  other: 'অন্যান্য',
};

const PROMISE_STATUS: Record<PromiseStatus, { label: string; cls: string }> = {
  given: { label: 'দেওয়া হয়েছে', cls: 'bg-[#006A4E]/15 text-[#006A4E] dark:text-[#19C37D]' },
  ongoing: { label: 'চলমান', cls: 'bg-[#F2A900]/20 text-[#8C6200] dark:text-[#F5B82E]' },
  pending: { label: 'বাদ আছে', cls: 'bg-[#D32F2F]/15 text-[#D32F2F] dark:text-[#EF5350]' },
  done: { label: 'সম্পন্ন', cls: 'bg-emerald-600 text-white' },
};

export function PromiseTrackerTool({ ownerUid }: { ownerUid: string }) {
  const [items, setItems] = useState<PromiseRecord[]>([]);
  const [filterCat, setFilterCat] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [form, setForm] = useState({
    title: '',
    para: '',
    location: '',
    audience: '',
    date: new Date().toISOString().slice(0, 10),
    category: 'road' as PromiseCategory,
    status: 'given' as PromiseStatus,
    note: '',
  });

  const load = async () => setItems(await fetchMyCollection<PromiseRecord>('promises', ownerUid, 200));
  useEffect(() => { load(); }, [ownerUid]);

  const paraSummary = useMemo(() => {
    const map = new Map<string, { para: string; total: number; pending: number; done: number }>();
    for (const p of items) {
      const k = p.para || 'অনির্ধারিত';
      const cur = map.get(k) ?? { para: k, total: 0, pending: 0, done: 0 };
      cur.total += 1;
      if (p.status === 'pending' || p.status === 'given') cur.pending += 1;
      if (p.status === 'done') cur.done += 1;
      map.set(k, cur);
    }
    return [...map.values()].sort((a, b) => b.pending - a.pending);
  }, [items]);

  const filtered = items.filter((p) => {
    if (filterCat !== 'all' && p.category !== filterCat) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return p.title.toLowerCase().includes(q) || p.para.toLowerCase().includes(q);
    }
    return true;
  });

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.para.trim()) return;
    await addPromise(ownerUid, form);
    setForm({ ...form, title: '', location: '', audience: '', note: '' });
    load();
  };

  const changeStatus = async (id: string, status: PromiseStatus) => {
    setItems((prev) => prev.map((x) => (x.id === id ? { ...x, status } : x)));
    await updatePromiseStatus(id, status);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-3">
        <h2 className="text-2xl font-extrabold text-[#006A4E] dark:text-[#19C37D] flex items-center gap-2">
          <ShieldCheck className="w-6 h-6" /> প্রতিশ্রুতি ট্র্যাকার (এলাকাভিত্তিক)
        </h2>
        <p className="text-xs rounded-xl bg-[#F2A900]/15 text-[#7A5500] dark:text-[#F5B82E] px-3 py-2 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          একবার যোগ করলে নিজে ডিলিট করা যাবে না — শুধু অবস্থা বদলানো যাবে। ভুল হলে অ্যাডমিনকে জানান ({BRAND_INFO.phonePrimary})।
        </p>
      </div>

      {/* Para summary sorted by pending first */}
      {paraSummary.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {paraSummary.map((s) => (
            <div key={s.para} className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4">
              <p className="font-bold text-sm truncate">{s.para}</p>
              <p className="text-xs text-[#D32F2F] dark:text-[#EF5350] font-bold mt-1 tabular-nums">
                বাকি/বাদ আছে: {toBengaliDigits(s.pending)}
              </p>
              <p className="text-xs text-[#555555] dark:text-[#B6C7BE] tabular-nums">
                মোট {toBengaliDigits(s.total)} · সম্পন্ন {toBengaliDigits(s.done)}
              </p>
            </div>
          ))}
        </div>
      )}

      <form onSubmit={handleAdd} className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-3">
        <h3 className="font-bold text-lg">নতুন প্রতিশ্রুতি যোগ</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="প্রতিশ্রুতির বিবরণ *" className={inputCls} />
          <input required value={form.para} onChange={(e) => setForm({ ...form, para: e.target.value })} placeholder="পাড়া / এলাকা *" className={inputCls} />
          <input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="রাস্তা / নির্দিষ্ট স্থান" className={inputCls} />
          <input value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value })} placeholder="কাকে / কোন বৈঠকে" className={inputCls} />
          <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as PromiseCategory })} className={inputCls}>
            {Object.entries(PROMISE_CATS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className={inputCls} />
        </div>
        <button type="submit" className="rounded-full bg-[#006A4E] text-white font-bold px-6 py-2.5 min-h-[44px] cursor-pointer">
          প্রতিশ্রুতি সংরক্ষণ করুন
        </button>
      </form>

      <div className="flex flex-wrap gap-2">
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="খুঁজুন..." className={`${inputCls} max-w-xs`} />
        <select value={filterCat} onChange={(e) => setFilterCat(e.target.value)} className={`${inputCls} max-w-[160px]`}>
          <option value="all">সব খাত</option>
          {Object.entries(PROMISE_CATS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>

      <div className="space-y-3">
        {filtered.map((p) => (
          <div key={p.id} className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="font-bold text-base">{p.title}</p>
              <p className="text-xs text-[#555555] dark:text-[#B6C7BE] mt-0.5">
                {p.para} {p.location ? `· ${p.location}` : ''} · {PROMISE_CATS[p.category]} {p.date ? `· ${p.date}` : ''}
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(PROMISE_STATUS) as PromiseStatus[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => changeStatus(p.id, st)}
                  className={`rounded-full px-3 py-1.5 text-xs font-bold cursor-pointer ${
                    p.status === st ? PROMISE_STATUS[st].cls : 'bg-black/5 dark:bg-white/5 text-[#555555] dark:text-[#B6C7BE]'
                  }`}
                >
                  {PROMISE_STATUS[st].label}
                </button>
              ))}
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <p className="rounded-2xl bg-white dark:bg-[#122B21] p-8 text-center text-[#555555] dark:text-[#B6C7BE] border border-[#DCE6DE] dark:border-[#214738]">
            কোনো প্রতিশ্রুতি নেই।
          </p>
        )}
      </div>
    </div>
  );
}

const LEDGER_TABS: Array<{ id: LedgerType; label: string; titleHint: string; subHint: string; showAmount?: boolean }> = [
  { id: 'agent', label: 'এজেন্ট তালিকা', titleHint: 'এজেন্টের নাম', subHint: 'বুথ / কেন্দ্র' },
  { id: 'worker', label: 'কর্মী তালিকা', titleHint: 'কর্মীর নাম', subHint: 'দায়িত্ব' },
  { id: 'booth', label: 'বুথের খাতা', titleHint: 'বুথ / কেন্দ্রের নাম', subHint: 'মোট ভোটার / দায়িত্বপ্রাপ্ত' },
  { id: 'meeting', label: 'উঠান বৈঠকের খাতা', titleHint: 'বৈঠকের স্থান', subHint: 'প্রধান আলোচনা / উপস্থিতি' },
  { id: 'expense', label: 'খরচের খাতা', titleHint: 'খরচের বিবরণ', subHint: 'খাত (চা/মাইক/যাতায়াত)', showAmount: true },
  { id: 'promise', label: 'প্রতিশ্রুতির খাতা', titleHint: 'প্রতিশ্রুতির সংক্ষিপ্ত বিবরণ', subHint: 'অবস্থা / নোট' },
];

export function SixLedgersTool({ ownerUid }: { ownerUid: string }) {
  const [tab, setTab] = useState<LedgerType>('agent');
  const [items, setItems] = useState<LedgerRecord[]>([]);
  const [form, setForm] = useState({ title: '', subtitle: '', phone: '', para: '', amount: '', date: new Date().toISOString().slice(0, 10), note: '' });

  const load = async () => setItems(await fetchMyCollection<LedgerRecord>('ledgers', ownerUid, 300));
  useEffect(() => { load(); }, [ownerUid]);

  const tabMeta = LEDGER_TABS.find((t) => t.id === tab)!;
  const visible = items.filter((i) => i.type === tab);
  const expenseTotal = items.filter((i) => i.type === 'expense').reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    await addLedgerEntry(ownerUid, {
      type: tab,
      title: form.title,
      subtitle: form.subtitle,
      phone: form.phone,
      para: form.para,
      amount: form.amount ? Number(form.amount) : 0,
      date: form.date,
      note: form.note,
    });
    setForm({ ...form, title: '', subtitle: '', phone: '', amount: '', note: '' });
    load();
  };

  return (
    <div className="space-y-5">
      <div className="no-print rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-2xl font-extrabold text-[#006A4E] dark:text-[#19C37D] flex items-center gap-2">
            <ClipboardList className="w-6 h-6" /> প্রচার খাতা (৬টি)
          </h2>
          <button type="button" onClick={() => window.print()} className="rounded-full bg-[#006A4E] text-white font-bold px-5 py-2.5 min-h-[44px] inline-flex items-center gap-2 cursor-pointer">
            <Printer className="w-4 h-4" /> প্রিন্ট করুন
          </button>
        </div>
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
          {LEDGER_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-full px-4 py-2 min-h-[40px] text-sm font-bold whitespace-nowrap cursor-pointer ${
                tab === t.id ? 'bg-[#006A4E] text-white' : 'bg-[#E6F4EA] dark:bg-[#16372A]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {tab === 'expense' && (
          <div className="rounded-2xl bg-[#E6F4EA] dark:bg-[#16372A] px-4 py-3 text-lg font-extrabold text-[#006A4E] dark:text-[#19C37D] tabular-nums">
            মোট খরচ: ৳ {toBengaliDigits(expenseTotal.toLocaleString('en-US'))}
          </div>
        )}
      </div>

      <form onSubmit={handleAdd} className="no-print rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder={`${tabMeta.titleHint} *`} className={inputCls} />
          <input value={form.subtitle} onChange={(e) => setForm({ ...form, subtitle: e.target.value })} placeholder={tabMeta.subHint} className={inputCls} />
          <input value={form.para} onChange={(e) => setForm({ ...form, para: e.target.value })} placeholder="পাড়া / ওয়ার্ড" className={inputCls} />
          <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="মোবাইল নম্বর" className={`${inputCls} tabular-nums`} />
          {tabMeta.showAmount && (
            <input type="number" min={0} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="টাকার পরিমাণ *" className={`${inputCls} tabular-nums`} />
          )}
          <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className={inputCls} />
        </div>
        <button type="submit" className="rounded-full bg-[#006A4E] text-white font-bold px-6 py-2.5 min-h-[44px] cursor-pointer">
          খাতায় যোগ করুন
        </button>
      </form>

      <div className="print-area rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D]">
            <tr>
              <th className="p-3.5 font-bold">বিবরণ</th>
              <th className="p-3.5 font-bold">পাড়া/ওয়ার্ড</th>
              <th className="p-3.5 font-bold">মোবাইল</th>
              {tabMeta.showAmount && <th className="p-3.5 font-bold text-right">টাকা</th>}
              <th className="p-3.5 font-bold">তারিখ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#DCE6DE]/60 dark:divide-[#214738]">
            {visible.map((row) => (
              <tr key={row.id}>
                <td className="p-3.5">
                  <p className="font-bold">{row.title}</p>
                  {row.subtitle && <p className="text-xs text-[#555555] dark:text-[#B6C7BE]">{row.subtitle}</p>}
                </td>
                <td className="p-3.5">{row.para || '—'}</td>
                <td className="p-3.5 tabular-nums">{row.phone || '—'}</td>
                {tabMeta.showAmount && <td className="p-3.5 text-right font-bold tabular-nums">৳ {toBengaliDigits(row.amount || 0)}</td>}
                <td className="p-3.5 tabular-nums">{row.date || '—'}</td>
              </tr>
            ))}
            {visible.length === 0 && (
              <tr>
                <td colSpan={tabMeta.showAmount ? 5 : 4} className="p-8 text-center text-[#555555] dark:text-[#B6C7BE]">
                  এই খাতায় এখনো কোনো এন্ট্রি নেই।
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const POST_STATUS_META: Record<PostStatus, { label: string; cls: string }> = {
  draft: { label: 'খসড়া', cls: 'bg-slate-200 text-slate-800' },
  pending: { label: 'অনুমোদনের অপেক্ষায়', cls: 'bg-[#F2A900]/20 text-[#8C6200] dark:text-[#F5B82E]' },
  approved: { label: 'অনুমোদিত', cls: 'bg-[#006A4E]/15 text-[#006A4E] dark:text-[#19C37D]' },
  due: { label: 'পোস্টের সময় হয়েছে', cls: 'bg-[#D32F2F] text-white' },
  posted: { label: 'পোস্ট হয়েছে', cls: 'bg-emerald-600 text-white' },
  cancelled: { label: 'বাতিল', cls: 'bg-slate-300 text-slate-700' },
};

export function PostSchedulerTool({
  ownerUid,
  ownerName,
  canApprove = false,
}: {
  ownerUid: string;
  ownerName: string;
  canApprove?: boolean;
}) {
  const [posts, setPosts] = useState<ScheduledPostRecord[]>([]);
  const [platform, setPlatform] = useState<'facebook' | 'whatsapp' | 'both'>('both');
  const [templateType, setTemplateType] = useState('পরিচিতি');
  const [content, setContent] = useState(POST_TEMPLATES[0].body);
  const [scheduledFor, setScheduledFor] = useState(new Date(Date.now() + 3600000).toISOString().slice(0, 16));
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const load = async () => setPosts(await fetchMyCollection<ScheduledPostRecord>('scheduledPosts', ownerUid, 150));
  useEffect(() => { load(); }, [ownerUid]);

  const handleSubmit = async (status: 'draft' | 'pending') => {
    if (!content.trim()) return;
    await addScheduledPost(ownerUid, ownerName, {
      platform,
      templateType,
      content,
      scheduledFor,
      status,
    });
    load();
  };

  const handleCopy = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 2000);
  };

  const markPosted = async (id: string) => {
    await updateScheduledPostStatus(id, 'posted');
    load();
  };

  const handleModerate = async (id: string, nextStatus: 'approved' | 'cancelled') => {
    await updateScheduledPostStatus(id, nextStatus, nextStatus === 'approved' ? 'প্রার্থী অ্যাডমিন কর্তৃক অনুমোদিত' : 'বাতিল করা হয়েছে');
    load();
  };

  return (
    <div className="space-y-6">
      <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-2">
        <h2 className="text-2xl font-extrabold text-[#006A4E] dark:text-[#19C37D] flex items-center gap-2">
          <CalendarClock className="w-6 h-6" /> পোস্ট শিডিউল (অনুমোদনভিত্তিক)
        </h2>
        <p className="text-sm text-[#555555] dark:text-[#B6C7BE]">
          অ্যাডমিনের অনুমোদন ছাড়া কোনো পোস্ট চালু হবে না। সময় হলে অ্যাপ মনে করিয়ে দেবে — এক চাপে WhatsApp-এ শেয়ার বা Facebook-এর জন্য লেখা কপি করে পেস্ট করতে পারবেন (অটো-পোস্ট নয়)।
        </p>
      </div>

      <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-4">
        <div className="flex flex-wrap gap-2">
          {POST_TEMPLATES.map((t) => (
            <button
              key={t.type}
              type="button"
              onClick={() => {
                setTemplateType(t.type);
                setContent(t.body);
              }}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold cursor-pointer ${templateType === t.type ? 'bg-[#006A4E] text-white' : 'bg-[#E6F4EA] dark:bg-[#16372A]'}`}
            >
              {t.title}
            </button>
          ))}
        </div>

        <textarea rows={5} value={content} onChange={(e) => setContent(e.target.value)} className={inputCls} />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <select value={platform} onChange={(e) => setPlatform(e.target.value as typeof platform)} className={inputCls}>
            <option value="both">Facebook ও WhatsApp</option>
            <option value="whatsapp">শুধু WhatsApp</option>
            <option value="facebook">শুধু Facebook</option>
          </select>
          <input type="datetime-local" value={scheduledFor} onChange={(e) => setScheduledFor(e.target.value)} className={inputCls} />
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => handleSubmit('pending')} className="rounded-full bg-[#006A4E] text-white font-bold px-6 py-2.5 min-h-[44px] cursor-pointer">
            অনুমোদনের জন্য পাঠান
          </button>
          <button type="button" onClick={() => handleSubmit('draft')} className="rounded-full border border-[#DCE6DE] dark:border-[#214738] font-semibold px-5 py-2.5 min-h-[44px] cursor-pointer">
            খসড়া রাখুন
          </button>
        </div>
      </div>

      <div className="space-y-3">
        {posts.map((p) => {
          const isApproved = p.status === 'approved' || p.status === 'due';
          const isTime = new Date(p.scheduledFor).getTime() <= Date.now();
          return (
            <div key={p.id} className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#555555] dark:text-[#B6C7BE] tabular-nums">
                  {p.scheduledFor.replace('T', ' ')} · {p.platform}
                </span>
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${isApproved && isTime ? POST_STATUS_META.due.cls : POST_STATUS_META[p.status].cls}`}>
                  {isApproved && isTime ? POST_STATUS_META.due.label : POST_STATUS_META[p.status].label}
                </span>
              </div>
              <p className="text-sm whitespace-pre-wrap">{p.content}</p>
              {p.adminNote && <p className="text-xs text-[#D32F2F] dark:text-[#EF5350]">অ্যাডমিন নোট: {p.adminNote}</p>}
              {canApprove && (p.status === 'pending' || p.status === 'draft') && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleModerate(p.id, 'approved')}
                    className="rounded-full bg-[#006A4E] text-white text-xs font-bold px-4 py-2 cursor-pointer"
                  >
                    অনুমোদন দিন
                  </button>
                  <button
                    type="button"
                    onClick={() => handleModerate(p.id, 'cancelled')}
                    className="rounded-full bg-[#D32F2F]/12 text-[#D32F2F] text-xs font-bold px-4 py-2 cursor-pointer"
                  >
                    বাতিল করুন
                  </button>
                </div>
              )}
              {isApproved && (
                <div className="flex flex-wrap gap-2">
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(p.content)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-full bg-[#006A4E] text-white text-xs font-bold px-4 py-2 inline-flex items-center gap-1.5"
                  >
                    <MessageCircle className="w-3.5 h-3.5" /> WhatsApp শেয়ার
                  </a>
                  <button
                    type="button"
                    onClick={() => handleCopy(p.id, p.content)}
                    className="rounded-full bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D] text-xs font-bold px-4 py-2 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedId === p.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedId === p.id ? 'কপি হয়েছে' : 'Facebook-এর জন্য কপি'}
                  </button>
                  <button
                    type="button"
                    onClick={() => markPosted(p.id)}
                    className="rounded-full border border-[#006A4E] text-[#006A4E] dark:text-[#19C37D] text-xs font-bold px-4 py-2 cursor-pointer"
                  >
                    পোস্ট হয়েছে চিহ্ন দিন
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
