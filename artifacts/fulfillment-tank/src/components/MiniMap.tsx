import { useEffect, useRef, useState } from "react";
import { loadGoogleMaps } from "@/lib/googleMaps";

interface Props {
  address: string;
  className?: string;
}

/**
 * Renders a small embedded Google Map for a given address string,
 * with an "Open in Maps" link below it.
 */
export function MiniMap({ address, className = "" }: Props) {
  const mapDivRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!address) return;
    let cancelled = false;

    loadGoogleMaps()
      .then(() => {
        if (cancelled || !mapDivRef.current) return;

        const geocoder = new window.google.maps.Geocoder();
        geocoder.geocode({ address }, (results, status) => {
          if (cancelled || !mapDivRef.current) return;
          if (status !== "OK" || !results?.length) {
            setError(true);
            return;
          }
          const loc = results[0].geometry.location;
          const map = new window.google.maps.Map(mapDivRef.current!, {
            center: loc,
            zoom: 15,
            disableDefaultUI: true,
            zoomControl: true,
            gestureHandling: "cooperative",
            styles: [
              { elementType: "geometry", stylers: [{ color: "#1a1f2e" }] },
              { elementType: "labels.text.fill", stylers: [{ color: "#9ba3b8" }] },
              { elementType: "labels.text.stroke", stylers: [{ color: "#1a1f2e" }] },
              { featureType: "road", elementType: "geometry", stylers: [{ color: "#2d3348" }] },
              { featureType: "road", elementType: "geometry.stroke", stylers: [{ color: "#212639" }] },
              { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#3b4266" }] },
              { featureType: "water", elementType: "geometry", stylers: [{ color: "#0f1623" }] },
              { featureType: "poi", stylers: [{ visibility: "off" }] },
              { featureType: "transit", stylers: [{ visibility: "off" }] },
            ],
          });
          new window.google.maps.Marker({ position: loc, map });
          setLoaded(true);
        });
      })
      .catch(() => setError(true));

    return () => { cancelled = true; };
  }, [address]);

  const mapsUrl = `https://maps.google.com/?q=${encodeURIComponent(address)}`;

  if (error) {
    return (
      <a href={mapsUrl} target="_blank" rel="noopener noreferrer"
        className="text-xs text-violet-400 hover:text-violet-300 underline underline-offset-2 transition-colors">
        Open in Google Maps ↗
      </a>
    );
  }

  return (
    <div className={`space-y-2 ${className}`}>
      <div
        ref={mapDivRef}
        className={`w-full h-40 rounded-xl overflow-hidden border border-white/8 transition-opacity duration-300 ${loaded ? "opacity-100" : "opacity-0"}`}
      />
      {!loaded && (
        <div className="w-full h-40 rounded-xl bg-white/3 border border-white/8 flex items-center justify-center">
          <span className="text-xs text-gray-600">Loading map…</span>
        </div>
      )}
      <a href={mapsUrl} target="_blank" rel="noopener noreferrer"
        className="flex items-center gap-1 text-xs text-violet-400 hover:text-violet-300 transition-colors">
        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"/>
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"/>
        </svg>
        Open in Google Maps
      </a>
    </div>
  );
}
