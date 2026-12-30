import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { Languages } from 'lucide-react';
import { toBengaliDigits } from '../utils/electionMath';
import { SPRING_UI } from '../components/MotionPrimitives';

export type AppLanguage = 'bn' | 'en';

interface LanguageContextValue {
  lang: AppLanguage;
  setLang: (next: AppLanguage) => void;
  toggleLang: () => void;
  t: (bn: string, en: string) => string;
  n: (value: string | number) => string;
}

const STORAGE_KEY = 'vm-lang';

const LanguageContext = createContext<LanguageContextValue>({
  lang: 'bn',
  setLang: () => {},
  toggleLang: () => {},
  t: (bn) => bn,
  n: (value) => toBengaliDigits(value),
});

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<AppLanguage>(() => {
    if (typeof window === 'undefined') return 'bn';
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === 'en' ? 'en' : 'bn';
  });

  useEffect(() => {
    document.documentElement.lang = lang;
    localStorage.setItem(STORAGE_KEY, lang);
  }, [lang]);

  const value = useMemo<LanguageContextValue>(() => {
    const setLang = (next: AppLanguage) => setLangState(next);
    const toggleLang = () => setLangState((prev) => (prev === 'bn' ? 'en' : 'bn'));
    const t = (bn: string, en: string) => (lang === 'en' ? en : bn);
    const n = (val: string | number) => (lang === 'en' ? String(val) : toBengaliDigits(val));
    return { lang, setLang, toggleLang, t, n };
  }, [lang]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  return useContext(LanguageContext);
}

export function LanguageToggleButton() {
  const { lang, setLang, toggleLang, t } = useLanguage();

  return (
    <>
      {/* Compact single-tap toggle on small mobile */}
      <button
        type="button"
        onClick={toggleLang}
        aria-label={t('Switch language to English', 'ভাষা বাংলায় পরিবর্তন করুন')}
        title={t('Switch to English', 'বাংলায় দেখুন')}
        className="sm:hidden inline-flex items-center justify-center h-8 min-w-[32px] px-2 rounded-full border border-[#E0E7E2] dark:border-[#1D3B2E] bg-white dark:bg-[#0F241C] text-[10px] font-extrabold text-[#006A4E] dark:text-[#18C37D] cursor-pointer shrink-0 transition-colors"
      >
        {lang === 'bn' ? 'EN' : 'বাং'}
      </button>

      {/* Full segmented pill on sm+ screens */}
      <div
        role="group"
        aria-label={t('ভাষা পরিবর্তন করুন', 'Switch language')}
        className="hidden sm:inline-flex items-center p-0.5 rounded-xl border border-[#E0E7E2] dark:border-[#1D3B2E] bg-white dark:bg-[#0F241C] h-9 shrink-0"
      >
        <span className="inline-flex items-center justify-center pl-1.5 pr-1 text-[#51665A] dark:text-[#9CB5A8]">
          <Languages className="w-3.5 h-3.5" aria-hidden="true" />
        </span>
        {([
          { id: 'bn', label: 'বাং' },
          { id: 'en', label: 'EN' },
        ] as const).map((opt) => {
          const active = lang === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              aria-pressed={active}
              onClick={() => setLang(opt.id)}
              className={`relative px-2.5 h-7.5 rounded-lg text-[11px] font-extrabold tracking-tight cursor-pointer transition-colors whitespace-nowrap ${
                active
                  ? 'text-white dark:text-[#081711]'
                  : 'text-[#51665A] dark:text-[#9CB5A8] hover:text-[#132019] dark:hover:text-[#EFF5F1]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="header-lang-pill"
                  transition={SPRING_UI}
                  className="absolute inset-0 rounded-lg bg-[#006A4E] dark:bg-[#18C37D]"
                />
              )}
              <span className="relative z-10">{opt.label}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}
