export const CONFIG = {
  center: [41.08, 70.71],
  zoom: 13,
  minZoom: 11,
  maxZoom: 21,
};

/** Базовый WMS GeoServer (workspace). Слои полигонов задаются в POLYGON_LAYERS. */
export const DEFAULT_WMS_ROOT = "http://34.159.121.88:8080/geoserver/ne/wms";

export const STORAGE_DRAWER = "chodak_webgis_drawer_open";

/**
 * Полигоны WMS. Охват при смене слоя берётся из GetCapabilities (LatLonBoundingBox).
 * Опционально view — запасной центр/zoom, если Capabilities недоступны или нет bbox.
 */
export const POLYGON_LAYERS = [
  {
    id: "chodak",
    label: "Генплан Chodak",
    description: "ne:Chodak",
    wmsUrl: DEFAULT_WMS_ROOT,
    layerName: "ne:Chodak",
  },
  {
    id: "jumashoy",
    label: "Жумашой (shp)",
    description:
      "ne:Jumashoy shp — если карта пустая, в GeoServer слой может называться иначе (например ne:Jumashoy_shp)",
    wmsUrl: DEFAULT_WMS_ROOT,
    layerName: "ne:Jumashoy shp",
  },
  {
    id: "aqchakol",
    label: "Aqchako`l",
    description: "Aqchako`l master plan",
    wmsUrl: DEFAULT_WMS_ROOT,
    layerName: "ne:Aqchakol",
  },
  {
    id: "master4",
    label: "Master Plan (4)",
    description: "Master plan 4",
    wmsUrl: DEFAULT_WMS_ROOT,
    layerName: "ne:mater_plan_4",
  },
  {
    id: "master5",
    label: "Master Plan (5)",
    description: "Master plan 5",
    wmsUrl: DEFAULT_WMS_ROOT,
    layerName: "ne:mater_plan_5",
  },
  {
    id: "master6",
    label: "Master Plan (6)",
    description: "Master plan 6",
    wmsUrl: DEFAULT_WMS_ROOT,
    layerName: "ne:mater_plan_6",
  },
  {
    id: "master7",
    label: "Master Plan (7)",
    description: "Master plan 7",
    wmsUrl: DEFAULT_WMS_ROOT,
    layerName: "ne:mater_plan_7",
  },
  {
    id: "master8",
    label: "Master Plan (8)",
    description: "Master plan 8",
    wmsUrl: DEFAULT_WMS_ROOT,
    layerName: "ne:mater_plan_8",
  },
  {
    id: "master9",
    label: "Master Plan (9)",
    description: "Master plan 9",
    wmsUrl: DEFAULT_WMS_ROOT,
    layerName: "ne:mater_plan_9",
  },
  {
    id: "master10",
    label: "Master Plan (10)",
    description: "Master plan 10",
    wmsUrl: DEFAULT_WMS_ROOT,
    layerName: "ne:mater_plan_10",
  },
];

/** Запасной переход по точке, если нет bbox из Capabilities. */
export function getPolygonFlyTarget(layer) {
  const center = layer?.view?.center ?? CONFIG.center;
  const zoom = layer?.view?.zoom ?? CONFIG.zoom;
  return { lat: center[0], lng: center[1], zoom };
}

export const BASE_LAYERS = {
  osm: {
    kind: "xyz",
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    maxZoom: 19,
    attribution: "&copy; OpenStreetMap",
  },
  cartoLight: {
    kind: "xyz",
    url: "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png",
    subdomains: "abcd",
    maxZoom: 20,
    attribution: "OSM · CARTO",
  },
  cartoDark: {
    kind: "xyz",
    url: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png",
    subdomains: "abcd",
    maxZoom: 20,
    attribution: "OSM · CARTO",
  },
  googleSat: {
    kind: "google",
    mapType: "satellite",
    maxZoom: 21,
    attribution: "Google",
  },
  openTopo: {
    kind: "xyz",
    url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
    maxZoom: 17,
    attribution: "OpenTopoMap",
  },
};
