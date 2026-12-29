import React from 'react';
import { BRAND_INFO } from '../types/app';

interface State {
  hasError: boolean; message?: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  public state: State = { hasError: false };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || String(error) };
  }

  public componentDidCatch(error: Error) {
    console.error('UI ErrorBoundary:', error.message);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#FFF8EC] dark:bg-[#0B1F17]">
          <div className="max-w-md w-full rounded-3xl bg-white dark:bg-[#122B21] p-8 text-center border border-[#DCE6DE] dark:border-[#214738] shadow-sm">
            <h1 className="text-2xl font-extrabold text-[#D32F2F] mb-3">দুঃখিত, একটু সমস্যা হয়েছে</h1>
            <p className="text-[#555555] dark:text-[#B6C7BE] mb-6">
              পেজটি আবার রিলোড করে দেখুন। সমস্যা থাকলে কল করুন: {BRAND_INFO.phonePrimary}
            </p><p style={{fontSize:12,wordBreak:'break-word'}}>{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-full bg-[#006A4E] text-white font-bold px-6 py-3 min-h-[48px] hover:bg-[#00523C] transition cursor-pointer"
            >
              আবার চালু করুন
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
