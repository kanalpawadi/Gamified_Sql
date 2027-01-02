import { useEffect } from 'react';
import { useAuth } from '../auth/AuthContext';
import { PRN_EMAIL_DOMAIN } from '../lib/supabaseClient';
import { ADS } from '../data/ads';

declare global {
  interface Window { adsbygoogle?: unknown[] & { requestNonPersonalizedAds?: number } }
}

const SCRIPT_ID = 'adsense-script';
const adsOn = !!(ADS.publisher && ADS.slot);

/** True once Google's ad script is in this page. Private pages must then start with a full reload. */
export const adScriptLoaded = () => !!document.getElementById(SCRIPT_ID);

/** Lesson ads are for visitors and Google learners. Never for college (PRN) students or teachers. */
export function useMaySeeAds(): boolean {
  const { session, profile, initializing } = useAuth();
  if (initializing) return false;
  if (!session) return true;
  const { app_metadata, email } = session.user;
  return profile?.role === 'student' && app_metadata?.provider === 'google' && !email?.endsWith(`@${PRN_EMAIL_DOMAIN}`);
}

/** One labelled ad. Shows nothing while ads are off. */
export function AdSlot() {
  const maySeeAds = useMaySeeAds();
  return adsOn && maySeeAds ? <AdUnit /> : null;
}

function AdUnit() {
  useEffect(() => {
    const ads = (window.adsbygoogle ??= []);
    ads.requestNonPersonalizedAds = 1; // not based on what people did on other sites
    if (!adScriptLoaded()) {
      const s = document.createElement('script');
      s.id = SCRIPT_ID;
      s.async = true;
      s.crossOrigin = 'anonymous';
      s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-${ADS.publisher}`;
      document.head.append(s);
    }
    try { ads.push({}); } catch { /* an ad problem must never break the lesson */ }
  }, []);
  return (
    <aside className="lp-ad" aria-label="Advertisement">
      <small>Advertisement</small>
      <ins className="adsbygoogle" data-ad-client={`ca-${ADS.publisher}`} data-ad-slot={ADS.slot} data-ad-format="auto" data-full-width-responsive="true" />
    </aside>
  );
}
