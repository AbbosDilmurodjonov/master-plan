import L from "leaflet";

/**
 * BBOX и SRS как у Leaflet WMS (EPSG:3857), чтобы совпадало с отрисовкой тайлов.
 */
function buildParams3857(map, latlng) {
  const size = map.getSize();
  const point = map.latLngToContainerPoint(latlng);
  const x = Math.floor(point.x);
  const y = Math.floor(point.y);
  if (x < 0 || y < 0 || x >= size.x || y >= size.y) {
    return null;
  }

  const crs = map.options.crs || L.CRS.EPSG3857;
  const b = map.getBounds();
  const sw = crs.project(b.getSouthWest());
  const ne = crs.project(b.getNorthEast());
  const minx = Math.min(sw.x, ne.x);
  const miny = Math.min(sw.y, ne.y);
  const maxx = Math.max(sw.x, ne.x);
  const maxy = Math.max(sw.y, ne.y);
  const bbox = `${minx},${miny},${maxx},${maxy}`;

  return {
    bbox,
    width: size.x,
    height: size.y,
    x,
    y,
  };
}

export function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatJsonFeatures(data, layerLabel) {
  const features = data?.features;
  if (!Array.isArray(features) || features.length === 0) {
    return `<div class="gfi-popup"><p class="gfi-popup__empty">В этой точке объекты слоя не найдены.</p></div>`;
  }

  let html = `<div class="gfi-popup"><p class="gfi-popup__layer">${escapeHtml(layerLabel)}</p>`;
  features.forEach((f, idx) => {
    const props = f.properties || {};
    const keys = Object.keys(props);
    html += `<div class="gfi-popup__feature"><p class="gfi-popup__feature-title">Объект ${idx + 1}</p>`;
    if (keys.length === 0) {
      html += "<p class=\"gfi-popup__empty\">Нет атрибутов</p>";
    } else {
      html += "<table class=\"gfi-popup__table\">";
      keys.forEach((k) => {
        const v = props[k];
        const display = v === null || v === undefined ? "—" : String(v);
        html += `<tr><th>${escapeHtml(k)}</th><td>${escapeHtml(display)}</td></tr>`;
      });
      html += "</table>";
    }
    html += "</div>";
  });
  html += "</div>";
  return html;
}

function formatPlainText(text, layerLabel) {
  const t = (text || "").trim();
  if (!t || /^no features?/i.test(t) || t === "{}") {
    return `<div class="gfi-popup"><p class="gfi-popup__empty">В этой точке объекты слоя не найдены.</p></div>`;
  }
  return `<div class="gfi-popup"><p class="gfi-popup__layer">${escapeHtml(layerLabel)}</p><pre class="gfi-popup__pre">${escapeHtml(t)}</pre></div>`;
}

/**
 * Запрос GetFeatureInfo к GeoServer WMS 1.1.1.
 */
export async function fetchWmsFeatureInfo(map, wmsUrl, layerName, latlng, options = {}) {
  const geom = buildParams3857(map, latlng);
  if (!geom) {
    return { html: '<div class="gfi-popup"><p class="gfi-popup__empty">Клик вне области карты.</p></div>' };
  }

  const base = wmsUrl.split("?")[0];
  const featureCount = options.featureCount ?? 10;
  const infoFormat = options.infoFormat ?? "application/json";

  const params = new URLSearchParams({
    SERVICE: "WMS",
    VERSION: "1.1.1",
    REQUEST: "GetFeatureInfo",
    SRS: "EPSG:3857",
    BBOX: geom.bbox,
    WIDTH: String(geom.width),
    HEIGHT: String(geom.height),
    X: String(geom.x),
    Y: String(geom.y),
    LAYERS: layerName,
    QUERY_LAYERS: layerName,
    INFO_FORMAT: infoFormat,
    FEATURE_COUNT: String(featureCount),
  });

  const url = `${base}?${params.toString()}`;
  const res = await fetch(url, { mode: "cors", signal: options.signal });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`HTTP ${res.status}${errText ? `: ${errText.slice(0, 120)}` : ""}`);
  }

  const ct = (res.headers.get("content-type") || "").toLowerCase();
  const layerLabel = layerName;

  if (infoFormat.includes("json") || ct.includes("json")) {
    const text = await res.text();
    try {
      const data = JSON.parse(text);
      return { html: formatJsonFeatures(data, layerLabel) };
    } catch {
      return { html: formatPlainText(text, layerLabel) };
    }
  }

  const text = await res.text();
  return { html: formatPlainText(text, layerLabel) };
}
