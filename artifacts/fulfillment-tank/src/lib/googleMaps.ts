// Loads the Google Maps JavaScript SDK once and returns a promise that resolves
// when `window.google.maps` is ready. Safe to call from multiple components —
// subsequent calls return the same in-flight or settled promise.

let loadPromise: Promise<void> | null = null;

export function loadGoogleMaps(): Promise<void> {
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    // Already loaded (e.g. HMR re-run)
    if (typeof window !== "undefined" && window.google?.maps) return;

    // Fetch the API key from our backend (it's public — needed in browser)
    const BASE = import.meta.env.BASE_URL ?? "/";
    const res = await fetch(`${BASE}api/config`);
    if (!res.ok) throw new Error("Failed to fetch Maps config");
    const { mapsApiKey } = await res.json();
    if (!mapsApiKey) throw new Error("GOOGLE_MAPS_API_KEY is not configured");

    // Inject the Maps SDK script
    await new Promise<void>((resolve, reject) => {
      // Guard against double-inject during HMR
      if (document.querySelector('script[data-maps-sdk]')) { resolve(); return; }
      const s = document.createElement("script");
      s.dataset.mapsSdk = "1";
      s.src = `https://maps.googleapis.com/maps/api/js?key=${mapsApiKey}&libraries=places`;
      s.async = true;
      s.defer = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error("Failed to load Google Maps SDK"));
      document.head.appendChild(s);
    });
  })();

  return loadPromise;
}
