import { useState, useRef, useEffect, useCallback } from 'react';
import { useIsMobile } from '../utils/useIsMobile';
import { useStore } from '../store/useStore';
import { t } from '../i18n';

export function SplashScreen({ onDone }: { onDone: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const doneRef = useRef(false);
  const [fading, setFading] = useState(false);
  const isMobile = useIsMobile();
  const lang = useStore((s) => s.language);

  const finish = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    setFading(true);
    setTimeout(onDone, 280);
  }, [onDone]);

  useEffect(() => {
    const video = videoRef.current;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') finish();
    };
    window.addEventListener('keydown', onKey);
    if (video) {
      video.addEventListener('ended', finish);
      video.addEventListener('error', finish);
      video.play().catch(() => {});
    }
    const fallback = setTimeout(finish, 8000);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (video) {
        video.removeEventListener('ended', finish);
        video.removeEventListener('error', finish);
      }
      clearTimeout(fallback);
    };
  }, [finish]);

  const videoSrc = isMobile
    ? '/Ketharune splash screen mobile.mp4'
    : '/Ketharune splash screen.mp4';

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-[9999] flex flex-col bg-black transition-opacity duration-300"
      style={{ top: 'var(--titlebar-h, 0px)', opacity: fading ? 0 : 1, pointerEvents: fading ? 'none' : 'auto' }}
    >
      <div className="relative flex-1 flex items-center justify-center overflow-hidden cursor-pointer" onClick={finish}>
        <video
          ref={videoRef}
          src={videoSrc}
          autoPlay
          muted
          playsInline
          className="w-full h-full object-contain"
        />
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); finish(); }}
          className="absolute bottom-6 right-6 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white/80 text-xs backdrop-blur-md border border-white/15 transition-colors"
        >
          {t(lang, 'Пропустить')}
        </button>
      </div>
    </div>
  );
}
