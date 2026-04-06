export function parseCoordInput(raw) {
  const s = String(raw || "")
    .trim()
    .replace(/\u00b0/g, "")
    .replace(/;/g, ",");
  let parts = s.split(",").map((p) => p.trim());
  if (parts.length < 2 || !parts[1]) {
    parts = s.split(/\s+/).filter(Boolean);
  }
  if (parts.length < 2) {
    return null;
  }
  const lat = parseFloat(parts[0].replace(",", "."));
  const lng = parseFloat(parts[1].replace(",", "."));
  if (Number.isNaN(lat) || Number.isNaN(lng)) {
    return null;
  }
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return null;
  }
  return [lat, lng];
}

export function buildLegendUrl(wmsUrl, wmsLayer) {
  const base = wmsUrl.split("?")[0];
  const params = new URLSearchParams({
    SERVICE: "WMS",
    VERSION: "1.1.1",
    REQUEST: "GetLegendGraphic",
    LAYER: wmsLayer,
    FORMAT: "image/png",
    TRANSPARENT: "true",
  });
  return `${base}?${params.toString()}`;
}
