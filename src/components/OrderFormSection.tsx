import React, { useEffect, useState } from 'react';
import { CheckCircle2, MessageCircle, Send } from 'lucide-react';
import { BRAND_INFO } from '../types/app';
import { buildWhatsAppOrderUrl, getCooldownRemainingSeconds, toBengaliDigits, validateOrderInput } from '../utils/electionMath';
import { submitVideoOrder } from '../lib/db';

const ORDER_SUBMIT_COOLDOWN_MS = 15_000;

interface Props {
  selectedSampleCode: string;
  selectedQuantity: string;
  currentUid?: string;
}

const POST_OPTIONS = ['চেয়ারম্যান', 'মেম্বার', 'সংরক্ষিত নারী সদস্য', 'মেয়র', 'কাউন্সিলর'];
const VIDEO_TYPES = [
  'পরিচিতি',
  'প্রতিশ্রুতি',
  'এলাকার সমস্যা',
  'তথ্য ও হিসাব',
  'থ্রিডি ম্যাপ',
  'নিজের ভিডিও এডিট',
  'বিশেষ দিবস / ঈদ শুভেচ্ছা',
  'প্রচার গান ভিডিও',
];
const QUANTITY_OPTIONS = ['১টি ভিডিও', '৩টি ভিডিও', '৫টি ভিডিও', '১০টি ভিডিও', 'আরও'];
const VOICE_OPTIONS = ['পুরুষ কণ্ঠ', 'নারী কণ্ঠ', 'এলাকার ভাষা', 'আপনারা ঠিক করুন'];
const NARRATION_OPTIONS = ['নিজের মুখে', 'অন্যের মুখে', 'দুই কণ্ঠে গান'];
const DURATION_OPTIONS = ['৩০–৪৫ সেকেন্ড', '১ মিনিট', '১.৫–২ মিনিট', 'আপনারা ঠিক করুন'];
const PHOTO_CHECKLIST = [
  'নিজের পরিষ্কার ছবি',
  'প্রতীকের ছবি',
  'এলাকার রাস্তা/সমস্যার ছবি',
  'সভা/মিছিলের ভিডিও',
];

export function OrderFormSection({ selectedSampleCode, selectedQuantity, currentUid }: Props) {
  const [candidateName, setCandidateName] = useState('');
  const [post, setPost] = useState('মেম্বার');
  const [union, setUnion] = useState('');
  const [ward, setWard] = useState('');
  const [upazila, setUpazila] = useState('');
  const [district, setDistrict] = useState('');
  const [hasSymbol, setHasSymbol] = useState('হ্যাঁ, পেয়েছি');
  const [symbolName, setSymbolName] = useState('');

  const [sampleCode, setSampleCode] = useState(selectedSampleCode);
  const [videoType, setVideoType] = useState('পরিচিতি');
  const [quantity, setQuantity] = useState(selectedQuantity || '৫টি ভিডিও');
  const [voiceType, setVoiceType] = useState('পুরুষ কণ্ঠ');
  const [narrationStyle, setNarrationStyle] = useState('অন্যের মুখে');
  const [duration, setDuration] = useState('১ মিনিট');

  const [messageFamily, setMessageFamily] = useState('');
  const [messageEducation, setMessageEducation] = useState('');
  const [messagePastWork, setMessagePastWork] = useState('');
  const [messageProblems, setMessageProblems] = useState('');
  const [messagePromises, setMessagePromises] = useState('');
  const [slogan, setSlogan] = useState('');

  const [photoChecklist, setPhotoChecklist] = useState<string[]>(['নিজের পরিষ্কার ছবি']);
  const [contactPhone, setContactPhone] = useState('');
  const [orderedBy, setOrderedBy] = useState('নিজে');

  const [submitting, setSubmitting] = useState(false);
  const [lastSubmitAt, setLastSubmitAt] = useState(0);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [submittedOrder, setSubmittedOrder] = useState<{ id: string; waUrl: string } | null>(null);

  useEffect(() => {
    if (!lastSubmitAt) return;
    const tick = () => setCooldownSec(getCooldownRemainingSeconds(lastSubmitAt, ORDER_SUBMIT_COOLDOWN_MS));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [lastSubmitAt]);

  useEffect(() => {
    if (selectedSampleCode) setSampleCode(selectedSampleCode);
  }, [selectedSampleCode]);

  useEffect(() => {
    if (selectedQuantity) setQuantity(selectedQuantity);
  }, [selectedQuantity]);

  const togglePhoto = (item: string) => {
    setPhotoChecklist((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    const remaining = getCooldownRemainingSeconds(lastSubmitAt, ORDER_SUBMIT_COOLDOWN_MS);
    if (remaining > 0) {
      setError(`অনুগ্রহ করে ${toBengaliDigits(remaining)} সেকেন্ড অপেক্ষা করে আবার অর্ডার জমা দিন।`);
      return;
    }

    const validationError = validateOrderInput({
      candidateName,
      post,
      union,
      ward,
      symbolName,
      contactPhone,
    });
    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    try {
      const orderPayload = {
        ownerUid: currentUid ?? '',
        candidateName: candidateName.trim(),
        post,
        union: union.trim(),
        ward: ward.trim(),
        upazila: upazila.trim(),
        district: district.trim(),
        hasSymbol,
        symbolName: symbolName.trim(),
        sampleCode: sampleCode.trim(),
        videoType,
        quantity,
        voiceType,
        narrationStyle,
        duration,
        messageFamily: messageFamily.trim(),
        messageEducation: messageEducation.trim(),
        messagePastWork: messagePastWork.trim(),
        messageProblems: messageProblems.trim(),
        messagePromises: messagePromises.trim(),
        slogan: slogan.trim(),
        photoChecklist,
        contactPhone: contactPhone.trim(),
        orderedBy,
      };

      const orderId = await submitVideoOrder(orderPayload);
      setLastSubmitAt(Date.now());
      const waUrl = buildWhatsAppOrderUrl(BRAND_INFO.whatsappNumber, orderPayload);
      setSubmittedOrder({ id: orderId, waUrl });
    } catch {
      setError('অর্ডার সংরক্ষণ করা যায়নি। অনুগ্রহ করে ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন অথবা সরাসরি WhatsApp করুন।');
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls =
    'w-full min-h-[48px] rounded-2xl border border-[#DCE6DE] dark:border-[#214738] bg-[#FFFDF8] dark:bg-[#0B1F17] px-4 py-2.5 text-base text-[#1A1A1A] dark:text-white placeholder:text-[#7A847D] focus:outline-none focus:ring-2 focus:ring-[#006A4E] dark:focus:ring-[#19C37D]';
  const labelCls = 'block text-sm font-bold text-[#1A1A1A] dark:text-[#E7F0EA] mb-1.5';

  const Chip = ({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) => (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full px-4 py-2 min-h-[44px] text-sm font-semibold transition active:scale-95 whitespace-nowrap cursor-pointer border ${
        active
          ? 'bg-[#006A4E] border-[#006A4E] text-white dark:bg-[#19C37D] dark:border-[#19C37D] dark:text-[#0B1F17]'
          : 'bg-[#FFFDF8] dark:bg-[#0B1F17] border-[#DCE6DE] dark:border-[#214738] text-[#1A1A1A] dark:text-[#E7F0EA] hover:border-[#006A4E]'
      }`}
    >
      {children}
    </button>
  );

  return (
    <section id="order" className="scroll-mt-24 py-12 md:py-16">
      <div className="max-w-3xl mx-auto">
        <div className="text-center mb-8">
          <p className="text-sm font-bold text-[#006A4E] dark:text-[#19C37D] mb-2">
            অ্যাকাউন্ট ছাড়াই সরাসরি অর্ডার
          </p>
          <h2 className="text-3xl md:text-4xl font-extrabold text-[#1A1A1A] dark:text-white">
            ভিডিও অর্ডার ফর্ম
          </h2>
          <p className="text-base text-[#555555] dark:text-[#B6C7BE] mt-2">
            ভুল বানান এড়াতে প্রার্থীর নাম, পদ, ইউনিয়ন ও মার্কা ঠিকভাবে লিখুন। ফর্ম জমা দিলেই WhatsApp মেসেজ তৈরি হয়ে যাবে।
          </p>
        </div>

        {submittedOrder ? (
          <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-8 text-center shadow-sm space-y-5">
            <div className="w-16 h-16 mx-auto rounded-full bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D] flex items-center justify-center">
              <CheckCircle2 className="w-9 h-9" />
            </div>
            <h3 className="text-2xl font-extrabold text-[#1A1A1A] dark:text-white">
              আপনার অর্ডার সফলভাবে জমা হয়েছে!
            </h3>
            <p className="text-sm text-[#555555] dark:text-[#B6C7BE]">
              অর্ডার নম্বর: <span className="font-bold tabular-nums text-[#006A4E] dark:text-[#19C37D]">{submittedOrder.id.slice(0, 14)}</span>
            </p>
            <p className="text-base text-[#1A1A1A] dark:text-[#E7F0EA]">
              এখন নিচের বাটনে চাপ দিয়ে তৈরি মেসেজসহ WhatsApp-এ আপনার ছবি ও ভয়েস মেসেজ পাঠিয়ে দিন।
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <a
                href={submittedOrder.waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-full bg-[#006A4E] hover:bg-[#00523C] text-white font-bold px-7 py-3.5 min-h-[52px] inline-flex items-center gap-2 transition"
              >
                <MessageCircle className="w-5 h-5" />
                WhatsApp-এ অর্ডার পাঠান
              </a>
              <button
                type="button"
                onClick={() => setSubmittedOrder(null)}
                className="rounded-full border border-[#DCE6DE] dark:border-[#214738] px-6 py-3 min-h-[48px] font-semibold text-[#1A1A1A] dark:text-white cursor-pointer"
              >
                আরেকটি অর্ডার করুন
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 sm:p-8 shadow-sm space-y-8"
          >
            {/* ক) প্রার্থীর তথ্য */}
            <div className="space-y-4">
              <h3 className="text-xl font-extrabold text-[#006A4E] dark:text-[#19C37D] border-b border-[#DCE6DE] dark:border-[#214738] pb-2">
                ১. প্রার্থীর তথ্য
              </h3>
              <div>
                <label htmlFor="ord-name" className={labelCls}>
                  প্রার্থীর নাম (ঠিক বানান) *
                </label>
                <input
                  id="ord-name"
                  required
                  value={candidateName}
                  onChange={(e) => setCandidateName(e.target.value)}
                  placeholder="যেমন: মোঃ রফিকুল ইসলাম"
                  className={inputCls}
                />
              </div>

              <div>
                <span className={labelCls}>পদ *</span>
                <div className="flex flex-wrap gap-2">
                  {POST_OPTIONS.map((p) => (
                    <Chip key={p} active={post === p} onClick={() => setPost(p)}>
                      {p}
                    </Chip>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="ord-union" className={labelCls}>
                    ইউনিয়ন / পৌরসভা *
                  </label>
                  <input
                    id="ord-union"
                    required
                    value={union}
                    onChange={(e) => setUnion(e.target.value)}
                    placeholder="যেমন: সেতাবগঞ্জ পৌরসভা"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="ord-ward" className={labelCls}>
                    ওয়ার্ড নম্বর
                  </label>
                  <input
                    id="ord-ward"
                    value={ward}
                    onChange={(e) => setWard(e.target.value)}
                    placeholder="যেমন: ৩ নম্বর ওয়ার্ড"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="ord-upazila" className={labelCls}>
                    উপজেলা
                  </label>
                  <input
                    id="ord-upazila"
                    value={upazila}
                    onChange={(e) => setUpazila(e.target.value)}
                    placeholder="যেমন: বোচাগঞ্জ"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="ord-district" className={labelCls}>
                    জেলা
                  </label>
                  <input
                    id="ord-district"
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    placeholder="যেমন: দিনাজপুর"
                    className={inputCls}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                <div>
                  <span className={labelCls}>প্রতীক পেয়েছেন কি না?</span>
                  <div className="flex flex-wrap gap-2">
                    {['হ্যাঁ, পেয়েছি', 'এখনো পাইনি'].map((s) => (
                      <Chip key={s} active={hasSymbol === s} onClick={() => setHasSymbol(s)}>
                        {s}
                      </Chip>
                    ))}
                  </div>
                </div>
                <div>
                  <label htmlFor="ord-symbol" className={labelCls}>
                    মার্কা / প্রতীকের নাম
                  </label>
                  <input
                    id="ord-symbol"
                    value={symbolName}
                    onChange={(e) => setSymbolName(e.target.value)}
                    placeholder="যেমন: ফুটবল / আনারস / কলম"
                    className={inputCls}
                  />
                </div>
              </div>
            </div>

            {/* খ) ভিডিও পছন্দ */}
            <div className="space-y-4">
              <h3 className="text-xl font-extrabold text-[#006A4E] dark:text-[#19C37D] border-b border-[#DCE6DE] dark:border-[#214738] pb-2">
                ২. ভিডিও পছন্দ
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="ord-sample" className={labelCls}>
                    পছন্দের নমুনা নম্বর
                  </label>
                  <input
                    id="ord-sample"
                    value={sampleCode}
                    onChange={(e) => setSampleCode(e.target.value)}
                    placeholder="যেমন: M-01, C-02"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="ord-type" className={labelCls}>
                    ভিডিও ধরন
                  </label>
                  <select
                    id="ord-type"
                    value={videoType}
                    onChange={(e) => setVideoType(e.target.value)}
                    className={inputCls}
                  >
                    {VIDEO_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <span className={labelCls}>পরিমাণ</span>
                <div className="flex flex-wrap gap-2">
                  {QUANTITY_OPTIONS.map((q) => (
                    <Chip key={q} active={quantity === q} onClick={() => setQuantity(q)}>
                      {q}
                    </Chip>
                  ))}
                </div>
              </div>

              <div>
                <span className={labelCls}>কণ্ঠের ধরন</span>
                <div className="flex flex-wrap gap-2">
                  {VOICE_OPTIONS.map((v) => (
                    <Chip key={v} active={voiceType === v} onClick={() => setVoiceType(v)}>
                      {v}
                    </Chip>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <span className={labelCls}>বর্ণনার ভঙ্গি</span>
                  <div className="flex flex-wrap gap-2">
                    {NARRATION_OPTIONS.map((n) => (
                      <Chip key={n} active={narrationStyle === n} onClick={() => setNarrationStyle(n)}>
                        {n}
                      </Chip>
                    ))}
                  </div>
                </div>
                <div>
                  <label htmlFor="ord-duration" className={labelCls}>
                    ভিডিওর সময়
                  </label>
                  <select
                    id="ord-duration"
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                    className={inputCls}
                  >
                    {DURATION_OPTIONS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* গ) বার্তা (ঐচ্ছিক) */}
            <div className="space-y-4">
              <h3 className="text-xl font-extrabold text-[#006A4E] dark:text-[#19C37D] border-b border-[#DCE6DE] dark:border-[#214738] pb-2">
                ৩. বার্তা ও এলাকার কথা (ঐচ্ছিক)
              </h3>
              <p className="text-sm rounded-2xl bg-[#E6F4EA] dark:bg-[#16372A] px-4 py-3 text-[#1A1A1A] dark:text-[#E7F0EA]">
                লিখতে না পারলে এগুলো ফাঁকা রেখে অর্ডার দিন — WhatsApp-এ ভয়েস মেসেজ পাঠালেই আমরা সুন্দর করে লিখে নেব।
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="ord-family" className={labelCls}>পরিবার পরিচিতি</label>
                  <input id="ord-family" value={messageFamily} onChange={(e) => setMessageFamily(e.target.value)} placeholder="পিতা/বংশ পরিচিতি" className={inputCls} />
                </div>
                <div>
                  <label htmlFor="ord-edu" className={labelCls}>শিক্ষা ও পেশা</label>
                  <input id="ord-edu" value={messageEducation} onChange={(e) => setMessageEducation(e.target.value)} placeholder="যেমন: সমাজসেবক / ব্যবসায়ী" className={inputCls} />
                </div>
              </div>
              <div>
                <label htmlFor="ord-past" className={labelCls}>আগের কাজ ও অবদান</label>
                <textarea id="ord-past" rows={2} value={messagePastWork} onChange={(e) => setMessagePastWork(e.target.value)} placeholder="এলাকার জন্য আগে যে কাজগুলো করেছেন" className={inputCls} />
              </div>
              <div>
                <label htmlFor="ord-prob" className={labelCls}>এলাকার প্রধান সমস্যা</label>
                <textarea id="ord-prob" rows={2} value={messageProblems} onChange={(e) => setMessageProblems(e.target.value)} placeholder="যেমন: কাঁচা রাস্তা, ড্রেন, জলাবদ্ধতা, সড়ক বাতি" className={inputCls} />
              </div>
              <div>
                <label htmlFor="ord-prom" className={labelCls}>আপনার প্রতিশ্রুতি</label>
                <textarea id="ord-prom" rows={2} value={messagePromises} onChange={(e) => setMessagePromises(e.target.value)} placeholder="নির্বাচিত হলে যা যা করবেন" className={inputCls} />
              </div>
              <div>
                <label htmlFor="ord-slogan" className={labelCls}>স্লোগান</label>
                <input id="ord-slogan" value={slogan} onChange={(e) => setSlogan(e.target.value)} placeholder="আপনার পছন্দের ছোট স্লোগান" className={inputCls} />
              </div>
            </div>

            {/* ঘ) ছবি checklist */}
            <div className="space-y-3">
              <h3 className="text-xl font-extrabold text-[#006A4E] dark:text-[#19C37D] border-b border-[#DCE6DE] dark:border-[#214738] pb-2">
                ৪. ছবি ও ফাইল চেকলিস্ট
              </h3>
              <p className="text-sm text-[#555555] dark:text-[#B6C7BE]">
                ভালো ছবি: দিনের আলোতে সামনে থেকে তোলা, ঝাপসা নয়, মুখ পরিষ্কার। অস্পষ্ট স্ক্রিনশট বা দূরের ছবি এড়িয়ে চলুন। ছবিগুলো অর্ডারের পর WhatsApp-এ পাঠাবেন।
              </p>
              <div className="flex flex-wrap gap-2">
                {PHOTO_CHECKLIST.map((item) => (
                  <Chip key={item} active={photoChecklist.includes(item)} onClick={() => togglePhoto(item)}>
                    {item}
                  </Chip>
                ))}
              </div>
            </div>

            {/* ঙ) যোগাযোগ */}
            <div className="space-y-4">
              <h3 className="text-xl font-extrabold text-[#006A4E] dark:text-[#19C37D] border-b border-[#DCE6DE] dark:border-[#214738] pb-2">
                ৫. যোগাযোগ
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="ord-phone" className={labelCls}>
                    মোবাইল / WhatsApp নম্বর *
                  </label>
                  <input
                    id="ord-phone"
                    required
                    type="tel"
                    inputMode="tel"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="017XXXXXXXX"
                    className={`${inputCls} tabular-nums`}
                  />
                </div>
                <div>
                  <span className={labelCls}>কে অর্ডার করছেন?</span>
                  <div className="flex flex-wrap gap-2">
                    {['নিজে', 'প্রার্থীর পক্ষে'].map((b) => (
                      <Chip key={b} active={orderedBy === b} onClick={() => setOrderedBy(b)}>
                        {b}
                      </Chip>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {error && (
              <div role="alert" className="rounded-2xl bg-[#D32F2F]/10 border border-[#D32F2F]/30 px-4 py-3 text-sm font-semibold text-[#D32F2F] dark:text-[#EF5350]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || cooldownSec > 0}
              className="w-full rounded-full bg-[#006A4E] hover:bg-[#00523C] dark:bg-[#19C37D] dark:hover:bg-[#12A368] text-white dark:text-[#0B1F17] font-extrabold text-lg py-4 min-h-[56px] inline-flex items-center justify-center gap-2 transition active:scale-[0.99] disabled:opacity-60 cursor-pointer"
            >
              <Send className="w-5 h-5" />
              {submitting
                ? 'জমা হচ্ছে...'
                : cooldownSec > 0
                  ? `অপেক্ষা করুন (${toBengaliDigits(cooldownSec)} সেকেন্ড)`
                  : 'অর্ডার জমা দিন ও WhatsApp খুলুন'}
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
