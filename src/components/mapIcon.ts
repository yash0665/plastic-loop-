import L from 'leaflet';

/** OpenStreetMap tiles. The CSS in index.css turns them into a dark map. */
export const TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
export const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors';

/** Coloured dot marker. Avoids the default Leaflet marker image files. */
export function pinIcon(color: string, size = 22, active = false) {
  return L.divIcon({
    className: active ? 'map-pin-wrap map-pin-wrap-active' : 'map-pin-wrap',
    html: `<div class="map-pin" style="width:${size}px;height:${size}px;box-shadow:0 0 0 3px ${color}33"><span style="background:${color}"></span></div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2 - 2],
  });
}

/** Pulsing marker for the visitor's own position. */
export function userIcon() {
  return L.divIcon({
    className: 'map-me-wrap',
    html: `<div class="map-me"><span></span></div>`,
    iconSize: [18, 18],
    iconAnchor: [9, 9],
    popupAnchor: [0, -10],
  });
}

export const MAP_COLORS = {
  centre: '#A6D99A',
  centreUnverified: '#E9B978',
  report: '#83BDEB',
  campaign: '#B7A8EF',
  picked: '#D99191',
  me: '#83BDEB',
};
