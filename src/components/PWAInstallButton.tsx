import React, { useState } from 'react';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'solid' | 'outline';
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'outline',
  className = '',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const baseClass =
    variant === 'solid'
      ? 'inline-flex items-center justify-center gap-2 rounded-lg bg-[#132B4C] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#0E203A] transition-colors whitespace-nowrap shrink-0 min-h-[44px]'
      : 'inline-flex items-center justify-center gap-2 rounded-lg border border-[#D8DFE8] bg-white px-4 py-2.5 text-sm font-medium text-[#0F172A] hover:bg-[#EDF0F5] transition-colors whitespace-nowrap shrink-0 min-h-[44px]';

  if (isInstallable) {
    return (
      <button type="button" onClick={install} className={`${baseClass} ${className}`}>
        <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
        Install app
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`${baseClass} ${className}`}
        >
          <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
          Add to home screen
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/60 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
          >
            <div className="w-full max-w-sm rounded-xl border border-[#D8DFE8] bg-white p-6">
              <div className="flex items-start justify-between gap-4">
                <h3 id="ios-install-title" className="font-display text-lg font-semibold text-[#0F172A]">
                  Install ShiftShield on iPhone or iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close installation guide"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#475569] hover:bg-[#EDF0F5]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <ol className="mt-4 space-y-2 text-sm leading-relaxed text-[#475569]">
                <li>1. Tap the <strong>Share</strong> icon in your Safari toolbar.</li>
                <li>2. Scroll down and select <strong>Add to Home Screen</strong>.</li>
                <li>3. Open ShiftShield from your home screen for offline access.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-lg bg-[#132B4C] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#0E203A] min-h-[44px]"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
