import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CONFIG, STORAGE_DRAWER, POLYGON_LAYERS, getPolygonFlyTarget } from "./config.js";
import { parseCoordInput, buildLegendUrl } from "./utils/coords.js";
import { fetchWmsLayerLatLonBBox } from "./utils/wmsLayerExtent.js";
import { ChodakMap } from "./components/ChodakMap.jsx";

const BASE_OPTIONS = [
  { value: "osm", label: "Схема", hint: "OpenStreetMap" },
  { value: "cartoLight", label: "Светлая", hint: "Carto" },
  { value: "cartoDark", label: "Тёмная", hint: "Carto" },
  { value: "googleSat", label: "Спутник", hint: "Google" },
  { value: "openTopo", label: "Рельеф", hint: "OpenTopoMap" },
];

const GOOGLE_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "";

function useToast() {
  const [message, setMessage] = useState(null);
  const timerRef = useRef(null);

  const showToast = useCallback((text) => {
    setMessage(text);
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }
    timerRef.current = setTimeout(() => setMessage(null), 4200);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  return { message, showToast };
}

export default function App() {
  const coordRef = useRef(null);

  const [baseKey, setBaseKey] = useState("osm");
  const [basemapVisible, setBasemapVisible] = useState(true);
  const [polygonId, setPolygonId] = useState(POLYGON_LAYERS[0]?.id ?? "chodak");
  const [masterPlanOn, setMasterPlanOn] = useState(true);
  const [identifyOn, setIdentifyOn] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_DRAWER) === "1";
    } catch {
      return false;
    }
  });
  const [coordInput, setCoordInput] = useState("");
  const [serviceMessage, setServiceMessage] = useState("GeoServer: подключено");
  const [serviceVariant, setServiceVariant] = useState("ok");
  const [markerPosition, setMarkerPosition] = useState(null);
  const [flyTarget, setFlyTarget] = useState(null);
  const flyTokenRef = useRef(0);
  const [locating, setLocating] = useState(false);
  const [legendHintVisible, setLegendHintVisible] = useState(true);
  const [legendImageVisible, setLegendImageVisible] = useState(false);
  const [legendFallback, setLegendFallback] = useState(false);
  const [legendNonce, setLegendNonce] = useState(0);

  const { message: toastMessage, showToast } = useToast();

  const activePolygon = useMemo(
    () => POLYGON_LAYERS.find((p) => p.id === polygonId) || POLYGON_LAYERS[0],
    [polygonId]
  );

  const legendSrc = useMemo(
    () =>
      activePolygon
        ? `${buildLegendUrl(activePolygon.wmsUrl, activePolygon.layerName)}&_=${legendNonce}`
        : "",
    [activePolygon, legendNonce]
  );

  useEffect(() => {
    setLegendHintVisible(true);
    setLegendImageVisible(false);
    setLegendFallback(false);
  }, [polygonId, legendSrc]);

  const persistDrawer = useCallback((open) => {
    try {
      if (open) {
        localStorage.setItem(STORAGE_DRAWER, "1");
      } else {
        localStorage.removeItem(STORAGE_DRAWER);
      }
    } catch {
      /* ignore */
    }
  }, []);

  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
    persistDrawer(false);
  }, [persistDrawer]);

  const toggleDrawer = useCallback(() => {
    setDrawerOpen((o) => {
      const next = !o;
      persistDrawer(next);
      return next;
    });
  }, [persistDrawer]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") {
        closeDrawer();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [closeDrawer]);

  const requestFly = useCallback((lat, lng, zoom) => {
    flyTokenRef.current += 1;
    setFlyTarget({
      lat,
      lng,
      zoom,
      token: flyTokenRef.current,
    });
  }, []);

  const requestFitBounds = useCallback((southWest, northEast) => {
    flyTokenRef.current += 1;
    setFlyTarget({
      bounds: [southWest, northEast],
      token: flyTokenRef.current,
    });
  }, []);

  const polygonExtentAbortRef = useRef(null);

  const handlePolygonSelectChange = useCallback(
    (e) => {
      const newId = e.target.value;
      setPolygonId(newId);
      setLegendNonce((n) => n + 1);
      setMarkerPosition(null);

      const layer = POLYGON_LAYERS.find((p) => p.id === newId);
      if (!layer) {
        return;
      }

      polygonExtentAbortRef.current?.abort();
      const ac = new AbortController();
      polygonExtentAbortRef.current = ac;

      void (async () => {
        try {
          const bbox = await fetchWmsLayerLatLonBBox(layer.wmsUrl, layer.layerName, {
            signal: ac.signal,
          });
          if (ac.signal.aborted) {
            return;
          }
          if (bbox) {
            requestFitBounds([bbox.south, bbox.west], [bbox.north, bbox.east]);
            return;
          }
        } catch {
          if (ac.signal.aborted) {
            return;
          }
        }
        const { lat, lng, zoom } = getPolygonFlyTarget(layer);
        requestFly(lat, lng, zoom);
      })();
    },
    [requestFitBounds, requestFly]
  );

  const goToCoord = useCallback(
    (lat, lng, withToast) => {
      setMarkerPosition([lat, lng]);
      requestFly(lat, lng, undefined);
      if (withToast) {
        showToast("Переход к точке выполнен.");
      }
    },
    [requestFly, showToast]
  );

  const onWmsLoading = useCallback(() => {
    setServiceVariant("loading");
    setServiceMessage("GeoServer: загрузка…");
  }, []);

  const onWmsLoad = useCallback(() => {
    setServiceVariant("ok");
    setServiceMessage("GeoServer: подключено");
  }, []);

  const onWmsError = useCallback(() => {
    setServiceVariant("error");
    setServiceMessage("GeoServer: недоступен");
    showToast("Тайлы WMS не загрузились. Проверьте сервер и сеть.");
  }, [showToast]);

  const onGoogleFallback = useCallback(() => {
    showToast("Спутник Google: проверьте ключ VITE_GOOGLE_MAPS_API_KEY в .env");
  }, [showToast]);

  const applyCoordFromInput = useCallback(() => {
    const parsed = parseCoordInput(coordInput);
    if (!parsed) {
      showToast("Введите две координаты: широта и долгота, через запятую или пробел.");
      return;
    }
    goToCoord(parsed[0], parsed[1], true);
  }, [coordInput, goToCoord, showToast]);

  const onHome = useCallback(() => {
    setMarkerPosition(null);
    requestFly(CONFIG.center[0], CONFIG.center[1], CONFIG.zoom);
    showToast("Вид сброшен к району по умолчанию.");
  }, [requestFly, showToast]);

  const onLocate = useCallback(() => {
    if (!navigator.geolocation) {
      showToast("Геолокация не поддерживается браузером.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const { latitude, longitude } = pos.coords;
        goToCoord(latitude, longitude, false);
        showToast("Позиция определена.");
      },
      () => {
        setLocating(false);
        showToast("Не удалось получить координаты. Проверьте разрешения браузера.");
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  }, [goToCoord, showToast]);

  const statusChipClass =
    serviceVariant === "loading"
      ? "status-chip status-chip--warn"
      : serviceVariant === "error"
        ? "status-chip status-chip--err"
        : "status-chip";

  useEffect(() => {
    const el = coordRef.current;
    if (el) {
      el.textContent = `Шир.: ${CONFIG.center[0].toFixed(5)}, долг.: ${CONFIG.center[1].toFixed(5)}`;
    }
  }, []);

  return (
    <div className="app-shell map-ui">
      <ChodakMap
        baseKey={baseKey}
        basemapVisible={basemapVisible}
        masterPlanOn={masterPlanOn}
        identifyOn={identifyOn}
        wmsUrl={activePolygon.wmsUrl}
        wmsLayerName={activePolygon.layerName}
        markerPosition={markerPosition}
        flyTarget={flyTarget}
        coordRef={coordRef}
        googleApiKey={GOOGLE_KEY}
        onGoogleFail={onGoogleFallback}
        onWmsLoading={onWmsLoading}
        onWmsLoad={onWmsLoad}
        onWmsError={onWmsError}
        onHome={onHome}
        onLocate={onLocate}
        locating={locating}
      />

      <header className="map-ui__top">
        <div className="map-ui__header-row">
          <button
            type="button"
            className="map-ui__burger-btn"
            aria-label="Меню слоёв и легенды"
            aria-controls="map-drawer"
            aria-expanded={drawerOpen}
            onClick={toggleDrawer}
          >
            <span className="map-ui__burger-lines" aria-hidden>
              <span />
              <span />
              <span />
            </span>
          </button>

          <div className="map-ui__header-card">
            <div className="map-ui__logo map-ui__logo--in-card" aria-hidden="false">
              <span className="map-ui__logo-mark">CP</span>
              <div className="map-ui__logo-text">
                <span className="map-ui__logo-name">Chodak</span>
                <span className="map-ui__logo-tag">Генеральный план</span>
              </div>
            </div>
            <div className="map-ui__header-divider" aria-hidden="true" />
            <div className="map-ui__search-pill" role="search">
              <label className="map-ui__search-label" htmlFor="coordInput">
                Поиск по координатам
              </label>
              <input
                id="coordInput"
                className="map-ui__search-input"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                placeholder="Широта, долгота"
                value={coordInput}
                onChange={(e) => setCoordInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    applyCoordFromInput();
                  }
                }}
              />
              <button type="button" className="map-ui__search-btn" onClick={applyCoordFromInput}>
                Найти
              </button>
            </div>
          </div>
        </div>
      </header>

      <div
        className={`drawer-backdrop${drawerOpen ? " drawer-backdrop--open" : ""}`}
        aria-hidden={!drawerOpen}
        onClick={closeDrawer}
      />

      <aside
        id="map-drawer"
        className={`drawer${drawerOpen ? " drawer--open" : ""}`}
        aria-hidden={!drawerOpen}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="drawer__header">
          <div className="map-ui__logo map-ui__logo--compact">
            <span className="map-ui__logo-mark">CP</span>
            <div className="map-ui__logo-text">
              <span className="map-ui__logo-name">Chodak</span>
              <span className="map-ui__logo-tag">Web GIS</span>
            </div>
          </div>
          <button
            type="button"
            className="drawer__close"
            aria-label="Закрыть панель"
            onClick={closeDrawer}
          >
            ×
          </button>
        </div>

        <div className="drawer__scroll">
          <section className="drawer__section drawer__section--server">
            <h2 className="drawer__section-title">GeoServer</h2>
            <div className={`drawer__status ${statusChipClass}`}>
              <span className="status-dot" aria-hidden="true" />
              <span>{serviceMessage}</span>
            </div>
          </section>

          <section className="drawer__section">
            <h2 className="drawer__section-title">Подложка</h2>
            <div className="drawer__toggle-row">
              <span className="drawer__toggle-label" id="basemap-toggle-label">
                Показать подложку
              </span>
              <label className="toggle toggle--sm" htmlFor="basemapVisibleToggle">
                <input
                  id="basemapVisibleToggle"
                  type="checkbox"
                  checked={basemapVisible}
                  onChange={(e) => setBasemapVisible(e.target.checked)}
                  aria-labelledby="basemap-toggle-label"
                />
                <span className="slider" />
              </label>
            </div>
            <p className="drawer__hint">
              {basemapVisible
                ? "Скрывайте подложку, чтобы смотреть только WMS на нейтральном фоне."
                : "Подложка скрыта — виден только слой плана (если включён)."}
            </p>
            <div className={`base-layer-list${basemapVisible ? "" : " base-layer-list--disabled"}`}>
              {BASE_OPTIONS.map((opt) => (
                <label key={opt.value} className="radio-row">
                  <input
                    type="radio"
                    name="basemap"
                    value={opt.value}
                    disabled={!basemapVisible}
                    checked={baseKey === opt.value}
                    onChange={() => setBaseKey(opt.value)}
                  />
                  <span>
                    {opt.label}
                    <small>{opt.hint}</small>
                  </span>
                </label>
              ))}
            </div>
          </section>

          <section className="drawer__section">
            <h2 className="drawer__section-title">Полигон / план</h2>
            <label className="map-ui__select-label" htmlFor="polygonSelect">
              Активный слой
            </label>
            <select
              id="polygonSelect"
              className="map-ui__select"
              value={polygonId}
              onChange={handlePolygonSelectChange}
            >
              {POLYGON_LAYERS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
            <p className="map-ui__select-hint">{activePolygon?.description}</p>
            <div className="layer-item">
              <div className="layer-meta">
                <p className="layer-name">Генплан (WMS)</p>
                <p className="layer-desc">
                  {activePolygon.layerName} ·{" "}
                  {activePolygon.wmsUrl.replace(/^https?:\/\//, "").split("/")[0]}
                </p>
              </div>
              <label className="toggle" aria-label="Показать WMS">
                <input
                  type="checkbox"
                  checked={masterPlanOn}
                  onChange={(e) => setMasterPlanOn(e.target.checked)}
                />
                <span className="slider" />
              </label>
            </div>
            <div className="drawer__toggle-row">
              <span className="drawer__toggle-label" id="identify-toggle-label">
                Идентификация по клику
              </span>
              <label className="toggle toggle--sm" htmlFor="identifyToggle">
                <input
                  id="identifyToggle"
                  type="checkbox"
                  checked={identifyOn}
                  disabled={!masterPlanOn}
                  onChange={(e) => setIdentifyOn(e.target.checked)}
                  aria-labelledby="identify-toggle-label"
                />
                <span className="slider" />
              </label>
            </div>
            <p className="drawer__hint">
              {masterPlanOn
                ? identifyOn
                  ? "Клик по карте запрашивает атрибуты объекта WMS (GetFeatureInfo) во всплывающем окне."
                  : "Включите переключатель, чтобы смотреть атрибуты по клику."
                : "Включите слой генплана, чтобы использовать идентификацию."}
            </p>
          </section>

          <section className="drawer__section drawer__section--legend">
            <h2 className="drawer__section-title">Легенда</h2>
            <p className="drawer__legend-sub">{activePolygon.label}</p>
            <div className="legend-dynamic-wrap legend-dynamic-wrap--drawer">
              <div className="legend-frame">
                <img
                  key={polygonId}
                  className="legend-image legend-image--drawer"
                  src={legendSrc}
                  alt=""
                  hidden={!legendImageVisible}
                  onLoad={() => {
                    setLegendHintVisible(false);
                    setLegendImageVisible(true);
                    setLegendFallback(false);
                  }}
                  onError={() => {
                    setLegendHintVisible(false);
                    setLegendImageVisible(false);
                    setLegendFallback(true);
                  }}
                />
                {legendHintVisible ? (
                  <p className="legend-hint legend-hint--drawer muted">Загрузка легенды…</p>
                ) : null}
              </div>
            </div>
            {legendFallback ? (
              <div className="legend-fallback legend-fallback--drawer">
                <div className="legend-item">
                  <span className="legend-swatch swatch-primary" /> Зоны
                </div>
                <div className="legend-item">
                  <span className="legend-swatch swatch-secondary" /> Линии
                </div>
                <div className="legend-item">
                  <span className="legend-swatch swatch-outline" /> Границы
                </div>
              </div>
            ) : null}
            <p className="drawer__legend-note">
              Легенда из GeoServer (GetLegendGraphic). При ошибке подставляется запасной список.
            </p>
          </section>
        </div>
      </aside>

      <footer className="map-ui__footer">
        <span className="map-ui__footer-hint">Курсор</span>
        <span ref={coordRef} id="coordinates" className="coord map-ui__coord" />
      </footer>

      {toastMessage ? (
        <div className="toast map-ui__toast" role="status" aria-live="polite">
          {toastMessage}
        </div>
      ) : null}

      {!GOOGLE_KEY && baseKey === "googleSat" ? (
        <div className="map-ui__banner" role="note">
          Добавьте в корень проекта файл <code>.env</code> с{" "}
          <code>VITE_GOOGLE_MAPS_API_KEY=ваш_ключ</code> — иначе показан запасной спутник (Esri).
        </div>
      ) : null}
    </div>
  );
}
