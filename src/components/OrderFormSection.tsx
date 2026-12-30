import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, MessageCircle, Send } from 'lucide-react';
import { BRAND_INFO } from '../types/app';
import {
  buildWhatsAppOrderUrl,
  getCooldownRemainingSeconds,
  validateOrderInput,
} from '../utils/electionMath';
import { submitVideoOrder } from '../lib/db';
import { EASE_CIVIC, Reveal } from './MotionPrimitives';
import { useLanguage } from '../lib/i18n';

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

const OPTION_LABELS_EN: Record<string, string> = {
  'চেয়ারম্যান': 'Chairman',
  'মেম্বার': 'Member',
  'সংরক্ষিত নারী সদস্য': 'Reserved Woman Member',
  'মেয়র': 'Mayor',
  'কাউন্সিলর': 'Councillor',
  'পরিচিতি': 'Introduction',
  'প্রতিশ্রুতি': 'Promises',
  'এলাকার সমস্যা': 'Local Issues',
  'তথ্য ও হিসাব': 'Info & Data',
  'থ্রিডি ম্যাপ': '3D Map',
  'নিজের ভিডিও এডিট': 'Edit My Video',
  'বিশেষ দিবস / ঈদ শুভেচ্ছা': 'Special Day / Eid Greeting',
  'প্রচার গান ভিডিও': 'Campaign Song Video',
  '১টি ভিডিও': '1 Video',
  '৩টি ভিডিও': '3 Videos',
  '৫টি ভিডিও': '5 Videos',
  '১০টি ভিডিও': '10 Videos',
  'আরও': 'More',
  'পুরুষ কণ্ঠ': 'Male Voice',
  'নারী কণ্ঠ': 'Female Voice',
  'এলাকার ভাষা': 'Local Dialect',
  'আপনারা ঠিক করুন': 'You Decide',
  'নিজের মুখে': 'Own Voice',
  'অন্যের মুখে': 'Narrator Voice',
  'দুই কণ্ঠে গান': 'Duet Song',
  '৩০–৪৫ সেকেন্ড': '30–45 sec',
  '১ মিনিট': '1 min',
  '১.৫–২ মিনিট': '1.5–2 min',
  'নিজের পরিষ্কার ছবি': 'Clear Personal Photo',
  'প্রতীকের ছবি': 'Symbol Image',
  'এলাকার রাস্তা/সমস্যার ছবি': 'Road / Issue Photos',
  'সভা/মিছিলের ভিডিও': 'Rally / Event Video',
  'হ্যাঁ, পেয়েছি': 'Yes, received',
  'এখনো পাইনি': 'Not yet',
  'নিজে': 'Myself',
  'প্রার্থীর পক্ষে': 'On behalf of candidate',
};

export function OrderFormSection({ selectedSampleCode, selectedQuantity, currentUid }: Props) {
  const { t, n } = useLanguage();
  const lbl = (val: string) => t(val, OPTION_LABELS_EN[val] || val);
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
      setError(
        t(
          `অনুগ্রহ করে ${n(remaining)} সেকেন্ড অপেক্ষা করে আবার অর্ডার জমা দিন।`,
          `Please wait ${remaining} seconds before submitting another order.`,
        ),
      );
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
      setError(
        t(
          'অর্ডার সংরক্ষণ করা যায়নি। অনুগ্রহ করে ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন অথবা সরাসরি WhatsApp করুন।',
          'Could not save the order. Check your internet connection and try again, or message us on WhatsApp.',
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls =
    'w-full min-h-[46px] rounded-xl border border-[#E0E7E2] dark:border-[#1D3B2E] bg-[#FAF8F4] dark:bg-[#0B1B15] px-3.5 py-2.5 text-sm sm:text-base text-[#132019] dark:text-[#EFF5F1] placeholder:text-[#51665A]/65 dark:placeholder:text-[#9CB5A8]/60 focus:outline-none focus:ring-2 focus:ring-[#006A4E]/35 dark:focus:ring-[#18C37D]/35 transition';
  const labelCls = 'block text-xs sm:text-sm font-bold text-[#132019] dark:text-[#E7F0EA] mb-1.5';

  const Chip = ({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) => (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-xl px-3.5 py-2 min-h-[40px] text-xs sm:text-sm font-bold transition active:scale-95 whitespace-nowrap cursor-pointer border ${
        active
          ? 'bg-[#006A4E] border-[#006A4E] text-white dark:bg-[#18C37D] dark:border-[#18C37D] dark:text-[#081711]'
          : 'bg-[#FAF8F4] dark:bg-[#0B1B15] border-[#E0E7E2] dark:border-[#1D3B2E] text-[#51665A] dark:text-[#9CB5A8] hover:border-[#006A4E]/45 hover:text-[#132019] dark:hover:text-[#EFF5F1]'
      }`}
    >
      {children}
    </button>
  );

  return (
    <section id="order" className="scroll-mt-24 py-6">
      <div className="max-w-3xl mx-auto">
        <Reveal className="text-center mb-8 space-y-1.5">
          <p className="text-xs font-bold text-[#006A4E] dark:text-[#18C37D]">
            {t('অ্যাকাউন্ট ছাড়াই সরাসরি অর্ডার', 'Order directly without an account')}
          </p>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#132019] dark:text-[#EFF5F1]">
            {t('ভিডিও অর্ডার ফর্ম', 'Video Order Form')}
          </h2>
          <p className="text-sm text-[#51665A] dark:text-[#9CB5A8] max-w-xl mx-auto">
            {t(
              'প্রার্থীর নাম, পদ, ইউনিয়ন ও মার্কা ঠিকভাবে লিখুন। জমা দিলেই প্রস্তুত WhatsApp বার্তা তৈরি হয়ে যাবে।',
              'Enter the candidate name, post, union, and symbol accurately. Submitting generates a ready WhatsApp order message.',
            )}
          </p>
        </Reveal>

        {submittedOrder ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.3, ease: EASE_CIVIC }}
            className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-8 text-center space-y-5"
          >
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[#E8F4EE] dark:bg-[#16372A] text-[#006A4E] dark:text-[#18C37D] flex items-center justify-center">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <h3 className="text-2xl font-extrabold text-[#132019] dark:text-[#EFF5F1]">
              {t('আপনার অর্ডার সফলভাবে জমা হয়েছে!', 'Your order has been submitted!')}
            </h3>
            <p className="text-sm text-[#51665A] dark:text-[#9CB5A8]">
              {t('অর্ডার নম্বর:', 'Order ID:')}{' '}
              <span className="font-bold font-mono tabular-nums text-[#006A4E] dark:text-[#18C37D]">
                {submittedOrder.id.slice(0, 14)}
              </span>
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <a
                href={submittedOrder.waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-xl bg-[#006A4E] hover:bg-[#00513B] text-white font-bold px-6 py-3 min-h-[48px] inline-flex items-center gap-2 text-sm transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                {t('WhatsApp-এ অর্ডার পাঠান', 'Send Order on WhatsApp')}
              </a>
              <button
                type="button"
                onClick={() => setSubmittedOrder(null)}
                className="rounded-xl border border-[#E0E7E2] dark:border-[#1D3B2E] px-5 py-3 min-h-[48px] text-sm font-bold cursor-pointer hover:bg-[#F2F5F2] dark:hover:bg-[#142F25] transition-colors"
              >
                {t('আরেকটি অর্ডার করুন', 'Place Another Order')}
              </button>
            </div>
          </motion.div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-5 sm:p-8 space-y-8"
          >
            <div className="space-y-4">
              <h3 className="text-lg font-extrabold text-[#006A4E] dark:text-[#18C37D] border-b border-[#E0E7E2] dark:border-[#1D3B2E] pb-2">
                {t('১. প্রার্থীর তথ্য', '1. Candidate Details')}
              </h3>
              <div>
                <label htmlFor="ord-name" className={labelCls}>
                  {t('প্রার্থীর নাম (ঠিক বানান) *', 'Candidate Name (exact spelling) *')}
                </label>
                <input id="ord-name" required value={candidateName} onChange={(e) => setCandidateName(e.target.value)} placeholder={t('যেমন: মোঃ রফিকুল ইসলাম', 'e.g., Md. Rafiqul Islam')} className={inputCls} />
              </div>
              <div>
                <span className={labelCls}>{t('পদ *', 'Post *')}</span>
                <div className="flex flex-wrap gap-2">
                  {POST_OPTIONS.map((p) => (
                    <Chip key={p} active={post === p} onClick={() => setPost(p)}>{lbl(p)}</Chip>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="ord-union" className={labelCls}>{t('ইউনিয়ন / পৌরসভা *', 'Union / Municipality *')}</label>
                  <input id="ord-union" required value={union} onChange={(e) => setUnion(e.target.value)} placeholder={t('যেমন: সেতাবগঞ্জ পৌরসভা', 'e.g., Setabganj Municipality')} className={inputCls} />
                </div>
                <div>
                  <label htmlFor="ord-ward" className={labelCls}>{t('ওয়ার্ড নম্বর', 'Ward Number')}</label>
                  <input id="ord-ward" value={ward} onChange={(e) => setWard(e.target.value)} placeholder={t('যেমন: ৩ নম্বর ওয়ার্ড', 'e.g., Ward 3')} className={inputCls} />
                </div>
                <div>
                  <label htmlFor="ord-upazila" className={labelCls}>{t('উপজেলা', 'Upazila')}</label>
                  <input id="ord-upazila" value={upazila} onChange={(e) => setUpazila(e.target.value)} placeholder={t('যেমন: বোচাগঞ্জ', 'e.g., Bochaganj')} className={inputCls} />
                </div>
                <div>
                  <label htmlFor="ord-district" className={labelCls}>{t('জেলা', 'District')}</label>
                  <input id="ord-district" value={district} onChange={(e) => setDistrict(e.target.value)} placeholder={t('যেমন: দিনাজপুর', 'e.g., Dinajpur')} className={inputCls} />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                <div>
                  <span className={labelCls}>{t('প্রতীক পেয়েছেন কি না?', 'Received election symbol?')}</span>
                  <div className="flex flex-wrap gap-2">
                    {['হ্যাঁ, পেয়েছি', 'এখনো পাইনি'].map((s) => (
                      <Chip key={s} active={hasSymbol === s} onClick={() => setHasSymbol(s)}>{lbl(s)}</Chip>
                    ))}
                  </div>
                </div>
                <div>
                  <label htmlFor="ord-symbol" className={labelCls}>{t('মার্কা / প্রতীকের নাম', 'Symbol Name')}</label>
                  <input id="ord-symbol" value={symbolName} onChange={(e) => setSymbolName(e.target.value)} placeholder={t('যেমন: ফুটবল / আনারস / কলম', 'e.g., Football / Pineapple / Pen')} className={inputCls} />
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <h3 className="text-lg font-extrabold text-[#006A4E] dark:text-[#18C37D] border-b border-[#E0E7E2] dark:border-[#1D3B2E] pb-2">
                {t('২. ভিডিও পছন্দ', '2. Video Preferences')}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="ord-sample" className={labelCls}>{t('পছন্দের নমুনা নম্বর', 'Preferred Sample Code')}</label>
                  <input id="ord-sample" value={sampleCode} onChange={(e) => setSampleCode(e.target.value)} placeholder={t('যেমন: M-01, C-02', 'e.g., M-01, C-02')} className={inputCls} />
                </div>
                <div>
                  <label htmlFor="ord-type" className={labelCls}>{t('ভিডিও ধরন', 'Video Type')}</label>
                  <select id="ord-type" value={videoType} onChange={(e) => setVideoType(e.target.value)} className={inputCls}>
                    {VIDEO_TYPES.map((vt) => <option key={vt} value={vt}>{lbl(vt)}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <span className={labelCls}>{t('পরিমাণ', 'Quantity')}</span>
                <div className="flex flex-wrap gap-2">
                  {QUANTITY_OPTIONS.map((q) => <Chip key={q} active={quantity === q} onClick={() => setQuantity(q)}>{lbl(q)}</Chip>)}
                </div>
              </div>
              <div>
                <span className={labelCls}>{t('কণ্ঠের ধরন', 'Voice Style')}</span>
                <div className="flex flex-wrap gap-2">
                  {VOICE_OPTIONS.map((v) => <Chip key={v} active={voiceType === v} onClick={() => setVoiceType(v)}>{lbl(v)}</Chip>)}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <span className={labelCls}>{t('বর্ণনার ভঙ্গি', 'Narration Style')}</span>
                  <div className="flex flex-wrap gap-2">
                    {NARRATION_OPTIONS.map((ns) => <Chip key={ns} active={narrationStyle === ns} onClick={() => setNarrationStyle(ns)}>{lbl(ns)}</Chip>)}
                  </div>
                </div>
                <div>
                  <label htmlFor="ord-duration" className={labelCls}>{t('ভিডিওর সময়', 'Duration')}</label>
                  <select id="ord-duration" value={duration} onChange={(e) => setDuration(e.target.value)} className={inputCls}>
                    {DURATION_OPTIONS.map((d) => <option key={d} value={d}>{lbl(d)}</option>)}
                  </select>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <h3 className="text-lg font-extrabold text-[#006A4E] dark:text-[#18C37D] border-b border-[#E0E7E2] dark:border-[#1D3B2E] pb-2">
                {t('৩. বার্তা ও এলাকার কথা (ঐচ্ছিক)', '3. Message & Local Issues (Optional)')}
              </h3>
              <p className="text-xs rounded-xl bg-[#E8F4EE] dark:bg-[#142F25] px-4 py-2.5 text-[#132019] dark:text-[#E7F0EA]">
                {t(
                  'লিখতে না পারলে ফাঁকা রেখে অর্ডার দিন — WhatsApp-এ ভয়েস মেসেজ পাঠালেই আমরা লিখে নেব।',
                  'Feel free to leave these blank and submit — send a WhatsApp voice message and we will draft the script for you.',
                )}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="ord-family" className={labelCls}>{t('পরিবার পরিচিতি', 'Family Background')}</label>
                  <input id="ord-family" value={messageFamily} onChange={(e) => setMessageFamily(e.target.value)} placeholder={t('পিতা/বংশ পরিচিতি', 'Father / family intro')} className={inputCls} />
                </div>
                <div>
                  <label htmlFor="ord-edu" className={labelCls}>{t('শিক্ষা ও পেশা', 'Education & Profession')}</label>
                  <input id="ord-edu" value={messageEducation} onChange={(e) => setMessageEducation(e.target.value)} placeholder={t('যেমন: সমাজসেবক / ব্যবসায়ী', 'e.g., Social worker / Business')} className={inputCls} />
                </div>
              </div>
              <div>
                <label htmlFor="ord-past" className={labelCls}>{t('আগের কাজ ও অবদান', 'Past Work & Contributions')}</label>
                <textarea id="ord-past" rows={2} value={messagePastWork} onChange={(e) => setMessagePastWork(e.target.value)} placeholder={t('এলাকার জন্য আগে যে কাজগুলো করেছেন', 'Community work done previously')} className={inputCls} />
              </div>
              <div>
                <label htmlFor="ord-prob" className={labelCls}>{t('এলাকার প্রধান সমস্যা', 'Main Local Issues')}</label>
                <textarea id="ord-prob" rows={2} value={messageProblems} onChange={(e) => setMessageProblems(e.target.value)} placeholder={t('যেমন: কাঁচা রাস্তা, ড্রেন, জলাবদ্ধতা', 'e.g., Unpaved roads, drainage, waterlogging')} className={inputCls} />
              </div>
              <div>
                <label htmlFor="ord-prom" className={labelCls}>{t('আপনার প্রতিশ্রুতি', 'Key Promises')}</label>
                <textarea id="ord-prom" rows={2} value={messagePromises} onChange={(e) => setMessagePromises(e.target.value)} placeholder={t('নির্বাচিত হলে যা যা করবেন', 'What you plan to deliver if elected')} className={inputCls} />
              </div>
              <div>
                <label htmlFor="ord-slogan" className={labelCls}>{t('স্লোগান', 'Slogan')}</label>
                <input id="ord-slogan" value={slogan} onChange={(e) => setSlogan(e.target.value)} placeholder={t('আপনার পছন্দের ছোট স্লোগান', 'Your preferred short slogan')} className={inputCls} />
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="text-lg font-extrabold text-[#006A4E] dark:text-[#18C37D] border-b border-[#E0E7E2] dark:border-[#1D3B2E] pb-2">
                {t('৪. ছবি ও ফাইল চেকলিস্ট', '4. Photos & Files Checklist')}
              </h3>
              <div className="flex flex-wrap gap-2">
                {PHOTO_CHECKLIST.map((item) => (
                  <Chip key={item} active={photoChecklist.includes(item)} onClick={() => togglePhoto(item)}>{lbl(item)}</Chip>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <h3 className="text-lg font-extrabold text-[#006A4E] dark:text-[#18C37D] border-b border-[#E0E7E2] dark:border-[#1D3B2E] pb-2">
                {t('৫. যোগাযোগ', '5. Contact Details')}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="ord-phone" className={labelCls}>{t('মোবাইল / WhatsApp নম্বর *', 'Mobile / WhatsApp Number *')}</label>
                  <input id="ord-phone" required type="tel" inputMode="tel" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} placeholder="017XXXXXXXX" className={`${inputCls} tabular-nums`} />
                </div>
                <div>
                  <span className={labelCls}>{t('কে অর্ডার করছেন?', 'Ordered by')}</span>
                  <div className="flex flex-wrap gap-2">
                    {['নিজে', 'প্রার্থীর পক্ষে'].map((b) => (
                      <Chip key={b} active={orderedBy === b} onClick={() => setOrderedBy(b)}>{lbl(b)}</Chip>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {error && (
              <div role="alert" className="rounded-xl bg-[#C62828]/10 border border-[#C62828]/25 px-4 py-3 text-sm font-semibold text-[#C62828] dark:text-[#EF5350]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || cooldownSec > 0}
              className="w-full rounded-xl bg-[#006A4E] hover:bg-[#00513B] dark:bg-[#18C37D] dark:hover:bg-[#12A368] text-white dark:text-[#081711] font-extrabold text-base py-3.5 min-h-[52px] inline-flex items-center justify-center gap-2 transition active:scale-[0.99] disabled:opacity-60 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              {submitting
                ? t('জমা হচ্ছে...', 'Submitting...')
                : cooldownSec > 0
                  ? t(`অপেক্ষা করুন (${n(cooldownSec)} সেকেন্ড)`, `Please wait (${cooldownSec}s)`)
                  : t('অর্ডার জমা দিন ও WhatsApp খুলুন', 'Submit Order & Open WhatsApp')}
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
