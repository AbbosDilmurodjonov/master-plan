import L from "leaflet";
import { createPortal } from "react-dom";
import { memo, useEffect, useMemo, useRef } from "react";
import {
  CircleMarker,
  MapContainer,
  TileLayer,
  WMSTileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";
import { CONFIG, BASE_LAYERS } from "../config.js";
import { GoogleMutantLayer } from "./GoogleMutantLayer.jsx";
import { escapeHtml, fetchWmsFeatureInfo } from "../utils/wmsGetFeatureInfo.js";

function CursorCoords({ coordRef }) {
  useMapEvents({
    mousemove(e) {
      const el = coordRef?.current;
      if (el) {
        el.textContent = `Шир.: ${e.latlng.lat.toFixed(5)}, долг.: ${e.latlng.lng.toFixed(5)}`;
      }
    },
  });
  return null;
}

function WmsIdentifyClick({ enabled, wmsUrl, layerName }) {
  const map = useMap();
  const abortRef = useRef(null);
  const popupRef = useRef(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (popupRef.current) {
        map.closePopup(popupRef.current);
        popupRef.current = null;
      }
    };
  }, [map]);

  useMapEvents({
    async click(e) {
      if (!enabled || !wmsUrl || !layerName) {
        return;
      }

      abortRef.current?.abort();
      const ac = new AbortController();
      abortRef.current = ac;

      if (popupRef.current) {
        map.closePopup(popupRef.current);
        popupRef.current = null;
      }

      const popup = L.popup({
        maxWidth: 360,
        autoPanPaddingTopLeft: [16, 72],
        autoPanPaddingBottomRight: [16, 56],
        className: "gfi-leaflet-popup",
      })
        .setLatLng(e.latlng)
        .setContent('<p class="gfi-loading">Загрузка атрибутов…</p>')
        .openOn(map);

      popupRef.current = popup;

      try {
        const { html } = await fetchWmsFeatureInfo(map, wmsUrl, layerName, e.latlng, {
          signal: ac.signal,
        });
        if (ac.signal.aborted) {
          return;
        }
        popup.setContent(html);
        popup.update();
      } catch (err) {
        if (err?.name === "AbortError" || ac.signal.aborted) {
          return;
        }
        const msg = err?.message || String(err);
        popup.setContent(
          `<div class="gfi-popup"><p class="gfi-popup__err">${escapeHtml(msg)}</p><p class="gfi-popup__hint">Проверьте CORS в GeoServer для этого сайта и доступность сервера.</p></div>`
        );
        popup.update();
      }
    },
  });

  return null;
}

function MapToolbox({ onHome, onLocate, locating }) {
  const map = useMap();

  // Рендер вне .leaflet-container: иначе нативные слушатели Leaflet получают клик раньше React,
  // а L.DomEvent.stopPropagation на панели ломает делегирование onClick на корне.
  const portalTarget =
    typeof document !== "undefined"
      ? document.querySelector(".app-shell.map-ui") ?? document.body
      : null;

  if (!portalTarget) {
    return null;
  }

  return createPortal(
    <div className="map-ui__toolstack" role="toolbar" aria-label="Масштаб и навигация">
      <button
        type="button"
        className="map-ui__toolstack-btn"
        onClick={() => map.zoomIn()}
        aria-label="Приблизить"
      >
        +
      </button>
      <button
        type="button"
        className="map-ui__toolstack-btn"
        onClick={() => map.zoomOut()}
        aria-label="Отдалить"
      >
        −
      </button>
      <span className="map-ui__toolstack-divider" aria-hidden="true" />
      <button type="button" className="map-ui__toolstack-btn" onClick={onHome} aria-label="Вид по умолчанию">
        ⌂
      </button>
      <button
        type="button"
        className="map-ui__toolstack-btn"
        onClick={onLocate}
        disabled={locating}
        aria-label="Моё местоположение"
      >
        ◎
      </button>
    </div>,
    portalTarget
  );
}

function FlyToController({ flyTarget }) {
  const map = useMap();
  const prevToken = useRef(null);

  useEffect(() => {
    if (!flyTarget) {
      return;
    }
    if (flyTarget.token === prevToken.current) {
      return;
    }
    prevToken.current = flyTarget.token;

    if (
      flyTarget.bounds &&
      Array.isArray(flyTarget.bounds) &&
      flyTarget.bounds.length === 2
    ) {
      const b = L.latLngBounds(flyTarget.bounds);
      if (b.isValid()) {
        map.flyToBounds(b, {
          padding: [28, 28],
          maxZoom: CONFIG.maxZoom,
          duration: 0.85,
        });
      }
      return;
    }

    if (flyTarget.lat == null || flyTarget.lng == null) {
      return;
    }
    const z =
      flyTarget.zoom !== undefined && flyTarget.zoom !== null
        ? flyTarget.zoom
        : Math.max(map.getZoom(), 15);
    map.flyTo([flyTarget.lat, flyTarget.lng], z, { duration: 0.85 });
  }, [flyTarget, map]);

  return null;
}

function BaseLayerContent({ baseKey, googleApiKey, onGoogleFail, visible }) {
  const base = BASE_LAYERS[baseKey] || BASE_LAYERS.osm;

  const tileProps = useMemo(() => {
    if (base.kind !== "xyz") {
      return null;
    }
    const p = {
      url: base.url,
      attribution: base.attribution,
      maxZoom: base.maxZoom,
    };
    if (base.subdomains) {
      p.subdomains = base.subdomains;
    }
    return p;
  }, [base]);

  if (visible === false) {
    return null;
  }

  if (base.kind === "google") {
    if (!googleApiKey) {
      return (
        <TileLayer
          url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
          attribution="Esri (нет ключа Google)"
          maxZoom={19}
        />
      );
    }
    return (
      <GoogleMutantLayer
        mapType={base.mapType || "satellite"}
        apiKey={googleApiKey}
        onError={onGoogleFail}
      />
    );
  }

  return <TileLayer key={baseKey} {...tileProps} />;
}

function WmsOverlay({
  enabled,
  wmsUrl,
  layerName,
  onWmsLoading,
  onWmsLoad,
  onWmsError,
}) {
  if (!enabled) {
    return null;
  }

  return (
    <WMSTileLayer
      key={wmsUrl}
      url={wmsUrl}
      params={{
        layers: layerName,
        format: "image/png",
        transparent: true,
        version: "1.1.1",
      }}
      updateWhenIdle
      updateWhenZooming={false}
      attribution="Генплан"
      eventHandlers={{
        loading: onWmsLoading,
        load: onWmsLoad,
        tileerror: onWmsError,
      }}
    />
  );
}

function ChodakMapInner({
  baseKey,
  basemapVisible,
  masterPlanOn,
  identifyOn,
  wmsUrl,
  wmsLayerName,
  markerPosition,
  flyTarget,
  coordRef,
  googleApiKey,
  onGoogleFail,
  onWmsLoading,
  onWmsLoad,
  onWmsError,
  onHome,
  onLocate,
  locating,
}) {
  const identifyActive = Boolean(identifyOn && masterPlanOn && wmsUrl && wmsLayerName);

  return (
    <>
      <BaseLayerContent
        baseKey={baseKey}
        googleApiKey={googleApiKey}
        onGoogleFail={onGoogleFail}
        visible={basemapVisible}
      />
      <WmsOverlay
        enabled={masterPlanOn}
        wmsUrl={wmsUrl}
        layerName={wmsLayerName}
        onWmsLoading={onWmsLoading}
        onWmsLoad={onWmsLoad}
        onWmsError={onWmsError}
      />
      <WmsIdentifyClick enabled={identifyActive} wmsUrl={wmsUrl} layerName={wmsLayerName} />
      <MapToolbox onHome={onHome} onLocate={onLocate} locating={locating} />
      <CursorCoords coordRef={coordRef} />
      <FlyToController flyTarget={flyTarget} />
      {markerPosition ? (
        <CircleMarker
          center={markerPosition}
          radius={7}
          pathOptions={{
            color: "#2563eb",
            weight: 2,
            fillColor: "#93c5fd",
            fillOpacity: 0.45,
          }}
        />
      ) : null}
    </>
  );
}

function ChodakMapComponent({
  baseKey,
  basemapVisible,
  masterPlanOn,
  identifyOn = true,
  wmsUrl,
  wmsLayerName,
  markerPosition,
  flyTarget,
  coordRef,
  googleApiKey,
  onGoogleFail,
  onWmsLoading,
  onWmsLoad,
  onWmsError,
  onHome,
  onLocate,
  locating,
}) {
  return (
    <MapContainer
      className={`map${basemapVisible === false ? " map--no-basemap" : ""}`}
      center={CONFIG.center}
      zoom={CONFIG.zoom}
      minZoom={CONFIG.minZoom}
      maxZoom={CONFIG.maxZoom}
      zoomControl={false}
      scrollWheelZoom
    >
      <ChodakMapInner
        baseKey={baseKey}
        basemapVisible={basemapVisible}
        masterPlanOn={masterPlanOn}
        identifyOn={identifyOn}
        wmsUrl={wmsUrl}
        wmsLayerName={wmsLayerName}
        markerPosition={markerPosition}
        flyTarget={flyTarget}
        coordRef={coordRef}
        googleApiKey={googleApiKey}
        onGoogleFail={onGoogleFail}
        onWmsLoading={onWmsLoading}
        onWmsLoad={onWmsLoad}
        onWmsError={onWmsError}
        onHome={onHome}
        onLocate={onLocate}
        locating={locating}
      />
    </MapContainer>
  );
}

export const ChodakMap = memo(ChodakMapComponent);
