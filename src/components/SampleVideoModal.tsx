import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Play, Pause, Volume2, MessageCircle, Check } from 'lucide-react';
import { BRAND_INFO, type SampleVideoItem } from '../types/app';
import { campaignAudio } from '../utils/audioPlayer';
import { EASE_CIVIC, SPRING_UI } from './MotionPrimitives';
import { useLanguage } from '../lib/i18n';

interface Props {
  sample: SampleVideoItem | null;
  onClose: () => void;
  onOrderSimilar: (sample: SampleVideoItem) => void;
}

export function SampleVideoModal({ sample, onClose, onOrderSimilar }: Props) {
  const { t, n } = useLanguage();
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusMsg, setStatusMsg] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [posterMode, setPosterMode] = useState<'poster' | 'overlay'>('poster');

  useEffect(() => {
    if (!sample) return;
    setIsPlaying(false);
    setProgress(0);
    setPosterMode(sample.thumbnailUrl.includes('/assets/aistudio/') ? 'poster' : 'overlay');
    setStatusMsg('');

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        campaignAudio.stopAll();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      campaignAudio.stopAll();
      window.removeEventListener('keydown', onKey);
    };
  }, [sample, onClose]);

  const hasCustomVideo = Boolean(sample?.videoUrl && sample.videoUrl.trim().length > 0);
  const isPosterAsset = Boolean(sample?.thumbnailUrl.includes('/assets/aistudio/'));

  const togglePlay = async () => {
    if (!sample) return;
    if (isPlaying) {
      if (hasCustomVideo && videoRef.current) {
        videoRef.current.pause();
      }
      campaignAudio.stopAll();
      setIsPlaying(false);
      setStatusMsg(t('বিরতি দেওয়া হয়েছে', 'Paused'));
      return;
    }

    setIsPlaying(true);
    setProgress(5);

    if (hasCustomVideo && videoRef.current) {
      videoRef.current.play().catch(() => {});
      setStatusMsg(t('ভিডিও চলছে', 'Playing video'));
      return;
    }

    await campaignAudio.playVoiceWithBeat({
      text: sample.script,
      voiceMode: sample.voiceMode ?? (sample.category === 'woman' ? 'female' : 'male'),
      beatStyle: sample.type.includes('গান') || sample.voiceMode === 'duet' ? 'folk' : 'campaign',
      cacheKey: `sample-${sample.id}`,
      audioUrl: sample.audioUrl,
      onStatus: (m) => setStatusMsg(m),
      onProgress: (p) => setProgress(p),
      onEnd: () => {
        setIsPlaying(false);
        setStatusMsg(t('শেষ হয়েছে — আবার শুনতে Play চাপুন', 'Finished — press Play to replay'));
      },
    });
  };

  return (
    <AnimatePresence>
      {sample && (
        <motion.div
          key="sample-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#081711]/82 backdrop-blur-md p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={`নমুনা ভিডিও ${sample.code}: ${sample.title}`}
          onClick={() => {
            campaignAudio.stopAll();
            onClose();
          }}
        >
          <motion.div
            key={sample.id}
            initial={{ opacity: 0, scale: 0.94, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={SPRING_UI}
            className="relative w-full max-w-[392px] rounded-3xl overflow-hidden bg-[#0F241C] text-[#EFF5F1] shadow-2xl border border-[#1D3B2E] flex flex-col max-h-[92vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => {
                campaignAudio.stopAll();
                onClose();
              }}
              aria-label={t('বন্ধ করুন', 'Close')}
              className="absolute top-3 right-3 z-20 w-9 h-9 rounded-xl bg-black/55 hover:bg-black/80 text-white flex items-center justify-center cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>

            {/* 9:16 Vertical Promo Canvas */}
            <div
              className={`relative aspect-[9/16] max-h-[65vh] w-full overflow-hidden ${
                isPosterAsset && posterMode === 'poster' ? 'bg-white' : 'bg-[#081711]'
              }`}
            >
              {hasCustomVideo ? (
                <video
                  ref={videoRef}
                  src={sample.videoUrl}
                  poster={sample.thumbnailUrl}
                  controls={false}
                  playsInline
                  onTimeUpdate={(e) => {
                    const v = e.currentTarget;
                    if (v.duration > 0) setProgress(Math.round((v.currentTime / v.duration) * 100));
                  }}
                  onEnded={() => setIsPlaying(false)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <img
                  src={sample.thumbnailUrl}
                  alt={sample.title}
                  referrerPolicy="no-referrer"
                  className={`w-full h-full transition-transform duration-700 ${
                    isPosterAsset && posterMode === 'poster'
                      ? 'object-contain bg-white pt-12 pb-2 px-2'
                      : 'object-cover'
                  } ${isPlaying && !(isPosterAsset && posterMode === 'poster') ? 'animate-ken-burns' : ''}`}
                />
              )}

              {!(isPosterAsset && posterMode === 'poster') && (
                <div className="absolute inset-0 bg-gradient-to-b from-black/55 via-black/10 to-black/85 pointer-events-none" />
              )}

              {/* Top Sample Metadata */}
              <div className="absolute top-3 left-3.5 right-14 flex items-center justify-between gap-2 text-xs font-bold">
                <span className="bg-[#F5B82E] text-[#081711] px-2.5 py-1 rounded-lg tabular-nums">
                  {sample.code} · {sample.duration}
                </span>
                {isPosterAsset ? (
                  <div className="inline-flex rounded-lg bg-black/75 p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setPosterMode('poster')}
                      className={`px-2 py-0.5 rounded-md font-bold cursor-pointer transition-colors ${
                        posterMode === 'poster' ? 'bg-white text-[#132019]' : 'text-white/85'
                      }`}
                    >
                      {t('মূল পোস্টার', 'Original Poster')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPosterMode('overlay')}
                      className={`px-2 py-0.5 rounded-md font-bold cursor-pointer transition-colors ${
                        posterMode === 'overlay' ? 'bg-[#18C37D] text-[#081711]' : 'text-white/85'
                      }`}
                    >
                      {t('ভিডিও কার্ড', 'Video Card')}
                    </button>
                  </div>
                ) : (
                  <span className="bg-black/60 backdrop-blur-sm px-2.5 py-1 rounded-lg text-white/95 inline-flex items-center gap-1">
                    <Volume2 className="w-3.5 h-3.5" /> {t('কণ্ঠসহ', 'With Voice')}
                  </span>
                )}
              </div>

              {!(isPosterAsset && posterMode === 'poster') && (
                <motion.button
                  whileTap={{ scale: 0.92 }}
                  type="button"
                  onClick={togglePlay}
                  aria-label={isPlaying ? 'বিরতি দিন' : 'ভিডিও ও কণ্ঠ চালান'}
                  className="absolute inset-0 m-auto w-18 h-18 rounded-2xl bg-[#006A4E]/90 hover:bg-[#006A4E] text-white flex items-center justify-center shadow-2xl border border-white/40 cursor-pointer transition-colors"
                >
                  {isPlaying ? <Pause className="w-8 h-8" /> : <Play className="w-8 h-8 ml-0.5 fill-current" />}
                </motion.button>
              )}

              {!(isPosterAsset && posterMode === 'poster') && (
                <div className="absolute bottom-0 inset-x-0 p-4 space-y-2.5 pointer-events-none">
                  {sample.promises && sample.promises.length > 0 && (
                    <div className="bg-black/50 backdrop-blur-sm rounded-xl p-2.5 space-y-1">
                      {sample.promises.slice(0, 3).map((p, i) => (
                        <div key={p} className="flex items-center gap-2 text-xs text-[#FAF8F4]">
                          <span className="w-4 h-4 rounded-md bg-[#F5B82E] text-[#081711] font-extrabold flex items-center justify-center shrink-0 text-[10px] tabular-nums">
                            {i + 1}
                          </span>
                          <span className="truncate">{p}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="rounded-xl overflow-hidden shadow-lg border border-white/10">
                    <div className="bg-[#C62828] px-3.5 py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] text-white/90 truncate">{sample.type}</p>
                        <p className="text-base font-extrabold text-white truncate">{sample.candidateDemo}</p>
                      </div>
                      <div className="bg-[#F5B82E] text-[#081711] rounded-lg px-2.5 py-1 text-center shrink-0">
                        <p className="text-[9px] font-bold leading-none">{t('মার্কা', 'Symbol')}</p>
                        <p className="text-xs font-extrabold leading-tight">{sample.symbolDemo}</p>
                      </div>
                    </div>
                    <div className="bg-[#006A4E] px-3.5 py-1.5 flex items-center justify-between text-[11px] text-white/95">
                      <span className="font-bold">{t(BRAND_INFO.name, BRAND_INFO.englishName)}</span>
                      <span className="tabular-nums">{BRAND_INFO.phonePrimary}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Audio Progress & Action Footer */}
            <div className="p-4 bg-[#0F241C] border-t border-[#1D3B2E] space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs text-[#9CB5A8]">
                <span className="truncate">
                  {statusMsg || t('চালু করতে Play চাপুন — কণ্ঠ ও মিউজিকসহ চলবে', 'Press Play to hear with voiceover & music')}
                </span>
                <span className="tabular-nums font-bold shrink-0">{n(progress)}%</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-white/12 overflow-hidden">
                <motion.div
                  initial={false}
                  animate={{ width: `${progress}%` }}
                  transition={{ duration: 0.25, ease: EASE_CIVIC }}
                  className="h-full bg-[#F5B82E]"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={togglePlay}
                  className="rounded-xl bg-white/10 hover:bg-white/18 text-white font-bold px-4 py-2.5 min-h-[44px] inline-flex items-center gap-1.5 text-sm whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  {isPlaying ? t('থামান', 'Pause') : t('শুনুন', 'Play')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    campaignAudio.stopAll();
                    onOrderSimilar(sample);
                  }}
                  className="flex-1 rounded-xl bg-[#18C37D] hover:bg-[#12A368] text-[#081711] font-extrabold px-4 py-2.5 min-h-[44px] inline-flex items-center justify-center gap-1.5 text-sm whitespace-nowrap cursor-pointer transition-colors"
                >
                  <Check className="w-4 h-4" />
                  {t('এরকম ভিডিও চাই', 'Order Similar Video')}
                </button>
              </div>
              <p className="text-[11px] text-[#9CB5A8] flex items-center justify-center gap-1.5">
                <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                {t(
                  'প্রার্থীর নাম, ছবি, মার্কা ও এলাকার কথা বসিয়ে তৈরি করা হবে।',
                  'Customized with your candidate name, photo, symbol & local message.',
                )}
              </p>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
