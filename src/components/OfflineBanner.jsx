/**
 * OfflineBanner.jsx
 * 
 * Drop this inside any layout/dashboard wrapper to show a WhatsApp-style
 * "no internet" bar when the device goes offline.
 * 
 * Usage in a dashboard layout:
 *   import OfflineBanner from '@/components/OfflineBanner';
 *   import { useOnlineStatus } from '@/hooks/useOnlineStatus';
 * 
 *   export default function DashboardLayout({ children }) {
 *     const isOnline = useOnlineStatus();
 *     return (
 *       <div>
 *         <OfflineBanner />
 *         {children}
 *       </div>
 *     );
 *   }
 */

import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { WifiOff, Wifi } from 'lucide-react';
import { useState, useEffect } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';

export default function OfflineBanner() {
  const { t } = useLanguage();
  const isOnline = useOnlineStatus();
  const [showReconnected, setShowReconnected] = useState(false);
  const [wasOffline, setWasOffline] = useState(false);

  useEffect(() => {
    if (!isOnline) {
      setWasOffline(true);
    }
    if (isOnline && wasOffline) {
      setShowReconnected(true);
      const timer = setTimeout(() => {
        setShowReconnected(false);
        setWasOffline(false);
      }, 3000); // hide "reconnected" after 3s
      return () => clearTimeout(timer);
    }
  }, [isOnline, wasOffline]);

  if (isOnline && !showReconnected) return null;

  return (
    <div
      className={`
        fixed top-0 left-0 right-0 z-50 flex items-center justify-center gap-2
        px-4 py-2 text-sm font-medium text-white transition-all duration-300
        ${isOnline ? 'bg-green-600' : 'bg-gray-800'}
      `}
      style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
    >
      {isOnline ? (
        <>
          <Wifi size={15} />
          <span>{t('offlineBannerBackOnline')}</span>
        </>
      ) : (
        <>
          <WifiOff size={15} />
          <span>{t('offlineBannerOffline')}</span>
        </>
      )}
    </div>
  );
}
