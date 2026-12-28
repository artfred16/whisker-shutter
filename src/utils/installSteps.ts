/** Which Home Screen steps the web version shows, or null when there is nothing to add it to. */
export function installSteps(e: {
  userAgent: string;
  maxTouchPoints: number;
  /** Already opened from the Home Screen. */
  standalone: boolean;
}): 'apple' | 'android' | null {
  if (e.standalone) return null;
  // Browsers inside other apps can't add anything to the Home Screen.
  if (/FBAN|FBAV|FB_IAB|Messenger|Instagram|; wv\)/.test(e.userAgent)) return null;
  if (/Android/.test(e.userAgent)) return 'android';
  // An iPad says it is a Mac, but has a touch screen.
  const apple = /iPhone|iPad|iPod/.test(e.userAgent) || (/Macintosh/.test(e.userAgent) && e.maxTouchPoints > 1);
  return apple && /Safari\//.test(e.userAgent) ? 'apple' : null;
}
