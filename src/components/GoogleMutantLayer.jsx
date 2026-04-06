import { useEffect, useRef } from "react";
import { useMap } from "react-leaflet";
import L from "leaflet";
import GoogleMutant from "leaflet.gridlayer.googlemutant";

if (typeof L !== "undefined" && L.gridLayer && !L.gridLayer.googleMutant) {
  L.GridLayer.GoogleMutant = GoogleMutant;
  L.gridLayer.googleMutant = function googleMutantFactory(options) {
    return new GoogleMutant(options);
  };
}

function loadGoogleMapsScript(apiKey) {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("no window"));
  }
  if (window.google?.maps?.Map) {
    return Promise.resolve();
  }
  const existing = document.getElementById("google-maps-js");
  if (existing) {
    return new Promise((resolve, reject) => {
      const t = setInterval(() => {
        if (window.google?.maps?.Map) {
          clearInterval(t);
          resolve();
        }
      }, 100);
      setTimeout(() => {
        clearInterval(t);
        reject(new Error("Google Maps timeout"));
      }, 15000);
    });
  }
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.id = "google-maps-js";
    s.async = true;
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&libraries=maps`;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Google Maps script failed"));
    document.head.appendChild(s);
  });
}

/**
 * Подложка Google (спутник и др.). Нужен ключ VITE_GOOGLE_MAPS_API_KEY.
 */
export function GoogleMutantLayer({ mapType = "satellite", apiKey, onError }) {
  const map = useMap();
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  useEffect(() => {
    if (!apiKey) {
      return undefined;
    }
    let layer = null;
    let cancelled = false;

    loadGoogleMapsScript(apiKey)
      .then(() => {
        if (cancelled) {
          return;
        }
        layer = new GoogleMutant({
          type: mapType,
          maxZoom: 21,
        });
        layer.addTo(map);
      })
      .catch(() => {
        if (!cancelled) {
          onErrorRef.current?.();
        }
      });

    return () => {
      cancelled = true;
      if (layer) {
        map.removeLayer(layer);
      }
    };
  }, [map, mapType, apiKey]);

  return null;
}
