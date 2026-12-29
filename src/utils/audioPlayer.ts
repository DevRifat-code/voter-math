// Web Audio rhythmic campaign beat + server TTS + Web Speech fallback
// Ensures every sample video and campaign song ALWAYS plays rich audible sound

interface BeatHandle {
  stop: () => void;
}

class CampaignAudioEngine {
  private audioCtx: AudioContext | null = null;
  private beatTimer: number | null = null;
  private currentAudio: HTMLAudioElement | null = null;
  private activeToken = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.audioCtx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      this.audioCtx = new Ctx();
    }
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  public startBeat(style: 'campaign' | 'folk' | 'anthem' = 'campaign', volume = 0.2): BeatHandle {
    this.stopBeat();
    const ctx = this.ensureContext();
    if (!ctx) return { stop: () => {} };

    const bpm = style === 'anthem' ? 92 : style === 'folk' ? 116 : 108;
    const stepMs = (60 / bpm / 2) * 1000;
    let step = 0;

    // Warm harmonium-like chord notes (C major / G / Am / F feel in folk rag)
    const chords = [
      [261.63, 329.63, 392.0],
      [293.66, 369.99, 440.0],
      [220.0, 261.63, 329.63],
      [196.0, 246.94, 293.66],
    ];

    const playStep = () => {
      if (!this.audioCtx || this.audioCtx.state === 'closed') return;
      const now = this.audioCtx.currentTime;
      const barStep = step % 8;

      // Dholak bass hit on 0, 3, 6
      if (barStep === 0 || barStep === 3 || barStep === 6) {
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(barStep === 0 ? 118 : 98, now);
        osc.frequency.exponentialRampToValueAtTime(48, now + 0.14);
        gain.gain.setValueAtTime(volume * 0.85, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.19);
      }

      // Crisp tabla / rim tap on 2, 4, 7
      if (barStep === 2 || barStep === 4 || barStep === 7) {
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(barStep === 4 ? 540 : 420, now);
        osc.frequency.exponentialRampToValueAtTime(210, now + 0.06);
        gain.gain.setValueAtTime(volume * 0.35, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.09);
      }

      // Gentle harmonium melody / chord pad on step 0
      if (barStep === 0) {
        const chord = chords[Math.floor(step / 8) % chords.length];
        for (const freq of chord) {
          const osc = this.audioCtx.createOscillator();
          const gain = this.audioCtx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now);
          gain.gain.setValueAtTime(0.001, now);
          gain.gain.linearRampToValueAtTime(volume * 0.16, now + 0.12);
          gain.gain.exponentialRampToValueAtTime(0.001, now + (stepMs * 7.5) / 1000);
          osc.connect(gain);
          gain.connect(this.audioCtx.destination);
          osc.start(now);
          osc.stop(now + (stepMs * 7.8) / 1000);
        }
      }

      // Flute-like upbeat folk motif on folk style
      if (style === 'folk' && (barStep === 1 || barStep === 3 || barStep === 5)) {
        const melody = [523.25, 587.33, 659.25, 587.33, 523.25, 440.0];
        const freq = melody[step % melody.length];
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(volume * 0.18, now + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.19);
      }

      step += 1;
    };

    playStep();
    this.beatTimer = window.setInterval(playStep, stepMs);
    return { stop: () => this.stopBeat() };
  }

  public stopBeat() {
    if (this.beatTimer !== null) {
      window.clearInterval(this.beatTimer);
      this.beatTimer = null;
    }
  }

  public stopAll() {
    this.activeToken += 1;
    this.stopBeat();
    if (this.currentAudio) {
      this.currentAudio.pause();
      this.currentAudio.src = '';
      this.currentAudio = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  public async playVoiceWithBeat(options: {
    text?: string;
    lines?: Array<{ speaker: string; gender: 'male' | 'female'; text: string; style: string }>;
    voiceMode: 'male' | 'female' | 'duet';
    beatStyle?: 'campaign' | 'folk' | 'anthem';
    cacheKey?: string;
    audioUrl?: string;
    onProgress?: (pct: number) => void;
    onStatus?: (msg: string) => void;
    onEnd?: () => void;
  }): Promise<void> {
    this.stopAll();
    const token = this.activeToken;

    options.onStatus?.('কণ্ঠ ও মিউজিক প্রস্তুত হচ্ছে...');
    this.startBeat(options.beatStyle ?? (options.voiceMode === 'duet' ? 'folk' : 'campaign'), 0.22);

    // 1. If admin uploaded custom audio URL, play it directly
    if (options.audioUrl) {
      const played = await this.playAudioSrc(options.audioUrl, token, options.onProgress);
      if (token === this.activeToken) {
        this.stopBeat();
        options.onEnd?.();
      }
      if (played) return;
    }

    // 2. Try server-side Gemini TTS (returns genuine high-quality Bangla WAV)
    try {
      const res = await fetch('/api/audio/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: options.text,
          lines: options.lines,
          voiceMode: options.voiceMode,
          cacheKey: options.cacheKey,
        }),
      });
      if (token !== this.activeToken) return;
      if (res.ok) {
        const data = (await res.json()) as { audioBase64?: string; mimeType?: string };
        if (data.audioBase64 && token === this.activeToken) {
          options.onStatus?.('সাউন্ড ও কণ্ঠ চলছে');
          const src = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
          await this.playAudioSrc(src, token, options.onProgress);
          if (token === this.activeToken) {
            this.stopBeat();
            options.onProgress?.(100);
            options.onEnd?.();
          }
          return;
        }
      }
    } catch {
      // Fallback to browser speech synthesis over the rhythmic beat
    }

    if (token !== this.activeToken) return;

    // 3. Always-audible Web Speech + live rhythmic beat fallback
    options.onStatus?.('সাউন্ড ও কণ্ঠ চলছে');
    const segments: Array<{ speaker: string; gender: 'male' | 'female'; text: string }> =
      options.lines && options.lines.length > 0
        ? options.lines
        : [{ speaker: 'কণ্ঠ', gender: options.voiceMode === 'female' ? 'female' : 'male', text: options.text || '' }];

    await this.speakSegments(segments, token, options.onProgress);

    if (token === this.activeToken) {
      this.stopBeat();
      options.onProgress?.(100);
      options.onEnd?.();
    }
  }

  private playAudioSrc(src: string, token: number, onProgress?: (pct: number) => void): Promise<boolean> {
    return new Promise((resolve) => {
      const audio = new Audio(src);
      audio.volume = 1;
      this.currentAudio = audio;
      audio.ontimeupdate = () => {
        if (token !== this.activeToken) return;
        if (audio.duration > 0) {
          onProgress?.(Math.min(100, Math.round((audio.currentTime / audio.duration) * 100)));
        }
      };
      audio.onended = () => resolve(true);
      audio.onerror = () => resolve(false);
      audio.play().catch(() => resolve(false));
    });
  }

  private speakSegments(
    segments: Array<{ text: string; gender: 'male' | 'female' }>,
    token: number,
    onProgress?: (pct: number) => void,
  ): Promise<void> {
    return new Promise((resolve) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        // Keep joyful rhythmic beat playing for 8 seconds even if browser lacks TTS
        let elapsed = 0;
        const t = globalThis.setInterval(() => {
          if (token !== this.activeToken) {
            globalThis.clearInterval(t);
            resolve();
            return;
          }
          elapsed += 400;
          onProgress?.(Math.min(100, Math.round((elapsed / 8000) * 100)));
          if (elapsed >= 8000) {
            globalThis.clearInterval(t);
            resolve();
          }
        }, 400);
        return;
      }

      const synth = window.speechSynthesis;
      const voices = synth.getVoices();
      const bnVoice = voices.find((v) => v.lang.toLowerCase().startsWith('bn'));

      let idx = 0;
      const speakNext = () => {
        if (token !== this.activeToken || idx >= segments.length) {
          resolve();
          return;
        }
        const seg = segments[idx];
        const utter = new SpeechSynthesisUtterance(seg.text);
        utter.lang = bnVoice?.lang || 'bn-BD';
        if (bnVoice) utter.voice = bnVoice;
        utter.pitch = seg.gender === 'female' ? 1.25 : 0.88;
        utter.rate = 0.96;

        let settled = false;
        const fallbackTimer = window.setTimeout(() => {
          if (!settled) {
            settled = true;
            idx += 1;
            onProgress?.(Math.round((idx / segments.length) * 100));
            speakNext();
          }
        }, Math.max(4000, seg.text.length * 90));

        utter.onend = () => {
          window.clearTimeout(fallbackTimer);
          if (!settled) {
            settled = true;
            idx += 1;
            onProgress?.(Math.round((idx / segments.length) * 100));
            speakNext();
          }
        };
        utter.onerror = () => {
          window.clearTimeout(fallbackTimer);
          if (!settled) {
            settled = true;
            idx += 1;
            onProgress?.(Math.round((idx / segments.length) * 100));
            speakNext();
          }
        };

        synth.speak(utter);
      };

      speakNext();
    });
  }
}

export const campaignAudio = new CampaignAudioEngine();
