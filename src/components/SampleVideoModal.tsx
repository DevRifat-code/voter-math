import { useEffect, useRef, useState } from 'react';
import { X, Play, Pause, Volume2, MessageCircle, Check } from 'lucide-react';
import { BRAND_INFO, type SampleVideoItem } from '../types/app';
import { campaignAudio } from '../utils/audioPlayer';

interface Props {
  sample: SampleVideoItem | null;
  onClose: () => void;
  onOrderSimilar: (sample: SampleVideoItem) => void;
}

export function SampleVideoModal({ sample, onClose, onOrderSimilar }: Props) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusMsg, setStatusMsg] = useState('চালু করতে Play চাপুন — কণ্ঠ ও মিউজিকসহ চলবে');
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [posterMode, setPosterMode] = useState<'poster' | 'overlay'>('poster');

  useEffect(() => {
    if (!sample) return;
    setIsPlaying(false);
    setProgress(0);
    setPosterMode(sample.thumbnailUrl.includes('/assets/aistudio/') ? 'poster' : 'overlay');
    setStatusMsg('চালু করতে Play চাপুন — কণ্ঠ ও মিউজিকসহ চলবে');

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

  if (!sample) return null;

  const hasCustomVideo = Boolean(sample.videoUrl && sample.videoUrl.trim().length > 0);
  const isPosterAsset = sample.thumbnailUrl.includes('/assets/aistudio/');

  const togglePlay = async () => {
    if (isPlaying) {
      if (hasCustomVideo && videoRef.current) {
        videoRef.current.pause();
      }
      campaignAudio.stopAll();
      setIsPlaying(false);
      setStatusMsg('বিরতি দেওয়া হয়েছে');
      return;
    }

    setIsPlaying(true);
    setProgress(5);

    if (hasCustomVideo && videoRef.current) {
      videoRef.current.play().catch(() => {});
      setStatusMsg('ভিডিও চলছে');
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
        setStatusMsg('শেষ হয়েছে — আবার শুনতে Play চাপুন');
      },
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`নমুনা ভিডিও ${sample.code}: ${sample.title}`}
      onClick={() => {
        campaignAudio.stopAll();
        onClose();
      }}
    >
      <div
        className="relative w-full max-w-[390px] rounded-3xl overflow-hidden bg-[#0F241B] text-white shadow-2xl flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => {
            campaignAudio.stopAll();
            onClose();
          }}
          aria-label="বন্ধ করুন"
          className="absolute top-3 right-3 z-20 w-10 h-10 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* 9:16 Vertical Promo Canvas */}
        <div
          className={`relative aspect-[9/16] max-h-[68vh] w-full overflow-hidden ${
            isPosterAsset && posterMode === 'poster' ? 'bg-white' : 'bg-[#0B1F17]'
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
                  ? 'object-contain bg-white pt-11 pb-2 px-2'
                  : 'object-cover'
              } ${isPlaying && !(isPosterAsset && posterMode === 'poster') ? 'animate-ken-burns' : ''}`}
            />
          )}

          {/* Scrim overlay only in overlay mode so real posters stay crystal clear */}
          {!(isPosterAsset && posterMode === 'poster') && (
            <div className="absolute inset-0 bg-gradient-to-b from-black/55 via-black/15 to-black/85 pointer-events-none" />
          )}

          {/* Top Sample Header */}
          <div className="absolute top-3.5 left-3.5 right-16 flex items-center justify-between gap-2 text-xs font-semibold">
            <span className="bg-[#F2A900] text-[#1A1A1A] px-2.5 py-1 rounded-full font-bold tabular-nums shadow-sm">
              {sample.code} · {sample.duration}
            </span>
            {isPosterAsset ? (
              <div className="inline-flex rounded-full bg-black/70 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setPosterMode('poster')}
                  className={`px-2 py-0.5 rounded-full font-bold cursor-pointer ${
                    posterMode === 'poster' ? 'bg-white text-[#1A1A1A]' : 'text-white'
                  }`}
                >
                  মূল পোস্টার
                </button>
                <button
                  type="button"
                  onClick={() => setPosterMode('overlay')}
                  className={`px-2 py-0.5 rounded-full font-bold cursor-pointer ${
                    posterMode === 'overlay' ? 'bg-[#19C37D] text-[#0B1F17]' : 'text-white'
                  }`}
                >
                  ভিডিও কার্ড
                </button>
              </div>
            ) : (
              <span className="bg-black/60 backdrop-blur-sm px-2.5 py-1 rounded-full text-white/95 inline-flex items-center gap-1">
                <Volume2 className="w-3.5 h-3.5" /> কণ্ঠসহ
              </span>
            )}
          </div>

          {/* Center Play / Pause Button (hidden on raw poster view so face & text stay unobstructed) */}
          {!(isPosterAsset && posterMode === 'poster') && (
            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? 'বিরতি দিন' : 'ভিডিও ও কণ্ঠ চালান'}
              className="absolute inset-0 m-auto w-20 h-20 rounded-full bg-[#006A4E]/90 hover:bg-[#006A4E] text-white flex items-center justify-center shadow-xl border-2 border-white/60 transition active:scale-95 cursor-pointer"
            >
              {isPlaying ? <Pause className="w-9 h-9" /> : <Play className="w-9 h-9 ml-1" />}
            </button>
          )}

          {/* Vertical Campaign Poster Overlay */}
          {!(isPosterAsset && posterMode === 'poster') && (
            <div className="absolute bottom-0 inset-x-0 p-4 space-y-2.5 pointer-events-none">
              {sample.promises && sample.promises.length > 0 && (
                <div className="bg-black/50 backdrop-blur-sm rounded-2xl p-2.5 space-y-1">
                  {sample.promises.slice(0, 3).map((p, i) => (
                    <div key={p} className="flex items-center gap-2 text-xs text-[#FFF8EC]">
                      <span className="w-4 h-4 rounded-full bg-[#F2A900] text-[#1A1A1A] font-bold flex items-center justify-center shrink-0 text-[10px]">
                        {i + 1}
                      </span>
                      <span className="truncate">{p}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="rounded-2xl overflow-hidden shadow-lg">
                <div className="bg-[#D32F2F] px-3.5 py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] text-white/90 truncate">{sample.type}</p>
                    <p className="text-base font-extrabold text-white truncate">{sample.candidateDemo}</p>
                  </div>
                  <div className="bg-[#F2A900] text-[#1A1A1A] rounded-xl px-2.5 py-1 text-center shrink-0">
                    <p className="text-[10px] font-semibold leading-none">মার্কা</p>
                    <p className="text-xs font-extrabold leading-tight">{sample.symbolDemo}</p>
                  </div>
                </div>
                <div className="bg-[#006A4E] px-3.5 py-1.5 flex items-center justify-between text-[11px] text-white/95">
                  <span className="font-bold">{BRAND_INFO.name}</span>
                  <span className="tabular-nums">{BRAND_INFO.phonePrimary}</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Audio Progress & Action Footer */}
        <div className="p-4 bg-[#122B21] space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs text-[#B6C7BE]">
            <span className="truncate">{statusMsg}</span>
            <span className="tabular-nums shrink-0">{progress}%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full bg-[#F2A900] transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={togglePlay}
              className="rounded-full bg-white/15 hover:bg-white/25 text-white font-semibold px-4 py-2.5 min-h-[44px] inline-flex items-center gap-1.5 text-sm whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {isPlaying ? 'থামান' : 'শুনুন'}
            </button>
            <button
              type="button"
              onClick={() => {
                campaignAudio.stopAll();
                onOrderSimilar(sample);
              }}
              className="flex-1 rounded-full bg-[#19C37D] hover:bg-[#12A368] text-[#0B1F17] font-extrabold px-4 py-2.5 min-h-[44px] inline-flex items-center justify-center gap-1.5 text-sm whitespace-nowrap cursor-pointer"
            >
              <Check className="w-4 h-4" />
              এরকম ভিডিও চাই
            </button>
          </div>
          <p className="text-[11px] text-[#B6C7BE] flex items-center justify-center gap-1">
            <MessageCircle className="w-3.5 h-3.5" />
            এখানে প্রার্থীর নাম, ছবি, মার্কা ও এলাকার কথা বসিয়ে তৈরি করা হবে।
          </p>
        </div>
      </div>
    </div>
  );
}
