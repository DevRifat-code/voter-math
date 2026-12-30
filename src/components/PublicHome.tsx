import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Play,
  Video,
  FileText,
  Calculator,
  Palette,
  Music,
  MapPin,
  BookOpen,
  ClipboardList,
  CreditCard,
  ShieldCheck,
  CalendarClock,
  ChevronDown,
  MessageCircle,
  Phone,
  Volume2,
  Check,
  Send,
  Sparkles,
  Users,
  ArrowRight,
  Package,
} from 'lucide-react';
import {
  BRAND_INFO,
  type AppView,
  type SampleCategory,
  type SampleVideoItem,
} from '../types/app';
import { FAQ_ITEMS } from '../data/guideData';
import { IMG_CANDIDATE_POSTER } from '../data/samples';
import {
  UP_ELECTION_MILESTONES,
  getDhakaDaysRemaining,
} from '../utils/electionMath';
import { OrderFormSection } from './OrderFormSection';
import { EASE_CIVIC, Reveal, StaggerGrid, StaggerItem } from './MotionPrimitives';
import { useLanguage } from '../lib/i18n';

const CATEGORY_TABS: Array<{ id: SampleCategory; labelBn: string; labelEn: string }> = [
  { id: 'member', labelBn: 'মেম্বার', labelEn: 'Member' },
  { id: 'chairman', labelBn: 'চেয়ারম্যান', labelEn: 'Chairman' },
  { id: 'woman', labelBn: 'নারী সদস্য', labelEn: 'Woman Member' },
];

const MILESTONE_LABELS_EN: Record<string, { label: string; date: string }> = {
  nomination: { label: 'Nomination Deadline', date: '22 Dec 2026' },
  appeal: { label: 'Appeal Deadline', date: '30 Dec 2026' },
  symbol: { label: 'Symbol Allocation', date: '4 Jan 2027' },
  vote1: { label: 'Phase 1 Voting Day', date: '21 Jan 2027' },
};

const FAQ_EN: Array<{ q: string; a: string }> = [
  {
    q: 'What do I need to send to order a video?',
    a: 'Correct spelling of the candidate name, post, union/municipality, ward number, symbol (if allotted), a clear photo, and key local issues or promises. You can submit via the order form or WhatsApp.',
  },
  {
    q: 'I am not comfortable typing — how can I order?',
    a: 'No problem! Just enter your name, post, union, and mobile number in the form. Send the rest as a WhatsApp voice message and we will write the script nicely in Bangla.',
  },
  {
    q: 'Can I make a video before getting my election symbol?',
    a: 'Yes! You can start campaigning early with intro and promise videos. Once your symbol is allotted, we update the closing card with your symbol.',
  },
  {
    q: 'Will every candidate get the same video?',
    a: 'No. Every candidate gets a custom script with their own photo, local road/ward issues, promises, and voiceover. We never share rival candidates’ information.',
  },
  {
    q: 'Where can I share the videos?',
    a: 'All videos are delivered in 9:16 vertical mobile format — ready for Facebook Pages, Reels, WhatsApp Status, groups, and Messenger.',
  },
  {
    q: 'Do you follow election code of conduct?',
    a: 'Yes, we keep campaign messaging respectful, positive, and factual. Because physical posters are restricted, we recommend digital videos, leaflets, and compliant voter slips (max 5×3 in). Verify final rules with your Upazila Election Office.',
  },
  {
    q: 'Do I pay upfront or after seeing the preview?',
    a: 'You review a sample preview first and pay once you are happy with the quality, name spelling, and symbol accuracy.',
  },
  {
    q: 'How much does 1 or 5 videos cost?',
    a: 'Pricing depends on video count, length, voice style, and campaign song options. Call or WhatsApp us directly: 01751-430136 / 01518-428033.',
  },
];

export function CivicFooter() {
  const { t, n } = useLanguage();
  return (
    <footer className="mt-10 bg-[#0B1C15] text-[#EFF5F1] border-t border-[#1D3B2E]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 md:grid-cols-3 gap-8">
        <div className="space-y-2">
          <h3 className="text-xl font-extrabold">{t(BRAND_INFO.name, BRAND_INFO.englishName)}</h3>
          <p className="text-xs text-[#9CB5A8]">{t(BRAND_INFO.englishName, BRAND_INFO.name)}</p>
          <p className="text-sm text-[#9CB5A8] pt-1 leading-relaxed">
            {t(`পরিচালনায়: ${BRAND_INFO.operator}`, 'Operated by: Jolchobi Setabganj')}
            <br />
            {t(BRAND_INFO.address, 'Saudagarpatty, near Soyabridge, Setabganj, Dinajpur')}
          </p>
        </div>
        <div className="space-y-2">
          <h4 className="font-bold text-sm text-white">{t('যোগাযোগ ও WhatsApp', 'Contact & WhatsApp')}</h4>
          <a
            href={`tel:${BRAND_INFO.phonePrimary.replace(/-/g, '')}`}
            className="flex items-center gap-2 text-lg font-extrabold text-[#F5B82E] tabular-nums"
          >
            <Phone className="w-4 h-4" />
            {BRAND_INFO.phonePrimary}
          </a>
          <a
            href={`tel:${BRAND_INFO.phoneSecondary.replace(/-/g, '')}`}
            className="flex items-center gap-2 text-sm text-[#CBE4D8] tabular-nums"
          >
            <Phone className="w-3.5 h-3.5" />
            {BRAND_INFO.phoneSecondary}
          </a>
          <a
            href={`https://wa.me/${BRAND_INFO.whatsappNumber}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-flex items-center gap-2 rounded-xl bg-[#18C37D] text-[#081711] font-extrabold px-4 py-2.5 text-xs"
          >
            <MessageCircle className="w-4 h-4" />
            {t('WhatsApp-এ কথা বলুন', 'Chat on WhatsApp')}
          </a>
        </div>
        <div className="space-y-2">
          <h4 className="font-bold text-sm text-white">{t('গুরুত্বপূর্ণ ঘোষণা', 'Important Notice')}</h4>
          <p className="text-xs text-[#9CB5A8] leading-relaxed">
            {t(
              'ভোটের মাঠ একটি বেসরকারি সেবা; নির্বাচন কমিশন বা কোনো সরকারি প্রতিষ্ঠানের সাথে যুক্ত নয়। চূড়ান্ত তথ্য রিটার্নিং অফিসার থেকে যাচাই করুন।',
              'Voter Math is an independent private service and is not affiliated with the Election Commission or any government authority. Verify official schedules with your Returning Officer.',
            )}
          </p>
        </div>
      </div>
      <div className="border-t border-white/10 py-3.5 text-center text-xs text-[#9CB5A8]">
        © {n(new Date().getFullYear())} {t(BRAND_INFO.name, BRAND_INFO.englishName)} —{' '}
        {t(`${BRAND_INFO.operator}, সেতাবগঞ্জ, দিনাজপুর।`, 'Jolchobi Setabganj, Dinajpur.')}
      </div>
    </footer>
  );
}

export function PublicHome({
  samples,
  onOpenSample,
  onNavigate,
}: {
  samples: SampleVideoItem[];
  onOpenSample: (sample: SampleVideoItem) => void;
  onNavigate: (view: AppView) => void;
}) {
  const { t, n } = useLanguage();
  const heroSample = samples[0];
  const symbolDays = getDhakaDaysRemaining('2027-01-04');
  const voteDays = getDhakaDaysRemaining('2027-01-21');

  return (
    <div>
      {/* Compact Civic Countdown Strip */}
      <div className="bg-[#00513B] dark:bg-[#0D2A20] text-[#EFF5F1] border-b border-white/10">
        <div className="max-w-6xl mx-auto px-4 py-2 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-center text-xs sm:text-sm">
          <span>
            {t('প্রতীক বরাদ্দ ৪ জানুয়ারি ২০২৭', 'Symbol Allocation 4 Jan 2027')}{' '}
            <strong className="text-[#F5B82E] tabular-nums ml-1">
              ({symbolDays > 0 ? t(`${n(symbolDays)} দিন বাকি`, `${symbolDays} days left`) : t('চলমান', 'Ongoing')})
            </strong>
          </span>
          <span aria-hidden="true" className="hidden sm:inline opacity-40">·</span>
          <span>
            {t('১ম ধাপের ভোট ২১ জানুয়ারি ২০২৭', 'Phase 1 Voting 21 Jan 2027')}{' '}
            <strong className="text-[#F5B82E] tabular-nums ml-1">
              ({voteDays > 0 ? t(`${n(voteDays)} দিন বাকি`, `${voteDays} days left`) : t('ভোটের দিন', 'Voting Day')})
            </strong>
          </span>
        </div>
      </div>

      {/* Editorial Split Hero */}
      <section className="relative bg-civic-grid border-b border-[#E0E7E2] dark:border-[#1D3B2E]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-12 lg:py-14 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-6">
            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: EASE_CIVIC }}
              className="inline-block rounded-2xl bg-[#E8F4EE] dark:bg-[#112A20] border border-[#006A4E]/15 dark:border-[#18C37D]/20 px-4 py-1.5 text-xs sm:text-sm font-bold text-[#006A4E] dark:text-[#18C37D] tracking-wide"
            >
              {t(
                'ইউনিয়ন পরিষদ নির্বাচন ২০২৭ — চেয়ারম্যান, মেম্বার ও সংরক্ষিত নারী সদস্য',
                'Union Parishad Election 2027 — Chairman, Member & Reserved Woman Member',
              )}
            </motion.p>

            <motion.h1
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.42, delay: 0.05, ease: EASE_CIVIC }}
              className="font-extrabold leading-[1.12] tracking-tight text-[#132019] dark:text-[#EFF5F1]"
              style={{ fontSize: 'clamp(2.25rem, 4.6vw, 3.6rem)' }}
            >
              {t('পোস্টার নয়, প্রচার এখন ', 'Skip Posters, Campaign in ')}{' '}
              <span className="text-[#C62828] dark:text-[#EF5350]">{t('ভিডিওতে', 'Video')}</span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.1, ease: EASE_CIVIC }}
              className="text-base sm:text-lg text-[#51665A] dark:text-[#9CB5A8] max-w-xl leading-relaxed"
            >
              {t(
                'ছবি, এলাকার সমস্যা আর প্রতিশ্রুতি দিয়ে Facebook ও WhatsApp প্রচার ভিডিও এবং দুই কণ্ঠে নির্বাচনী গান — এক দিনে ডেলিভারি।',
                'Turn candidate photos, local issues, and promises into Facebook & WhatsApp campaign videos and duet election songs — delivered in one day.',
              )}
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.38, delay: 0.16, ease: EASE_CIVIC }}
              className="flex flex-wrap items-center gap-3 pt-1"
            >
              <button
                type="button"
                onClick={() => onNavigate('order')}
                className="rounded-full bg-[#006A4E] hover:bg-[#00513B] dark:bg-[#18C37D] dark:hover:bg-[#12A368] text-white dark:text-[#081711] font-extrabold text-sm sm:text-base px-7 py-3.5 min-h-[50px] inline-flex items-center gap-2 transition active:scale-[0.98] cursor-pointer shadow-sm"
              >
                <Video className="w-4 h-4" />
                {t('ভিডিও অর্ডার করুন', 'Order a Video')}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('videos')}
                className="rounded-xl border border-[#006A4E]/40 dark:border-[#18C37D]/45 text-[#006A4E] dark:text-[#18C37D] hover:bg-[#E8F4EE] dark:hover:bg-[#16372A] font-bold text-sm sm:text-base px-6 py-3.5 min-h-[50px] inline-flex items-center gap-2 transition active:scale-[0.98] cursor-pointer"
              >
                <Play className="w-4 h-4" />
                {t(`নমুনা দেখুন (${n(samples.length)}টি)`, `Watch Samples (${samples.length})`)}
              </button>
            </motion.div>

            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.4, delay: 0.24 }}
              className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-[#51665A] dark:text-[#9CB5A8]"
            >
              <button type="button" onClick={() => onNavigate('packages')} className="hover:text-[#006A4E] dark:hover:text-[#18C37D] underline-offset-4 hover:underline cursor-pointer">
                {t('প্যাকেজ ও দাম', 'Packages & Pricing')}
              </button>
              <span aria-hidden="true">·</span>
              <button type="button" onClick={() => onNavigate('guide')} className="hover:text-[#006A4E] dark:hover:text-[#18C37D] underline-offset-4 hover:underline cursor-pointer">
                {t('ভোট কবে ও গাইড', 'Election Dates & Guide')}
              </button>
              <span aria-hidden="true">·</span>
              <button type="button" onClick={() => onNavigate('song')} className="hover:text-[#006A4E] dark:hover:text-[#18C37D] underline-offset-4 hover:underline cursor-pointer">
                {t('প্রচার গান স্টুডিও', 'Campaign Song Studio')}
              </button>
            </motion.div>
          </div>

          {/* Right Focal 9:16 Candidate Poster Preview Frame */}
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.48, delay: 0.12, ease: EASE_CIVIC }}
            className="lg:col-span-5 flex justify-center lg:justify-end"
          >
            <motion.button
              whileHover={{ y: -4 }}
              whileTap={{ scale: 0.99 }}
              type="button"
              onClick={() => heroSample && onOpenSample(heroSample)}
              aria-label={t('নমুনা ভিডিও কণ্ঠসহ চালু করুন', 'Play sample video with voiceover')}
              className="group relative w-[264px] sm:w-[290px] aspect-[9/16] rounded-[30px] p-2 bg-[#0F241C] shadow-2xl border border-[#1D3B2E] cursor-pointer text-left"
            >
              <div className="relative w-full h-full rounded-[22px] overflow-hidden bg-white flex flex-col">
                <div className="px-3 py-2 flex items-center justify-between text-[11px] font-bold bg-[#00513B] text-white shrink-0">
                  <span className="text-[#F5B82E] tabular-nums">{t('নমুনা M-01 · ০:৪৫', 'Sample M-01 · 0:45')}</span>
                  <span className="inline-flex items-center gap-1 text-white/90">
                    <Volume2 className="w-3 h-3" /> {t('কণ্ঠসহ', 'With Voice')}
                  </span>
                </div>

                <div className="flex-1 min-h-0 bg-white p-1.5 flex items-center justify-center overflow-hidden">
                  <img
                    src={IMG_CANDIDATE_POSTER}
                    alt={t('মোঃ আবু রায়হান — ফুটবল মার্কা নির্বাচনী পোস্টার', 'Md. Abu Rayhan — Football Symbol election poster')}
                    className="w-full h-full object-contain group-hover:scale-[1.02] transition-transform duration-500"
                  />
                </div>

                <div className="bg-[#00513B] px-3 py-2.5 flex items-center gap-2.5 text-white shrink-0">
                  <span className="w-9 h-9 rounded-xl bg-[#F5B82E] text-[#081711] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <Play className="w-4 h-4 ml-0.5 fill-current" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-extrabold truncate">{t('মোঃ আবু রায়হান · ফুটবল', 'Md. Abu Rayhan · Football')}</p>
                    <p className="text-[10px] text-[#CBE4D8] truncate">{t('কণ্ঠসহ ভিডিও ডেমো চালু করুন', 'Play video demo with audio')}</p>
                  </div>
                </div>
              </div>
            </motion.button>
          </motion.div>
        </div>

        {/* Hairline Milestone Strip */}
        <div className="border-t border-[#E0E7E2] dark:border-[#1D3B2E] bg-white/75 dark:bg-[#0F241C]/75 backdrop-blur-sm">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 grid grid-cols-2 sm:grid-cols-4 gap-4 sm:divide-x divide-[#E0E7E2] dark:divide-[#1D3B2E]">
            {UP_ELECTION_MILESTONES.map((m) => {
              const d = getDhakaDaysRemaining(m.isoDate);
              const enMeta = MILESTONE_LABELS_EN[m.id];
              return (
                <div key={m.id} className="sm:px-4 first:sm:pl-0 last:sm:pr-0">
                  <p className="text-xs text-[#51665A] dark:text-[#9CB5A8] truncate">
                    {t(m.label, enMeta?.label || m.label)}
                  </p>
                  <p className="text-sm sm:text-base font-extrabold text-[#132019] dark:text-[#EFF5F1] tabular-nums mt-0.5">
                    {t(m.dateLabelBn, enMeta?.date || m.isoDate)}
                  </p>
                  <p className={`text-xs font-bold tabular-nums mt-0.5 ${d >= 0 ? 'text-[#C62828] dark:text-[#EF5350]' : 'text-[#006A4E] dark:text-[#18C37D]'}`}>
                    {d > 0
                      ? t(`${n(d)} দিন বাকি`, `${d} days left`)
                      : d === 0
                        ? t('আজই', 'Today')
                        : t('সম্পন্ন', 'Completed')}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        {/* Clean Quick Pages Directory */}
        <Reveal className="py-10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-6">
            <div>
              <p className="text-xs font-bold text-[#006A4E] dark:text-[#18C37D]">
                {t('প্রতিটি সেবার আলাদা পেজ', 'Dedicated Page for Every Service')}
              </p>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#132019] dark:text-[#EFF5F1] mt-0.5">
                {t('কী করতে চান?', 'What would you like to do?')}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('tools')}
              className="text-sm font-bold text-[#006A4E] dark:text-[#18C37D] inline-flex items-center gap-1 hover:underline cursor-pointer self-start sm:self-auto"
            >
              {t('সব ১১টি টুল দেখুন', 'View all 11 tools')} <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <StaggerGrid className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                icon: Video,
                title: t('নমুনা ভিডিও', 'Sample Videos'),
                desc: t(
                  `কণ্ঠ ও মিউজিকসহ ${n(samples.length)}টি ভিডিও নমুনা দেখুন।`,
                  `Browse ${samples.length} campaign video samples with voice & music.`,
                ),
                action: () => onNavigate('videos'),
                accent: 'bg-[#006A4E]/10 text-[#006A4E] dark:text-[#18C37D]',
              },
              {
                icon: Package,
                title: t('প্যাকেজ ও দাম', 'Packages & Pricing'),
                desc: t(
                  '১, ৫ ও ১০টি ভিডিওর প্যাকেজ ও প্রশ্নোত্তর।',
                  '1, 5, and 10 video packages with FAQs.',
                ),
                action: () => onNavigate('packages'),
                accent: 'bg-[#D99400]/12 text-[#A97100] dark:text-[#F5B82E]',
              },
              {
                icon: FileText,
                title: t('ভোটার স্লিপ মেকার', 'Voter Slip Maker'),
                desc: t(
                  'CSV আপলোড করে A4 কাটার লাইনসহ প্রিন্ট।',
                  'Upload CSV and print A4 slips with cut guides.',
                ),
                action: () => onNavigate('slip'),
                accent: 'bg-[#C62828]/10 text-[#C62828] dark:text-[#EF5350]',
              },
              {
                icon: Calculator,
                title: t('ভোটার হিসাব', 'Voter Counter'),
                desc: t(
                  'আমার / ভাবছে / কঠিন হিসাব ও জয়ের লক্ষ্য।',
                  'Track Mine / Undecided / Hard voters & win target.',
                ),
                action: () => onNavigate('counter'),
                accent: 'bg-[#006A4E]/10 text-[#006A4E] dark:text-[#18C37D]',
              },
            ].map((card) => (
              <StaggerItem key={card.title}>
                <button
                  type="button"
                  onClick={card.action}
                  className="group w-full h-full min-h-[144px] rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] hover:border-[#006A4E]/50 dark:hover:border-[#18C37D]/50 p-5 text-left transition-all cursor-pointer flex flex-col justify-between gap-4"
                >
                  <div className="flex items-center justify-between">
                    <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${card.accent}`}>
                      <card.icon className="w-5 h-5" />
                    </div>
                    <ArrowRight className="w-4 h-4 text-[#51665A] dark:text-[#9CB5A8] group-hover:translate-x-1 group-hover:text-[#006A4E] dark:group-hover:text-[#18C37D] transition-all" />
                  </div>
                  <div>
                    <h3 className="text-base font-extrabold text-[#132019] dark:text-[#EFF5F1]">{card.title}</h3>
                    <p className="text-xs text-[#51665A] dark:text-[#9CB5A8] leading-relaxed mt-1">
                      {card.desc}
                    </p>
                  </div>
                </button>
              </StaggerItem>
            ))}
          </StaggerGrid>

          <div className="mt-6 pt-5 border-t border-[#E0E7E2] dark:border-[#1D3B2E] flex flex-wrap items-center gap-x-5 gap-y-2.5 text-sm">
            {[
              { icon: Palette, label: t('ডিজাইন মেকার', 'Design Maker'), view: 'design' as AppView },
              { icon: Music, label: t('প্রচার গান', 'Campaign Song'), view: 'song' as AppView },
              { icon: Users, label: t('পাড়া কালেকশন', 'Para Summary'), view: 'para' as AppView },
              { icon: CreditCard, label: t('কর্মী আইডি কার্ড', 'Worker ID Card'), view: 'idcard' as AppView },
              { icon: ShieldCheck, label: t('প্রতিশ্রুতি ট্র্যাকার', 'Promise Tracker'), view: 'promise' as AppView },
              { icon: MapPin, label: t('ডিজিটাল ম্যাপ', 'Digital Map'), view: 'map' as AppView },
              { icon: BookOpen, label: t('তথ্য ও গাইড', 'Info & Guide'), view: 'guide' as AppView },
              { icon: ClipboardList, label: t('খাতা (৬টি)', 'Ledgers (6)'), view: 'khata' as AppView },
              { icon: CalendarClock, label: t('পোস্ট শিডিউল', 'Post Schedule'), view: 'posts' as AppView },
            ].map((item) => (
              <button
                key={item.view}
                type="button"
                onClick={() => onNavigate(item.view)}
                className="inline-flex items-center gap-1.5 font-semibold text-[#51665A] dark:text-[#9CB5A8] hover:text-[#006A4E] dark:hover:text-[#18C37D] transition-colors cursor-pointer whitespace-nowrap"
              >
                <item.icon className="w-4 h-4 text-[#006A4E] dark:text-[#18C37D]" />
                {item.label}
              </button>
            ))}
          </div>
        </Reveal>

        {/* Honest Promise Strip */}
        <Reveal>
          <div className="rounded-2xl bg-[#E8F4EE] dark:bg-[#142F25] border border-[#006A4E]/15 dark:border-[#1D3B2E] p-5 sm:p-6">
            <h3 className="text-base font-extrabold text-[#006A4E] dark:text-[#18C37D] mb-3">
              {t('আমাদের প্রতিশ্রুতি', 'Our Promise')}
            </h3>
            <ul className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm text-[#132019] dark:text-[#E7F0EA]">
              <li className="flex items-start gap-2">
                <Check className="w-4 h-4 text-[#006A4E] dark:text-[#18C37D] shrink-0 mt-0.5" />
                <span>{t('আমরা কখনো জয়ের গ্যারান্টি দিই না — সুন্দর প্রচারণা পৌঁছে দিই।', 'We never guarantee victory — we deliver clear, compelling campaigns.')}</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="w-4 h-4 text-[#006A4E] dark:text-[#18C37D] shrink-0 mt-0.5" />
                <span>{t('আগে আমাদের নমুনা ভিডিও কণ্ঠসহ দেখে তারপর সিদ্ধান্ত নিন।', 'Watch and hear our sample videos before placing an order.')}</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="w-4 h-4 text-[#006A4E] dark:text-[#18C37D] shrink-0 mt-0.5" />
                <span>{t('প্রতিদ্বন্দ্বী প্রার্থীর তথ্য অন্য কারো সাথে শেয়ার করা হয় না।', 'Your campaign data is strictly isolated and never shared with rivals.')}</span>
              </li>
            </ul>
          </div>
        </Reveal>
      </div>

      <CivicFooter />
    </div>
  );
}

export function VideosPage({
  samples,
  onOpenSample,
  onNavigate,
}: {
  samples: SampleVideoItem[];
  onOpenSample: (sample: SampleVideoItem) => void;
  onNavigate: (view: AppView) => void;
}) {
  const { t, n } = useLanguage();
  const [sampleTab, setSampleTab] = useState<SampleCategory>('member');
  const heroSample = samples[0];

  const visibleSamples = samples
    .filter((s) => s.category === sampleTab)
    .sort((a, b) => a.orderIndex - b.orderIndex);

  return (
    <div>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-7 space-y-7">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold text-[#006A4E] dark:text-[#18C37D]">
              {t(`কণ্ঠ ও মিউজিকসহ ${n(samples.length)}টি নমুনা স্লট`, `${samples.length} sample slots with voice & music`)}
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#132019] dark:text-[#EFF5F1] mt-0.5">
              {t('নমুনা প্রচার ভিডিও', 'Sample Campaign Videos')}
            </h1>
          </div>

          <div className="inline-flex p-1 rounded-xl bg-[#F2F5F2] dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] self-start sm:self-auto">
            {CATEGORY_TABS.map((cat) => {
              const active = sampleTab === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSampleTab(cat.id)}
                  className={`relative rounded-lg px-4 py-2 min-h-[38px] text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer transition-colors ${
                    active
                      ? 'text-white dark:text-[#081711]'
                      : 'text-[#51665A] dark:text-[#9CB5A8] hover:text-[#132019] dark:hover:text-[#EFF5F1]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="videos-page-tab-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-lg bg-[#006A4E] dark:bg-[#18C37D] shadow-sm"
                    />
                  )}
                  <span className="relative z-10">{t(cat.labelBn, cat.labelEn)}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Featured Real Candidate Poster Showcase */}
        {heroSample && (
          <div className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-5 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
            <div className="md:col-span-3 flex justify-center">
              <button
                type="button"
                onClick={() => onOpenSample(heroSample)}
                className="w-full max-w-[200px] rounded-xl overflow-hidden bg-white border border-[#E0E7E2] p-1 hover:shadow-md transition-shadow cursor-pointer"
              >
                <img
                  src={IMG_CANDIDATE_POSTER}
                  alt={t('মোঃ আবু রায়হান — মূল পোস্টার', 'Md. Abu Rayhan — original poster')}
                  className="w-full h-auto object-contain rounded-lg"
                />
              </button>
            </div>
            <div className="md:col-span-9 space-y-3">
              <p className="text-xs font-bold text-[#006A4E] dark:text-[#18C37D]">
                {t('প্রার্থীর মূল পোস্টার · প্রস্তুতকৃত প্রচার নমুনা', 'Candidate Original Poster · Ready Campaign Sample')}
              </p>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#132019] dark:text-[#EFF5F1]">
                {t('মোঃ আবু রায়হান', 'Md. Abu Rayhan')}{' '}
                <span className="text-[#C62828] dark:text-[#EF5350]">{t('(ফুটবল মার্কা)', '(Football Symbol)')}</span>
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-sm text-[#51665A] dark:text-[#9CB5A8]">
                <p><strong className="text-[#132019] dark:text-[#EFF5F1]">{t('ইউনিয়ন:', 'Union:')}</strong> {t('০২ নং পলাশবাড়ী ইউনিয়ন', '02 No. Palashbari Union')}</p>
                <p><strong className="text-[#132019] dark:text-[#EFF5F1]">{t('ওয়ার্ড ও পদ:', 'Ward & Post:')}</strong> {t('০৯ নং ওয়ার্ড · সাধারণ সদস্য', 'Ward 09 · General Member')}</p>
                <p><strong className="text-[#132019] dark:text-[#EFF5F1]">{t('ভোটের তারিখ:', 'Voting Date:')}</strong> {t('২১ জানুয়ারি ২০২৭ইং', '21 January 2027')}</p>
                <p><strong className="text-[#132019] dark:text-[#EFF5F1]">{t('প্রচারে:', 'Campaign by:')}</strong> {t('০৯ নং ওয়ার্ড এর সর্বস্তরের এলাকাবাসী', 'Residents of Ward 09')}</p>
              </div>
              <p className="text-xs text-[#51665A]/80 dark:text-[#9CB5A8]/80">
                {t('মুদ্রণে: পুনম প্রিন্টার্স, কালাইহাট, সেতাবগঞ্জ, দিনাজপুর।', 'Printed by: Punam Printers, Kalaihat, Setabganj, Dinajpur.')}
              </p>
              <div className="flex flex-wrap gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => onOpenSample(heroSample)}
                  className="rounded-xl bg-[#006A4E] hover:bg-[#00513B] text-white font-bold px-5 py-2.5 min-h-[42px] inline-flex items-center gap-2 text-sm cursor-pointer transition-colors"
                >
                  <Play className="w-4 h-4 fill-current" /> {t('কণ্ঠসহ ভিডিও শুনুন', 'Play with Voiceover')}
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('order')}
                  className="rounded-xl border border-[#006A4E]/40 dark:border-[#18C37D]/45 text-[#006A4E] dark:text-[#18C37D] hover:bg-[#E8F4EE] dark:hover:bg-[#16372A] font-bold px-5 py-2.5 min-h-[42px] inline-flex items-center gap-2 text-sm cursor-pointer transition-colors"
                >
                  <Video className="w-4 h-4" /> {t('অর্ডার করুন', 'Order Now')}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Animated Category Sample Grid */}
        <AnimatePresence mode="wait">
          <motion.div
            key={sampleTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22, ease: EASE_CIVIC }}
            className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-4"
          >
            {visibleSamples.map((sample) => {
              const isPoster = sample.thumbnailUrl.includes('/assets/aistudio/');
              return (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => onOpenSample(sample)}
                  className={`group relative aspect-[9/16] rounded-2xl overflow-hidden text-left border border-[#E0E7E2] dark:border-[#1D3B2E] hover:-translate-y-1 hover:shadow-lg transition-all cursor-pointer ${
                    isPoster ? 'bg-white' : 'bg-[#0F241C]'
                  }`}
                >
                  <img
                    src={sample.thumbnailUrl}
                    alt={`${sample.code} ${sample.title}`}
                    referrerPolicy="no-referrer"
                    className={`w-full h-full transition-transform duration-500 ${
                      isPoster
                        ? 'object-contain bg-white pt-8 pb-16 px-1.5'
                        : 'object-cover group-hover:scale-105'
                    }`}
                  />
                  {!isPoster && (
                    <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-transparent to-black/88" />
                  )}

                  <div className="absolute top-2.5 inset-x-2.5 flex items-center justify-between text-[11px] font-bold">
                    <span className="bg-[#F5B82E] text-[#081711] px-2 py-0.5 rounded-md tabular-nums">
                      {sample.code}
                    </span>
                    <span className="bg-black/70 text-white px-2 py-0.5 rounded-md tabular-nums">
                      {sample.duration}
                    </span>
                  </div>

                  {!isPoster && (
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span className="w-12 h-12 rounded-2xl bg-[#006A4E]/90 text-white flex items-center justify-center border border-white/50 group-hover:scale-110 transition-transform">
                        <Play className="w-5 h-5 ml-0.5 fill-current" />
                      </span>
                    </div>
                  )}

                  <div className={`absolute bottom-0 inset-x-0 p-2.5 space-y-1.5 ${isPoster ? 'bg-[#0F241C]/95' : ''}`}>
                    <div className="rounded-xl bg-[#C62828] px-2.5 py-1.5 flex items-center justify-between gap-1.5">
                      <div className="min-w-0">
                        <p className="text-[10px] text-white/90 truncate">{sample.type}</p>
                        <p className="text-xs font-extrabold text-white truncate">{sample.candidateDemo}</p>
                      </div>
                      <span className="text-[10px] font-extrabold bg-[#F5B82E] text-[#081711] px-1.5 py-0.5 rounded shrink-0">
                        {sample.symbolDemo}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-white/95 line-clamp-1 px-0.5">
                      {sample.title}
                    </p>
                  </div>
                </button>
              );
            })}
          </motion.div>
        </AnimatePresence>
      </div>
      <CivicFooter />
    </div>
  );
}

export function PackagesPage({
  onSelectQuantity,
  onNavigate,
}: {
  onSelectQuantity: (qty: string) => void;
  onNavigate: (view: AppView) => void;
}) {
  const { t, lang } = useLanguage();
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const handleChoosePackage = (qty: string) => {
    onSelectQuantity(qty);
    onNavigate('order');
  };

  return (
    <div>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-7 space-y-12">
        {/* Video Packages */}
        <section>
          <div className="mb-8">
            <p className="text-xs font-bold text-[#006A4E] dark:text-[#18C37D]">
              {t('প্যাকেজ ও দাম', 'Packages & Pricing')}
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#132019] dark:text-[#EFF5F1] mt-0.5">
              {t('আপনার প্রচারের প্রয়োজন অনুযায়ী পরিমাণ বেছে নিন', 'Choose the right video package for your campaign')}
            </h1>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                qty: '১টি ভিডিও',
                title: t('১টি ভিডিও', '1 Video'),
                sub: t('পরিচিতি অথবা প্রতীক প্রকাশের জন্য উপযুক্ত', 'Ideal for candidate introduction or symbol reveal'),
                features: [
                  t('9:16 মোবাইল ভিডিও ফরম্যাট', '9:16 vertical mobile format'),
                  t('প্রার্থীর ছবি, নাম ও মার্কা', 'Candidate photo, name & symbol'),
                  t('বাংলা কণ্ঠ ও ব্যাকগ্রাউন্ড মিউজিক', 'Bangla voiceover & background music'),
                  t('Facebook ও WhatsApp রেডি', 'Ready for Facebook & WhatsApp'),
                ],
                highlighted: false,
              },
              {
                qty: '৫টি ভিডিও',
                title: t('৫টি ভিডিও', '5 Videos'),
                sub: t('সম্পূর্ণ প্রচারণার জন্য সেরা পরিকল্পনা', 'Best plan for a complete local campaign'),
                features: [
                  t('পরিচিতি, প্রতিশ্রুতি, সমস্যা ও ভোটের ডাক', 'Intro, promises, local issues & vote appeal'),
                  t('এলাকার নাম ও সমস্যা অনুযায়ী আলাদা স্ক্রিপ্ট', 'Custom scripts tailored to your area'),
                  t('দুই কণ্ঠে প্রচার গানের সুবিধা যুক্ত করা যায়', 'Optional duet campaign song add-on'),
                  t('সংশোধন ও দ্রুত ডেলিভারি', 'Revisions & fast delivery'),
                ],
                highlighted: true,
              },
              {
                qty: '১০টি ভিডিও',
                title: t('১০টি ভিডিও', '10 Videos'),
                sub: t('চেয়ারম্যান ও বড় প্রচারণার জন্য পূর্ণ সেট', 'Full pack for chairman & large campaigns'),
                features: [
                  t('সব ধরনের ক্যাম্পেইন ও উৎসব শুভেচ্ছা', 'All campaign promos & festival greetings'),
                  t('ওয়ার্ডভিত্তিক আলাদা বার্তা', 'Ward-specific custom messages'),
                  t('প্রচার গান + ম্যাপ ও তথ্য ভিডিও', 'Campaign song + map & info videos'),
                  t('নিয়মিত কনটেন্ট পরামর্শ', 'Ongoing content guidance'),
                ],
                highlighted: false,
              },
            ].map((pkg, idx) => (
              <Reveal key={pkg.qty} delay={idx * 0.06}>
                <div
                  className={`h-full rounded-2xl p-6 flex flex-col justify-between bg-white dark:bg-[#0F241C] transition-shadow hover:shadow-md ${
                    pkg.highlighted
                      ? 'border-2 border-[#006A4E] dark:border-[#18C37D]'
                      : 'border border-[#E0E7E2] dark:border-[#1D3B2E]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <h2 className="text-2xl font-extrabold text-[#132019] dark:text-[#EFF5F1]">{pkg.title}</h2>
                      {pkg.highlighted && (
                        <span className="text-[11px] font-extrabold text-[#A97100] dark:text-[#F5B82E]">
                          {t('জনপ্রিয়', 'Popular')}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-[#51665A] dark:text-[#9CB5A8]">{pkg.sub}</p>
                    <p className="mt-4 rounded-xl bg-[#E8F4EE] dark:bg-[#16372A] px-3.5 py-2.5 text-xs font-bold text-[#006A4E] dark:text-[#18C37D] tabular-nums">
                      {t(`দাম জানতে WhatsApp করুন: ${BRAND_INFO.phonePrimary}`, `WhatsApp for pricing: ${BRAND_INFO.phonePrimary}`)}
                    </p>
                    <ul className="mt-5 space-y-2.5 text-sm text-[#132019] dark:text-[#E7F0EA]">
                      {pkg.features.map((f) => (
                        <li key={f} className="flex items-start gap-2">
                          <Check className="w-4 h-4 text-[#006A4E] dark:text-[#18C37D] shrink-0 mt-0.5" />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleChoosePackage(pkg.qty)}
                    className={`mt-6 w-full rounded-xl py-3 min-h-[46px] text-sm font-bold transition cursor-pointer ${
                      pkg.highlighted
                        ? 'bg-[#006A4E] hover:bg-[#00513B] dark:bg-[#18C37D] dark:text-[#081711] text-white'
                        : 'border border-[#006A4E]/45 dark:border-[#18C37D]/45 text-[#006A4E] dark:text-[#18C37D] hover:bg-[#E8F4EE] dark:hover:bg-[#16372A]'
                    }`}
                  >
                    {t('এই প্যাকেজ বেছে নিন', 'Choose This Package')}
                  </button>
                </div>
              </Reveal>
            ))}
          </div>
        </section>

        {/* How It Works */}
        <section className="pt-8 border-t border-[#E0E7E2] dark:border-[#1D3B2E]">
          <div className="max-w-xl mb-8">
            <p className="text-xs font-bold text-[#006A4E] dark:text-[#18C37D]">
              {t('সহজ প্রক্রিয়া', 'Simple Process')}
            </p>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#132019] dark:text-[#EFF5F1] mt-0.5">
              {t('মাত্র ৩টি ধাপে আপনার প্রচার ভিডিও', 'Your campaign video in 3 easy steps')}
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 md:divide-x divide-[#E0E7E2] dark:divide-[#1D3B2E]">
            {[
              {
                step: t('০১', '01'),
                title: t('তথ্য পাঠান', 'Share Details'),
                desc: t(
                  'প্রার্থীর নাম, পরিষ্কার ছবি, মার্কা ও এলাকার কথা ফর্ম অথবা WhatsApp ভয়েস মেসেজে পাঠান।',
                  'Send the candidate name, clear photo, symbol, and local issues via the form or WhatsApp voice message.',
                ),
                icon: Send,
              },
              {
                step: t('০২', '02'),
                title: t('আমরা তৈরি করি', 'We Produce It'),
                desc: t(
                  'বাংলা লেখা, পরিষ্কার কণ্ঠ, ম্যাপ, ডিজাইন ও গান মিলিয়ে এক দিনে ভিডিও তৈরি করি।',
                  'We craft the script, voiceover, map graphics, design, and music into a ready video within one day.',
                ),
                icon: Sparkles,
              },
              {
                step: t('০৩', '03'),
                title: t('দেখে নিশ্চিত হন', 'Preview & Confirm'),
                desc: t(
                  'আগে ভিডিওর প্রিভিউ দেখবেন, বানান ও মান নিশ্চিত হলে তারপর পেমেন্ট করবেন।',
                  'Review the preview first — pay only after confirming spelling and quality.',
                ),
                icon: Check,
              },
            ].map((item) => (
              <div key={item.step} className="md:px-6 first:md:pl-0 last:md:pr-0 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-3xl font-extrabold text-[#006A4E] dark:text-[#18C37D] tabular-nums">
                    {item.step}
                  </span>
                  <item.icon className="w-5 h-5 text-[#D99400] dark:text-[#F5B82E]" />
                </div>
                <h3 className="text-xl font-extrabold text-[#132019] dark:text-[#EFF5F1]">{item.title}</h3>
                <p className="text-sm text-[#51665A] dark:text-[#9CB5A8] leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* FAQ Accordion */}
        <section className="pt-8 max-w-3xl border-t border-[#E0E7E2] dark:border-[#1D3B2E]">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#132019] dark:text-[#EFF5F1] mb-6">
            {t('সাধারণ প্রশ্নোত্তর', 'Frequently Asked Questions')}
          </h2>
          <div className="divide-y divide-[#E0E7E2] dark:divide-[#1D3B2E] rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] overflow-hidden">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              const qText = lang === 'en' && FAQ_EN[idx] ? FAQ_EN[idx].q : item.q;
              const aText = lang === 'en' && FAQ_EN[idx] ? FAQ_EN[idx].a : item.a;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full px-5 py-4 min-h-[54px] flex items-center justify-between gap-4 text-left font-bold text-sm sm:text-base text-[#132019] dark:text-[#EFF5F1] cursor-pointer hover:bg-[#FAF8F4] dark:hover:bg-[#142F25] transition-colors"
                  >
                    <span>{qText}</span>
                    <ChevronDown
                      className={`w-4 h-4 shrink-0 text-[#006A4E] dark:text-[#18C37D] transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.22, ease: EASE_CIVIC }}
                        className="overflow-hidden"
                      >
                        <p className="px-5 pb-4 text-sm text-[#51665A] dark:text-[#9CB5A8] leading-relaxed">
                          {aText}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </section>
      </div>
      <CivicFooter />
    </div>
  );
}

export function OrderPage({
  selectedSampleCode,
  selectedQuantity,
  currentUid,
}: {
  selectedSampleCode: string;
  selectedQuantity: string;
  currentUid?: string;
}) {
  return (
    <div>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4">
        <OrderFormSection
          selectedSampleCode={selectedSampleCode}
          selectedQuantity={selectedQuantity}
          currentUid={currentUid}
        />
      </div>
      <CivicFooter />
    </div>
  );
}
