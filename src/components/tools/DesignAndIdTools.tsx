import React, { useEffect, useState } from 'react';
import { Printer, Upload, CreditCard, Palette, AlertTriangle } from 'lucide-react';
import { BRAND_INFO, type WorkerCardRecord } from '../../types/app';
import { addWorkerCard, fetchMyCollection } from '../../lib/db';
import { toBengaliDigits } from '../../utils/electionMath';

const THEMES = [
  { id: 'emerald', label: 'সবুজ', primary: '#006A4E', banner: '#D32F2F', accent: '#F2A900' },
  { id: 'navy', label: 'নীল', primary: '#0F3D6E', banner: '#D32F2F', accent: '#F2A900' },
  { id: 'maroon', label: 'মেরুন', primary: '#7A1C1C', banner: '#006A4E', accent: '#F2A900' },
];

const inputCls =
  'w-full min-h-[44px] rounded-xl border border-[#DCE6DE] dark:border-[#214738] bg-[#FFFDF8] dark:bg-[#0B1F17] px-3.5 py-2 text-sm text-[#1A1A1A] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#006A4E]';

function compressImage(file: File, maxDim = 260): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function DesignMakerTool() {
  const [format, setFormat] = useState<'leaflet' | 'banner' | 'festoon' | 'facebook'>('facebook');
  const [previewTab, setPreviewTab] = useState<'poster' | 'custom'>('poster');
  const [themeId, setThemeId] = useState('emerald');
  const [name, setName] = useState('মোঃ আবু রায়হান');
  const [post, setPost] = useState('০৯ নং ওয়ার্ড সাধারণ সদস্য পদপ্রার্থী');
  const [union, setUnion] = useState('০২ নং পলাশবাড়ী ইউনিয়ন');
  const [symbol, setSymbol] = useState('ফুটবল');
  const [slogan, setSlogan] = useState('আপনার মূল্যবান ভোট দিয়ে উন্নয়ন ও সেবা করার সুযোগ দিন');
  const [promises, setPromises] = useState('পাকা রাস্তা নির্মাণ\nনিরাপদ পানি ও ড্রেনেজ\nস্বচ্ছ ভাতা ও মাদকমুক্ত সমাজ');
  const [photo, setPhoto] = useState<string>('/assets/aistudio/image_4715724c.png');

  const theme = THEMES.find((t) => t.id === themeId) ?? THEMES[0];
  const aspectCls =
    format === 'banner'
      ? 'aspect-[16/6]'
      : format === 'festoon'
        ? 'aspect-[2/5] max-w-[260px]'
        : format === 'leaflet'
          ? 'aspect-[3/4] max-w-[380px]'
          : 'aspect-square max-w-[420px]';

  return (
    <div className="space-y-6">
      <div className="no-print rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-2xl font-extrabold text-[#006A4E] dark:text-[#19C37D] flex items-center gap-2">
            <Palette className="w-6 h-6" /> ডিজাইন মেকার
          </h2>
          <button type="button" onClick={() => window.print()} className="rounded-full bg-[#006A4E] text-white font-bold px-5 py-2.5 min-h-[44px] inline-flex items-center gap-2 cursor-pointer">
            <Printer className="w-4 h-4" /> প্রিন্ট / PDF সংরক্ষণ
          </button>
        </div>
        <p className="text-xs rounded-xl bg-[#F2A900]/15 text-[#7A5500] dark:text-[#F5B82E] px-3 py-2 font-semibold">
          নোট: এবারের ইউপি নির্বাচনে পোস্টার নিষিদ্ধ বলে জানা গেছে — তাই পোস্টারের বদলে লিফলেট, ব্যানার, ফেস্টুন ও Facebook পোস্ট ডিজাইন ব্যবহার করুন। (উপজেলা নির্বাচন অফিস থেকে যাচাই করুন)
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="no-print lg:col-span-5 rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-3">
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'facebook', label: 'Facebook পোস্ট' },
              { id: 'leaflet', label: 'লিফলেট' },
              { id: 'banner', label: 'ব্যানার' },
              { id: 'festoon', label: 'ফেস্টুন' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFormat(f.id as typeof format)}
                className={`rounded-full px-3.5 py-2 text-xs font-bold cursor-pointer ${format === f.id ? 'bg-[#006A4E] text-white' : 'bg-[#E6F4EA] dark:bg-[#16372A]'}`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex gap-2">
            {THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setThemeId(t.id)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold border-2 cursor-pointer ${themeId === t.id ? 'border-[#1A1A1A] dark:border-white' : 'border-transparent'}`}
                style={{ backgroundColor: t.primary, color: '#fff' }}
              >
                {t.label}
              </button>
            ))}
          </div>

          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="প্রার্থীর নাম" className={inputCls} />
          <input value={post} onChange={(e) => setPost(e.target.value)} placeholder="পদ" className={inputCls} />
          <input value={union} onChange={(e) => setUnion(e.target.value)} placeholder="ইউনিয়ন / ওয়ার্ড" className={inputCls} />
          <input value={symbol} onChange={(e) => setSymbol(e.target.value)} placeholder="প্রতীক / মার্কা" className={inputCls} />
          <input value={slogan} onChange={(e) => setSlogan(e.target.value)} placeholder="স্লোগান" className={inputCls} />
          <textarea rows={3} value={promises} onChange={(e) => setPromises(e.target.value)} placeholder="প্রতিশ্রুতি (প্রতি লাইনে একটি)" className={inputCls} />

          <label className="inline-flex items-center gap-2 rounded-full bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D] font-bold px-4 py-2.5 text-sm cursor-pointer">
            <Upload className="w-4 h-4" /> প্রার্থীর ছবি আপলোড
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) setPhoto(await compressImage(f, 520));
              }}
            />
          </label>
        </div>

        {/* Live Design Preview */}
        <div className="lg:col-span-7 flex flex-col items-center gap-3 print-area">
          <div className="no-print inline-flex p-1 rounded-full bg-[#E6F4EA] dark:bg-[#16372A]">
            <button
              type="button"
              onClick={() => setPreviewTab('poster')}
              className={`rounded-full px-4 py-1.5 text-xs font-bold cursor-pointer ${previewTab === 'poster' ? 'bg-[#006A4E] text-white' : ''}`}
            >
              প্রার্থীর মূল পোস্টার
            </button>
            <button
              type="button"
              onClick={() => setPreviewTab('custom')}
              className={`rounded-full px-4 py-1.5 text-xs font-bold cursor-pointer ${previewTab === 'custom' ? 'bg-[#006A4E] text-white' : ''}`}
            >
              কাস্টম ডিজাইন
            </button>
          </div>

          {previewTab === 'poster' ? (
            <div className="w-full max-w-[440px] rounded-3xl bg-white border border-[#DCE6DE] p-3 shadow-xl">
              <img
                src="/assets/aistudio/image_4715724c.png"
                alt="মোঃ আবু রায়হান — মূল পোস্টার"
                className="w-full h-auto object-contain rounded-2xl"
              />
              <p className="text-[11px] text-center text-[#555555] mt-2">
                প্রচারে: ০৯ নং ওয়ার্ড এর সর্বস্তরের এলাকাবাসী · মুদ্রণে: পুনম প্রিন্টার্স, কালাইহাট, সেতাবগঞ্জ, দিনাজপুর
              </p>
            </div>
          ) : (
            <div
              className={`w-full ${aspectCls} rounded-3xl overflow-hidden shadow-xl flex flex-col justify-between text-white relative`}
              style={{ background: `linear-gradient(160deg, ${theme.primary}, #092018)` }}
            >
              <div className="p-4 sm:p-5 text-center" style={{ backgroundColor: theme.banner }}>
                <p className="text-xs sm:text-sm font-semibold opacity-95">{union} · {post}</p>
                <p className="text-sm sm:text-base font-extrabold mt-0.5">{slogan}</p>
              </div>

              <div className={`flex-1 flex ${format === 'banner' ? 'flex-row' : 'flex-col'} items-center justify-center gap-4 p-4 sm:p-6`}>
                <img
                  src={photo}
                  alt={name}
                  referrerPolicy="no-referrer"
                  className={`w-28 h-28 sm:w-36 sm:h-36 rounded-full border-4 shadow-lg shrink-0 ${
                    photo.includes('/assets/aistudio/') ? 'object-contain bg-white' : 'object-cover'
                  }`}
                  style={{ borderColor: theme.accent }}
                />
                <div className="text-center space-y-2 min-w-0">
                  <h3 className="text-2xl sm:text-3xl font-extrabold leading-tight">{name}</h3>
                  <div className="inline-block rounded-2xl px-4 py-1.5 text-[#1A1A1A] font-extrabold text-sm sm:text-base" style={{ backgroundColor: theme.accent }}>
                    মার্কা: {symbol}
                  </div>
                  <div className="space-y-1 text-xs sm:text-sm text-[#FFF8EC]/95 pt-1">
                    {promises.split('\n').filter(Boolean).slice(0, 3).map((line, i) => (
                      <p key={line}>{toBengaliDigits(i + 1)}. {line}</p>
                    ))}
                  </div>
                </div>
              </div>

              <div className="px-4 py-2 text-center text-[11px] bg-black/35">
                প্রচারে: ০৯ নং ওয়ার্ড এর সর্বস্তরের এলাকাবাসী · মুদ্রণে: পুনম প্রিন্টার্স · ডিজাইন: {BRAND_INFO.name} ({BRAND_INFO.phonePrimary})
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function WorkerIdCardTool({ ownerUid }: { ownerUid: string }) {
  const [cards, setCards] = useState<WorkerCardRecord[]>([]);
  const [candidateName, setCandidateName] = useState('মোঃ আবু রায়হান');
  const [unionName, setUnionName] = useState('০২ নং পলাশবাড়ী ইউনিয়ন');
  const [themeId, setThemeId] = useState('emerald');
  const [form, setForm] = useState({ name: '', role: 'ওয়ার্ড কর্মী', para: '', phone: '', bloodGroup: 'O+', photoUrl: '' });

  const load = async () => {
    setCards(await fetchMyCollection<WorkerCardRecord>('workers', ownerUid, 150));
  };

  useEffect(() => {
    load();
  }, [ownerUid]);

  const theme = THEMES.find((t) => t.id === themeId) ?? THEMES[0];

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.para.trim()) return;
    const autoId = `VM-${toBengaliDigits(cards.length + 101)}`;
    await addWorkerCard(ownerUid, { ...form, cardId: autoId });
    setForm({ name: '', role: 'ওয়ার্ড কর্মী', para: '', phone: '', bloodGroup: 'O+', photoUrl: '' });
    load();
  };

  return (
    <div className="space-y-6">
      <div className="no-print rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-2xl font-extrabold text-[#006A4E] dark:text-[#19C37D] flex items-center gap-2">
            <CreditCard className="w-6 h-6" /> কর্মী আইডি কার্ড
          </h2>
          <button type="button" onClick={() => window.print()} className="rounded-full bg-[#006A4E] text-white font-bold px-5 py-2.5 min-h-[44px] inline-flex items-center gap-2 cursor-pointer">
            <Printer className="w-4 h-4" /> কাটার লাইনসহ প্রিন্ট
          </button>
        </div>
        <p className="text-xs rounded-xl bg-[#F2A900]/15 text-[#7A5500] dark:text-[#F5B82E] px-3 py-2 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          একবার যোগ করলে নিজে ডিলিট করা যাবে না — ভুল হলে অ্যাডমিনকে জানান ({BRAND_INFO.phonePrimary})।
        </p>
      </div>

      <form onSubmit={handleAdd} className="no-print rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input value={candidateName} onChange={(e) => setCandidateName(e.target.value)} placeholder="প্রার্থীর নাম" className={inputCls} />
          <input value={unionName} onChange={(e) => setUnionName(e.target.value)} placeholder="ইউনিয়ন / ওয়ার্ড" className={inputCls} />
          <div className="flex gap-2 items-center">
            {THEMES.map((t) => (
              <button key={t.id} type="button" onClick={() => setThemeId(t.id)} className="rounded-full px-3 py-2 text-xs font-bold text-white cursor-pointer" style={{ backgroundColor: t.primary }}>
                {t.label}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#DCE6DE] dark:border-[#214738]">
          <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="কর্মীর নাম *" className={inputCls} />
          <input required value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} placeholder="দায়িত্ব *" className={inputCls} />
          <input required value={form.para} onChange={(e) => setForm({ ...form, para: e.target.value })} placeholder="পাড়া / এলাকা *" className={inputCls} />
          <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="মোবাইল নম্বর" className={`${inputCls} tabular-nums`} />
          <select value={form.bloodGroup} onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })} className={inputCls}>
            {['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'].map((b) => <option key={b} value={b}>{b}</option>)}
          </select>
          <label className="rounded-xl border border-[#DCE6DE] dark:border-[#214738] px-3 py-2 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer">
            <Upload className="w-4 h-4" /> ছবি ({form.photoUrl ? 'যুক্ত' : 'ঐচ্ছিক'})
            <input type="file" accept="image/*" className="hidden" onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) setForm({ ...form, photoUrl: await compressImage(f, 220) });
            }} />
          </label>
        </div>
        <button type="submit" className="rounded-full bg-[#006A4E] text-white font-bold px-6 py-2.5 min-h-[44px] cursor-pointer">
          কার্ড তৈরি করুন
        </button>
      </form>

      <div className="print-area grid grid-cols-1 md:grid-cols-2 gap-5">
        {cards.map((c) => (
          <div key={c.id} className="print-slip rounded-xl border-2 border-dashed border-slate-400 p-2 bg-white grid grid-cols-2 gap-2">
            {/* Front */}
            <div className="rounded-lg overflow-hidden text-white flex flex-col justify-between" style={{ backgroundColor: theme.primary }}>
              <div className="p-2 text-center text-[11px] font-bold" style={{ backgroundColor: theme.banner }}>
                নির্বাচনী কর্মী পরিচয়পত্র
              </div>
              <div className="p-2.5 text-center space-y-1">
                {c.photoUrl ? (
                  <img src={c.photoUrl} alt={c.name} className="w-14 h-14 mx-auto rounded-full object-cover border-2 border-[#F2A900]" />
                ) : (
                  <div className="w-14 h-14 mx-auto rounded-full bg-white/20 flex items-center justify-center text-lg font-extrabold">
                    {c.name.slice(0, 1)}
                  </div>
                )}
                <p className="text-sm font-extrabold leading-tight">{c.name}</p>
                <p className="text-[11px] text-[#F2A900] font-bold">{c.role}</p>
                <p className="text-[10px] opacity-90">{c.para}</p>
              </div>
              <div className="bg-black/30 px-2 py-1 text-[10px] flex justify-between tabular-nums">
                <span>{c.cardId}</span>
                <span>রক্ত: {c.bloodGroup}</span>
              </div>
            </div>

            {/* Back */}
            <div className="rounded-lg border border-slate-200 p-2.5 text-[#1A1A1A] flex flex-col justify-between text-[10px]">
              <div className="space-y-1">
                <p className="font-extrabold text-xs" style={{ color: theme.primary }}>{candidateName}</p>
                <p className="text-slate-600">{unionName}</p>
                <p className="pt-1 border-t border-slate-200 tabular-nums">মোবাইল: {c.phone || '—'}</p>
                <p>পাওয়া গেলে অনুগ্রহ করে নির্বাচনী অফিসে যোগাযোগ করুন।</p>
              </div>
              <div className="pt-2 border-t border-slate-200 text-center font-bold text-slate-700">
                প্রদানকারী: {BRAND_INFO.name}
              </div>
            </div>
          </div>
        ))}
        {cards.length === 0 && (
          <div className="md:col-span-2 rounded-3xl bg-white dark:bg-[#122B21] p-8 text-center text-[#555555] dark:text-[#B6C7BE] border border-[#DCE6DE] dark:border-[#214738]">
            এখনো কোনো কর্মী আইডি কার্ড তৈরি করা হয়নি।
          </div>
        )}
      </div>
    </div>
  );
}
