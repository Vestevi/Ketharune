import { useEffect, useState } from 'react';

const MOBILE_QUERY = '(max-width: 900px)';

export function isNativeMobilePlatform(): boolean {
  return typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(navigator.userAgent);
}

function detect(): boolean {
  if (isNativeMobilePlatform()) return true;
  if (typeof window !== 'undefined') {
    if (window.matchMedia && window.matchMedia(MOBILE_QUERY).matches) return true;
    if (window.innerWidth && window.innerWidth <= 900) return true;
  }
  return false;
}

export function useIsMobile(): boolean {
  const [mobile, setMobile] = useState<boolean>(detect);
  useEffect(() => {
    const onChange = () => setMobile(detect());
    if (window.matchMedia) {
      const mq = window.matchMedia(MOBILE_QUERY);
      mq.addEventListener('change', onChange);
      window.addEventListener('resize', onChange);
      return () => {
        mq.removeEventListener('change', onChange);
        window.removeEventListener('resize', onChange);
      };
    }
    window.addEventListener('resize', onChange);
    return () => window.removeEventListener('resize', onChange);
  }, []);
  return mobile;
}