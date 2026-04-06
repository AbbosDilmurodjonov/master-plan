/**
 * Охват слоя WMS из GeoServer: GetCapabilities (WMS 1.1.1) → LatLonBoundingBox.
 */

const cache = new Map();

export function buildWmsCapabilitiesUrl(wmsUrl) {
  const base = wmsUrl.split("?")[0].replace(/\/$/, "");
  const params = new URLSearchParams({
    service: "WMS",
    version: "1.1.1",
    request: "GetCapabilities",
  });
  return `${base}?${params.toString()}`;
}

function getChildByLocalName(parent, localName) {
  if (!parent?.children) {
    return null;
  }
  for (const child of parent.children) {
    if (child.localName === localName) {
      return child;
    }
  }
  return null;
}

function collectLayerElements(doc) {
  const out = [];
  const all = doc.getElementsByTagName("*");
  for (let i = 0; i < all.length; i++) {
    if (all[i].localName === "Layer") {
      out.push(all[i]);
    }
  }
  return out;
}

/**
 * В LAYERS для WMS часто ne:Chodak, в GetCapabilities у workspace — просто Chodak.
 */
function wmsLayerNameMatchCandidates(layerName) {
  const trimmed = String(layerName).trim();
  const out = [trimmed];
  const colon = trimmed.indexOf(":");
  if (colon >= 0) {
    out.push(trimmed.slice(colon + 1).trim());
  }
  return [...new Set(out.filter(Boolean))];
}

function pickBBoxElement(layerEl) {
  const ll = getChildByLocalName(layerEl, "LatLonBoundingBox");
  if (ll) {
    return ll;
  }
  if (!layerEl?.children) {
    return null;
  }
  for (const child of layerEl.children) {
    if (child.localName !== "BoundingBox") {
      continue;
    }
    const srs = (child.getAttribute("SRS") || "").toUpperCase();
    if (srs === "EPSG:4326" || srs === "CRS:84") {
      return child;
    }
  }
  return null;
}

/**
 * @returns {Promise<{ south: number, west: number, north: number, east: number } | null>}
 */
export async function fetchWmsLayerLatLonBBox(wmsUrl, layerName, options = {}) {
  const key = `${wmsUrl}\0${layerName}`;
  if (!options.skipCache && cache.has(key)) {
    return cache.get(key);
  }

  const url = buildWmsCapabilitiesUrl(wmsUrl);
  const res = await fetch(url, {
    mode: "cors",
    signal: options.signal,
  });

  if (!res.ok) {
    return null;
  }

  const text = await res.text();
  const parser = new DOMParser();
  const doc = parser.parseFromString(text, "text/xml");

  const parseErr = doc.querySelector("parsererror");
  if (parseErr) {
    return null;
  }

  const candidates = wmsLayerNameMatchCandidates(layerName);
  const layers = collectLayerElements(doc);
  let bboxEl = null;

  for (const layerEl of layers) {
    const nameNode = getChildByLocalName(layerEl, "Name");
    const name = nameNode?.textContent?.trim();
    if (!name || !candidates.includes(name)) {
      continue;
    }
    bboxEl = pickBBoxElement(layerEl);
    if (bboxEl) {
      break;
    }
  }

  if (!bboxEl) {
    return null;
  }

  const west = Number.parseFloat(bboxEl.getAttribute("minx"));
  const south = Number.parseFloat(bboxEl.getAttribute("miny"));
  const east = Number.parseFloat(bboxEl.getAttribute("maxx"));
  const north = Number.parseFloat(bboxEl.getAttribute("maxy"));

  if (
    ![south, west, north, east].every((n) => Number.isFinite(n)) ||
    south >= north ||
    west >= east
  ) {
    return null;
  }

  const bbox = { south, west, north, east };
  cache.set(key, bbox);
  return bbox;
}
