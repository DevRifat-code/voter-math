import { useState } from 'react';
import { BookOpen, Music, Play, Square, Printer, CheckCircle2, MessageCircle } from 'lucide-react';
import { BRAND_INFO } from '../../types/app';
import {
  CANDIDATE_CHECKLIST,
  CODE_OF_CONDUCT,
  FAQ_ITEMS,
  STRATEGY_DAYS,
  SYMBOL_LIST,
} from '../../data/guideData';
import {
  UP_ELECTION_MILESTONES,
  buildCampaignSongLines,
  getDhakaDaysRemaining,
  toBengaliDigits,
} from '../../utils/electionMath';
import { campaignAudio } from '../../utils/audioPlayer';

const inputCls =
  'w-full min-h-[44px] rounded-xl border border-[#DCE6DE] dark:border-[#214738] bg-[#FFFDF8] dark:bg-[#0B1F17] px-3.5 py-2 text-sm text-[#1A1A1A] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#006A4E]';

export function ElectionGuideTool() {
  const [postType, setPostType] = useState<'chairman' | 'member' | 'woman'>('member');
  const [age, setAge] = useState(28);
  const [isCitizen, setIsCitizen] = useState(true);
  const [isVoterHere, setIsVoterHere] = useState(true);
  const [checked, setChecked] = useState<Record<string, boolean>>({});

  const eligible = age >= 25 && isCitizen && isVoterHere;
  const depositEstimate = postType === 'chairman' ? 5000 : 1000;
  const expenseLimitEstimate = postType === 'chairman' ? 100000 : 25000;

  return (
    <div className="space-y-6">
      <div className="no-print rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-2xl font-extrabold text-[#006A4E] dark:text-[#19C37D] flex items-center gap-2">
            <BookOpen className="w-6 h-6" /> নির্বাচন তথ্য ও গাইড
          </h2>
          <p className="text-xs text-[#555555] dark:text-[#B6C7BE] mt-1">
            চূড়ান্ত তারিখ, ফি ও আচরণবিধি সর্বদা উপজেলা নির্বাচন অফিস থেকে যাচাই করুন।
          </p>
        </div>
        <button type="button" onClick={() => window.print()} className="rounded-full bg-[#006A4E] text-white font-bold px-5 py-2.5 min-h-[44px] inline-flex items-center gap-2 cursor-pointer">
          <Printer className="w-4 h-4" /> চেকলিস্ট প্রিন্ট
        </button>
      </div>

      {/* Live dates */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {UP_ELECTION_MILESTONES.map((m) => {
          const d = getDhakaDaysRemaining(m.isoDate);
          return (
            <div key={m.id} className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4">
              <p className="text-xs font-bold text-[#555555] dark:text-[#B6C7BE]">{m.label}</p>
              <p className="text-base font-extrabold mt-1 tabular-nums">{m.dateLabelBn}</p>
              <p className="text-xs font-bold text-[#D32F2F] dark:text-[#EF5350] mt-1 tabular-nums">
                {d > 0 ? `${toBengaliDigits(d)} দিন বাকি` : d === 0 ? 'আজই' : 'সম্পন্ন'}
              </p>
            </div>
          );
        })}
      </div>

      {/* Interactive Eligibility + Expense/Deposit Estimator */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-4">
          <h3 className="text-lg font-extrabold text-[#006A4E] dark:text-[#19C37D]">যোগ্যতা যাচাই (ইন্টারঅ্যাক্টিভ)</h3>
          <div className="space-y-3 text-sm">
            <label className="block font-semibold">
              আপনার বয়স (বছর)
              <input type="number" min={18} max={99} value={age} onChange={(e) => setAge(Number(e.target.value))} className={`${inputCls} mt-1 tabular-nums`} />
            </label>
            <label className="flex items-center gap-2 font-semibold cursor-pointer">
              <input type="checkbox" checked={isCitizen} onChange={(e) => setIsCitizen(e.target.checked)} className="w-5 h-5 accent-[#006A4E]" />
              আমি বাংলাদেশের নাগরিক
            </label>
            <label className="flex items-center gap-2 font-semibold cursor-pointer">
              <input type="checkbox" checked={isVoterHere} onChange={(e) => setIsVoterHere(e.target.checked)} className="w-5 h-5 accent-[#006A4E]" />
              আমি সংশ্লিষ্ট ইউনিয়ন/ওয়ার্ডের ভোটার
            </label>
            <div className={`rounded-2xl p-3.5 font-bold ${eligible ? 'bg-[#E6F4EA] text-[#006A4E]' : 'bg-[#D32F2F]/12 text-[#D32F2F]'}`}>
              {eligible
                ? 'প্রাথমিক শর্তে আপনি প্রার্থী হওয়ার যোগ্য। চূড়ান্ত যাচাই উপজেলা নির্বাচন অফিস থেকে করুন।'
                : 'বয়স কমপক্ষে ২৫ বছর, বাংলাদেশি নাগরিক ও সংশ্লিষ্ট এলাকার ভোটার হওয়া জরুরি।'}
            </div>
          </div>
        </div>

        <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-4">
          <h3 className="text-lg font-extrabold text-[#006A4E] dark:text-[#19C37D]">জামানত ও খরচের আনুমানিক হিসাব</h3>
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'member', label: 'মেম্বার' },
              { id: 'woman', label: 'নারী সদস্য' },
              { id: 'chairman', label: 'চেয়ারম্যান' },
            ].map((p) => (
              <button key={p.id} type="button" onClick={() => setPostType(p.id as typeof postType)} className={`rounded-full px-4 py-2 text-xs font-bold cursor-pointer ${postType === p.id ? 'bg-[#006A4E] text-white' : 'bg-[#E6F4EA] dark:bg-[#16372A]'}`}>
                {p.label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-[#FFF8EC] dark:bg-[#0B1F17] p-4">
              <p className="text-xs text-[#555555] dark:text-[#B6C7BE]">আনুমানিক জামানত</p>
              <p className="text-2xl font-extrabold tabular-nums mt-1">৳ {toBengaliDigits(depositEstimate)}</p>
            </div>
            <div className="rounded-2xl bg-[#FFF8EC] dark:bg-[#0B1F17] p-4">
              <p className="text-xs text-[#555555] dark:text-[#B6C7BE]">আনুমানিক খরচ সীমা</p>
              <p className="text-2xl font-extrabold tabular-nums mt-1">৳ {toBengaliDigits(expenseLimitEstimate)}</p>
            </div>
          </div>
          <p className="text-xs text-[#555555] dark:text-[#B6C7BE]">
            দ্রষ্টব্য: ভোটার সংখ্যা ও নির্বাচন কমিশনের সর্বশেষ প্রজ্ঞাপন অনুযায়ী জামানত ও খরচের সীমা পরিবর্তিত হতে পারে — উপজেলা নির্বাচন অফিস থেকে যাচাই করুন।
          </p>
        </div>
      </div>

      {/* Checklist (printable) */}
      <div className="print-area rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-3">
        <h3 className="text-lg font-extrabold text-[#006A4E] dark:text-[#19C37D]">প্রার্থীর প্রস্তুতি ও হলফনামা চেকলিস্ট</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {CANDIDATE_CHECKLIST.map((item) => (
            <label key={item} className="flex items-start gap-2.5 text-sm p-2.5 rounded-xl bg-[#FFF8EC] dark:bg-[#0B1F17] cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(checked[item])}
                onChange={() => setChecked((prev) => ({ ...prev, [item]: !prev[item] }))}
                className="w-5 h-5 mt-0.5 accent-[#006A4E] shrink-0"
              />
              <span>{item}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Code of Conduct */}
      <div className="rounded-3xl bg-[#E6F4EA] dark:bg-[#16372A] p-5 space-y-2.5">
        <h3 className="text-lg font-extrabold text-[#006A4E] dark:text-[#19C37D]">আচরণবিধি (মূল নিয়ম)</h3>
        <ul className="space-y-2 text-sm">
          {CODE_OF_CONDUCT.map((rule) => (
            <li key={rule} className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#006A4E] dark:text-[#19C37D] shrink-0 mt-1" />
              <span>{rule}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Symbols */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {SYMBOL_LIST.map((s) => (
          <div key={s.group} className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5">
            <h4 className="font-extrabold text-[#006A4E] dark:text-[#19C37D] mb-2">{s.group}</h4>
            <p className="text-sm leading-relaxed">{s.items.join(' · ')}</p>
          </div>
        ))}
      </div>

      {/* Day-by-day Strategy */}
      <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-3">
        <h3 className="text-lg font-extrabold text-[#006A4E] dark:text-[#19C37D]">জয়ের কৌশল (দিনভিত্তিক পরিকল্পনা)</h3>
        <div className="space-y-2.5">
          {STRATEGY_DAYS.map((st) => (
            <div key={st.day} className="rounded-2xl bg-[#FFF8EC] dark:bg-[#0B1F17] p-3.5">
              <p className="text-sm font-extrabold text-[#D32F2F] dark:text-[#EF5350]">{st.day} — {st.focus}</p>
              <p className="text-sm mt-0.5">{st.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* FAQ compact */}
      <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-2">
        <h3 className="text-lg font-extrabold text-[#006A4E] dark:text-[#19C37D]">প্রশ্নোত্তর</h3>
        {FAQ_ITEMS.slice(0, 4).map((f) => (
          <div key={f.q} className="pt-2 border-t border-[#DCE6DE]/60 dark:border-[#214738] first:border-t-0 first:pt-0">
            <p className="font-bold text-sm">{f.q}</p>
            <p className="text-xs text-[#555555] dark:text-[#B6C7BE] mt-0.5">{f.a}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CampaignSongStudio() {
  const [name, setName] = useState('মোঃ আবু রায়হান');
  const [symbol, setSymbol] = useState('ফুটবল');
  const [union, setUnion] = useState('০২ নং পলাশবাড়ী ইউনিয়ন');
  const [ward, setWard] = useState('০৯');
  const [post, setPost] = useState('সাধারণ সদস্য (মেম্বার)');
  const [slogan, setSlogan] = useState('আপনার মূল্যবান ভোট দিয়ে উন্নয়ন ও সেবা করার সুযোগ দিন');
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusMsg, setStatusMsg] = useState('ছেলে ও মেয়ে দুই কণ্ঠে বিটসহ শুনতে নিচের বাটনে চাপ দিন');

  const lines = buildCampaignSongLines({ name, symbol, union, ward, post, slogan });

  const handlePlay = async () => {
    if (playing) {
      campaignAudio.stopAll();
      setPlaying(false);
      setStatusMsg('গান বন্ধ করা হয়েছে');
      return;
    }
    setPlaying(true);
    setProgress(5);
    await campaignAudio.playVoiceWithBeat({
      voiceMode: 'duet',
      beatStyle: 'folk',
      lines,
      onStatus: (m) => setStatusMsg(m),
      onProgress: (p) => setProgress(p),
      onEnd: () => {
        setPlaying(false);
        setStatusMsg('গান শেষ হয়েছে — আবার শুনতে Play চাপুন');
      },
    });
  };

  const orderText = `আসসালামু আলাইকুম, আমি *ভোটের মাঠ* থেকে ছেলে-মেয়ে দুই কণ্ঠের প্রচার গান ও ভিডিও চাই।\nপ্রার্থী: ${name}\nপদ: ${post}\nমার্কা: ${symbol}\nইউনিয়ন: ${union}, ওয়ার্ড: ${ward}\nকথা:\n${lines.map((l) => `${l.speaker}: ${l.text}`).join('\n')}`;

  return (
    <div className="space-y-6">
      <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-2">
        <h2 className="text-2xl font-extrabold text-[#006A4E] dark:text-[#19C37D] flex items-center gap-2">
          <Music className="w-6 h-6" /> প্রচার গান স্টুডিও (দুই কণ্ঠে + বিট)
        </h2>
        <p className="text-sm text-[#555555] dark:text-[#B6C7BE]">
          নাম, মার্কা, ইউনিয়ন, ওয়ার্ড ও পদ দিন — সাথে সাথে ছেলে-মেয়ে দুই কণ্ঠে বিটসহ গানের ডেমো তৈরি ও শোনা যাবে।
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-3">
          <div>
            <label className="block text-xs font-bold text-[#006A4E] dark:text-[#19C37D] mb-1">প্রার্থীর নাম</label>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="প্রার্থীর নাম" className={inputCls} />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#006A4E] dark:text-[#19C37D] mb-1">মার্কা / প্রতীক</label>
            <input value={symbol} onChange={(e) => setSymbol(e.target.value)} placeholder="মার্কা / প্রতীক" className={inputCls} />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#006A4E] dark:text-[#19C37D] mb-1">ইউনিয়ন / পৌরসভা</label>
            <input value={union} onChange={(e) => setUnion(e.target.value)} placeholder="ইউনিয়ন / পৌরসভা" className={inputCls} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#006A4E] dark:text-[#19C37D] mb-1">ওয়ার্ড নম্বর</label>
              <input value={ward} onChange={(e) => setWard(e.target.value)} placeholder="ওয়ার্ড" className={inputCls} />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#006A4E] dark:text-[#19C37D] mb-1">পদ</label>
              <input value={post} onChange={(e) => setPost(e.target.value)} placeholder="পদ" className={inputCls} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-[#006A4E] dark:text-[#19C37D] mb-1">স্লোগান</label>
            <input value={slogan} onChange={(e) => setSlogan(e.target.value)} placeholder="স্লোগান" className={inputCls} />
          </div>
        </div>

        <div className="lg:col-span-7 rounded-3xl bg-[#0F291E] text-white p-6 space-y-4 shadow-lg">
          <div className="space-y-2.5">
            {lines.map((l, idx) => (
              <div key={idx} className="rounded-2xl bg-white/10 p-3.5">
                <p className={`text-xs font-extrabold ${l.gender === 'male' ? 'text-[#F2A900]' : 'text-[#19C37D]'}`}>
                  {l.speaker}
                </p>
                <p className="text-base font-medium mt-0.5">{l.text}</p>
              </div>
            ))}
          </div>

          <div className="space-y-2">
            <div className="flex justify-between text-xs text-[#B6C7BE]">
              <span>{statusMsg}</span>
              <span className="tabular-nums">{progress}%</span>
            </div>
            <div className="w-full h-2 rounded-full bg-white/15 overflow-hidden">
              <div className="h-full bg-[#F2A900] transition-all" style={{ width: `${progress}%` }} />
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handlePlay}
              className="rounded-full bg-[#F2A900] hover:bg-[#dca000] text-[#1A1A1A] font-extrabold px-6 py-3 min-h-[48px] inline-flex items-center gap-2 cursor-pointer"
            >
              {playing ? <Square className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {playing ? 'থামান' : 'বিটসহ গান শুনুন'}
            </button>
            <a
              href={`https://wa.me/${BRAND_INFO.whatsappNumber}?text=${encodeURIComponent(orderText)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full bg-[#19C37D] text-[#0B1F17] font-extrabold px-6 py-3 min-h-[48px] inline-flex items-center gap-2"
            >
              <MessageCircle className="w-4 h-4" />
              গান ও ভিডিও অর্ডার করুন
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
