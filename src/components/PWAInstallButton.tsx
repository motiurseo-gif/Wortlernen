import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, MoreVertical, Share, Smartphone, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, isMobile, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  // Show button when native install prompt is ready OR on mobile devices (for guided install)
  if (!isInstallable && !isMobile) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        aria-label="Install app on phone"
        className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#0f766e] to-[#0d9488] hover:from-[#115e59] hover:to-[#0f766e] text-white px-3 py-2 text-xs font-semibold shadow-sm transition-all cursor-pointer whitespace-nowrap min-h-[38px]"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>Install</span>
      </button>

      {showGuide &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#07111a]/70 backdrop-blur-xs p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-install-guide-title"
          >
            <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-[#14b8a6]/15 text-[#0f766e] dark:text-[#14b8a6] flex items-center justify-center shrink-0">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h3
                    id="pwa-install-guide-title"
                    className="text-base font-bold text-slate-900 dark:text-slate-100"
                  >
                    Install WortLernen App
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-bengali">
                    ফোনের হোম স্ক্রিনে অ্যাপ হিসেবে যোগ করুন
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install guide"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-teal-50 dark:hover:bg-[#132738] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                <p className="font-bengali">
                  iPhone বা iPad-এ ইনস্টল করতে Safari ব্রাউজার ব্যবহার করুন:
                </p>
                <ol className="space-y-2 text-xs bg-[#f0fdf9] dark:bg-[#07111a] border border-[#cfeae2] dark:border-[#183044] rounded-xl p-3.5">
                  <li className="flex items-start gap-2">
                    <span className="font-bold text-[#0f766e] dark:text-[#14b8a6]">1.</span>
                    <span>
                      নিচের Safari টুলবারে <Share className="w-3.5 h-3.5 inline mx-0.5 text-[#0f766e] dark:text-[#14b8a6]" />{' '}
                      <strong>Share</strong> বাটনে ট্যাপ করুন।
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="font-bold text-[#0f766e] dark:text-[#14b8a6]">2.</span>
                    <span>
                      নিচে স্ক্রল করে <strong>Add to Home Screen</strong> নির্বাচন করুন, তারপর{' '}
                      <strong>Add</strong> চাপুন।
                    </span>
                  </li>
                </ol>
              </div>
            ) : (
              <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                <p className="font-bengali">
                  Android ফোনে ইনস্টল করতে Google Chrome-এ সাইটটি খুলুন:
                </p>
                <ol className="space-y-2 text-xs bg-[#f0fdf9] dark:bg-[#07111a] border border-[#cfeae2] dark:border-[#183044] rounded-xl p-3.5">
                  <li className="flex items-start gap-2">
                    <span className="font-bold text-[#0f766e] dark:text-[#14b8a6]">1.</span>
                    <span>
                      উপরের ডানদিকে <MoreVertical className="w-3.5 h-3.5 inline text-slate-500" />{' '}
                      (<strong>3 dots</strong> মেনু) ট্যাপ করুন।
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="font-bold text-[#0f766e] dark:text-[#14b8a6]">2.</span>
                    <span>
                      <strong>Install app</strong> অথবা <strong>Add to Home screen</strong> ট্যাপ করে{' '}
                      <strong>Install</strong> দিন।
                    </span>
                  </li>
                </ol>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full py-2.5 rounded-xl bg-gradient-to-r from-[#0f766e] to-[#0d9488] hover:from-[#115e59] hover:to-[#0f766e] text-white text-xs font-semibold transition-all cursor-pointer"
            >
              Got it / ঠিক আছে
            </button>
          </div>
        </div>,
          document.body
        )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 md:bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white shadow-lg">
      <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
      Offline Mode — Cached data active
    </div>
  );
};
