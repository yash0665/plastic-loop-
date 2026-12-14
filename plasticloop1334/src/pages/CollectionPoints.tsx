import { useEffect, useMemo, useRef, useState } from 'react';
import { Circle, MapContainer, Marker, Popup, ScaleControl, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import {
  Clock,
  Copy,
  Crosshair,
  ExternalLink,
  Loader2,
  MapPin,
  Maximize2,
  Navigation,
  Phone,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import { listCampaigns, listCentres, listReports } from '../lib/store';
import type { Campaign, PlasticCategory, RecyclingCentre } from '../lib/types';
import { CATEGORY_SHORT, PLASTIC_CATEGORIES, type WasteReport } from '../lib/types';
import { Badge, EmptyState, PageHeader, useToast } from '../components/ui';
import { MAP_COLORS, TILE_ATTRIBUTION, TILE_URL, pinIcon, userIcon } from '../components/mapIcon';

type Point = { lat: number; lng: number };

const DEFAULT_VIEW: Point = { lat: 20.5937, lng: 78.9629 };

function distanceKm(a: Point, b: Point) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/** Pans or zooms the map when a centre is opened from the list. */
function FocusPoint({ focus }: { focus: { point: Point; zoom: number; tick: number } | null }) {
  const map = useMap();
  useEffect(() => {
    if (!focus) return;
    map.flyTo([focus.point.lat, focus.point.lng], focus.zoom, { duration: 0.7 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.tick]);
  return null;
}

/** Zooms the map to show every point in the current filter, or one point. */
function FitPoints({ points, tick }: { points: Point[]; tick: number }) {
  const map = useMap();
  useEffect(() => {
    if (!tick || points.length === 0) return;
    if (points.length === 1) {
      map.flyTo([points[0].lat, points[0].lng], 14, { duration: 0.7 });
      return;
    }
    const bounds = L.latLngBounds(points.map((p) => [p.lat, p.lng] as [number, number]));
    map.flyToBounds(bounds, { padding: [40, 40], maxZoom: 14, duration: 0.7 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick]);
  return null;
}

export default function CollectionPoints() {
  const { push } = useToast();
  const [centres, setCentres] = useState<RecyclingCentre[]>([]);
  const [reports, setReports] = useState<WasteReport[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [material, setMaterial] = useState<'' | PlasticCategory>('');
  const [maxKm, setMaxKm] = useState(50);
  const [me, setMe] = useState<(Point & { accuracy: number }) | null>(null);
  const [locating, setLocating] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [fitTick, setFitTick] = useState(0);
  const [focus, setFocus] = useState<{ point: Point; zoom: number; tick: number } | null>(null);
  const [show, setShow] = useState({ centres: true, reports: true, campaigns: true });
  const [searching, setSearching] = useState(false);
  const markerRefs = useRef<Record<string, L.Marker | null>>({});

  useEffect(() => {
    let alive = true;
    Promise.all([listCentres(), listReports(), listCampaigns()])
      .then(([c, r, camp]) => {
        if (!alive) return;
        setCentres(c);
        setReports(r);
        setCampaigns(camp);
        const verified = c.filter((x) => x.verified);
        if (verified.length) {
          setFitTick(Date.now());
          setFocus({ point: { lat: verified[0].latitude, lng: verified[0].longitude }, zoom: 12, tick: Date.now() });
        }
      })
      .catch((e) => alive && push((e as Error).message, 'error'))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [push]);

  const verifiedCentres = useMemo(() => centres.filter((c) => c.verified), [centres]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = verifiedCentres.filter((c) => {
      const text = `${c.name} ${c.city} ${c.pincode} ${c.address}`.toLowerCase();
      if (q && !text.includes(q)) return false;
      if (material && !c.materials.includes(material)) return false;
      if (me && distanceKm(me, { lat: c.latitude, lng: c.longitude }) > maxKm) return false;
      return true;
    });
    if (!me) return list;
    return [...list].sort(
      (a, b) => distanceKm(me, { lat: a.latitude, lng: a.longitude }) - distanceKm(me, { lat: b.latitude, lng: b.longitude }),
    );
  }, [verifiedCentres, query, material, me, maxKm]);

  const activeReports = useMemo(
    () => reports.filter((r) => r.latitude && r.longitude && r.status !== 'rejected').slice(0, 60),
    [reports],
  );
  const activeCampaigns = useMemo(
    () => campaigns.filter((c) => c.latitude && c.longitude && c.status === 'upcoming'),
    [campaigns],
  );

  const filtersOn = Boolean(query.trim() || material || me);

  const resetFilters = () => {
    setQuery('');
    setMaterial('');
    setMaxKm(50);
    setMe(null);
    setSelectedId(null);
    setFitTick(Date.now());
  };

  const locate = () => {
    if (!navigator.geolocation) return push('This browser cannot read your location.', 'error');
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const point = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setMe({ ...point, accuracy: pos.coords.accuracy });
        setFocus({ point, zoom: 12, tick: Date.now() });
        setFitTick(Date.now());
        setLocating(false);
        push('Map centred on your location. Centres are sorted by distance.', 'success');
      },
      (err) => {
        setLocating(false);
        push(
          err.code === err.PERMISSION_DENIED
            ? 'Location access refused. Allow it in the browser, or search by area or PIN code.'
            : 'Your location is not available now. Search by area or PIN code instead.',
          'error',
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  };

  const searchArea = async (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim().length < 3) return push('Type at least 3 characters to search an area.', 'error');
    setSearching(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query.trim())}`,
        { headers: { Accept: 'application/json' } },
      );
      if (!res.ok) throw new Error('Area search is not available now.');
      const data = (await res.json()) as { lat: string; lon: string; display_name: string }[];
      if (!data.length) {
        push('No area found with that name. Check the spelling or use a PIN code.', 'error');
      } else {
        setFocus({ point: { lat: Number(data[0].lat), lng: Number(data[0].lon) }, zoom: 12, tick: Date.now() });
        push(`Map moved to ${data[0].display_name.split(',').slice(0, 2).join(',')}`, 'success');
      }
    } catch (err) {
      push((err as Error).message, 'error');
    } finally {
      setSearching(false);
    }
  };

  const openCentre = (c: RecyclingCentre) => {
    setSelectedId(c.id);
    setFocus({ point: { lat: c.latitude, lng: c.longitude }, zoom: 15, tick: Date.now() });
    const marker = markerRefs.current[c.id];
    if (marker) window.setTimeout(() => marker.openPopup(), 350);
  };

  const copyPin = async (c: RecyclingCentre) => {
    try {
      await navigator.clipboard.writeText(`${c.latitude}, ${c.longitude}`);
      push('Coordinates copied.', 'success');
    } catch {
      push('Could not copy. Select the coordinates by hand.', 'error');
    }
  };

  const openDirections = (c: RecyclingCentre) => {
    window.open(`https://www.google.com/maps/dir/?api=1&destination=${c.latitude}%2C${c.longitude}`, '_blank', 'noopener');
  };

  return (
    <div>
      <PageHeader
        title="Collection points"
        description="Verified recycling centres from the PlasticLoop directory. Only approved facilities are marked as verified."
        actions={
          <div className="flex flex-wrap gap-2">
            <button onClick={() => setFitTick(Date.now())} className="btn-secondary" disabled={filtered.length === 0}>
              <Maximize2 className="h-4 w-4" /> Fit all
            </button>
            <button onClick={locate} className="btn-secondary" disabled={locating}>
              {locating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Crosshair className="h-4 w-4" />} Near me
            </button>
          </div>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
        <div className="space-y-3">
          <form onSubmit={searchArea} className="card flex flex-col gap-2 p-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink3" />
              <input className="input pl-9" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search area, city or PIN code" />
            </div>
            <button className="btn-secondary" type="submit" disabled={searching}>
              {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <MapPin className="h-4 w-4" />} Search map
            </button>
          </form>

          <div className="card overflow-hidden">
            <div className="relative h-[360px] sm:h-[460px] lg:h-[560px]">
              <MapContainer center={[DEFAULT_VIEW.lat, DEFAULT_VIEW.lng]} zoom={4} scrollWheelZoom className="h-full w-full">
                <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} />
                <ScaleControl position="bottomleft" imperial={false} />
                <FocusPoint focus={focus} />
                <FitPoints points={filtered.map((c) => ({ lat: c.latitude, lng: c.longitude }))} tick={fitTick} />

                {me && (
                  <>
                    <Marker position={[me.lat, me.lng]} icon={userIcon()} zIndexOffset={500}>
                      <Popup>
                        <p className="font-semibold">Your location</p>
                        <p className="mt-1 text-[11px] opacity-80">Accuracy about {Math.round(me.accuracy)} m.</p>
                      </Popup>
                    </Marker>
                    {me.accuracy < 2000 && (
                      <Circle
                        center={[me.lat, me.lng]}
                        radius={me.accuracy}
                        pathOptions={{ color: MAP_COLORS.me, weight: 1, opacity: 0.4, fillOpacity: 0.08 }}
                      />
                    )}
                    <Circle
                      center={[me.lat, me.lng]}
                      radius={maxKm * 1000}
                      pathOptions={{ color: MAP_COLORS.me, weight: 1, opacity: 0.45, fillOpacity: 0.04, dashArray: '5 7' }}
                    />
                  </>
                )}

                {show.centres &&
                  filtered.map((c) => (
                    <Marker
                      key={c.id}
                      ref={(ref) => {
                        markerRefs.current[c.id] = ref;
                      }}
                      position={[c.latitude, c.longitude]}
                      icon={pinIcon(MAP_COLORS.centre, selectedId === c.id ? 30 : 22, selectedId === c.id)}
                      zIndexOffset={selectedId === c.id ? 300 : 0}
                      eventHandlers={{ click: () => setSelectedId(c.id) }}
                    >
                      <Popup>
                        <p className="pr-6 font-semibold leading-snug">{c.name}</p>
                        <p className="mt-1 text-[11px] opacity-80">
                          {c.address}
                          {c.pincode ? `, ${c.pincode}` : ''}
                        </p>
                        {c.opening_hours && <p className="mt-1 text-[11px]">Hours: {c.opening_hours}</p>}
                        {c.phone && <p className="text-[11px]">Phone: {c.phone}</p>}
                        {me && (
                          <p className="mt-1 text-[11px]">About {distanceKm(me, { lat: c.latitude, lng: c.longitude }).toFixed(1)} km away</p>
                        )}
                        <p className="mt-1 text-[11px]">Accepts: {c.materials.map((m) => CATEGORY_SHORT[m]).join(', ')}</p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => openDirections(c)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#3a4b52] bg-[#25343a] px-2 py-1 text-[11px] font-medium"
                          >
                            <Navigation className="h-3 w-3" /> Directions
                          </button>
                          <button
                            type="button"
                            onClick={() => copyPin(c)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#3a4b52] px-2 py-1 text-[11px] font-medium"
                          >
                            <Copy className="h-3 w-3" /> Copy pin
                          </button>
                        </div>
                      </Popup>
                    </Marker>
                  ))}

                {show.reports &&
                  activeReports.map((r) => (
                    <Marker key={r.id} position={[Number(r.latitude), Number(r.longitude)]} icon={pinIcon(MAP_COLORS.report, 18)}>
                      <Popup>
                        <p className="font-semibold">{r.category}</p>
                        <p className="text-[11px]">
                          {r.quantity_kg} kg · {r.status.replace(/_/g, ' ')}
                        </p>
                        <p className="mt-1 text-[11px] opacity-80">Approximate pin for privacy.</p>
                      </Popup>
                    </Marker>
                  ))}

                {show.campaigns &&
                  activeCampaigns.map((c) => (
                    <Marker key={c.id} position={[Number(c.latitude), Number(c.longitude)]} icon={pinIcon(MAP_COLORS.campaign, 20)}>
                      <Popup>
                        <p className="font-semibold">{c.title}</p>
                        <p className="text-[11px]">{c.meeting_point}</p>
                        <p className="mt-1 text-[11px] opacity-80">
                          {new Date(c.starts_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
                        </p>
                      </Popup>
                    </Marker>
                  ))}
              </MapContainer>

              <div className="pointer-events-none absolute left-3 top-3 z-[500] flex flex-wrap gap-1.5 rounded-xl border border-line bg-sidebar/95 p-1.5 text-[11px] backdrop-blur">
                {(
                  [
                    ['centres', `Centres ${filtered.length}`, MAP_COLORS.centre],
                    ['reports', `Reports ${activeReports.length}`, MAP_COLORS.report],
                    ['campaigns', `Campaigns ${activeCampaigns.length}`, MAP_COLORS.campaign],
                  ] as const
                ).map(([key, label, colour]) => (
                  <button
                    key={key}
                    onClick={() => setShow((s) => ({ ...s, [key]: !s[key] }))}
                    className={`pointer-events-auto inline-flex items-center gap-1.5 rounded-lg px-2 py-1 transition-opacity ${show[key] ? 'text-ink' : 'text-ink3 opacity-55'}`}
                    aria-pressed={show[key]}
                  >
                    <span className="h-2 w-2 rounded-full" style={{ background: colour }} /> {label}
                  </button>
                ))}
              </div>

              {selectedId && (
                <button
                  onClick={() => setSelectedId(null)}
                  className="absolute bottom-3 right-3 z-[500] rounded-lg border border-line bg-sidebar/95 px-2.5 py-1.5 text-[11px] text-ink2 backdrop-blur hover:text-ink"
                >
                  Clear selection
                </button>
              )}
            </div>
          </div>
        </div>

        <aside className="space-y-3">
          <div className="card p-4">
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink3">
                <SlidersHorizontal className="h-3.5 w-3.5" /> Filters
              </p>
              {filtersOn && (
                <button onClick={resetFilters} className="inline-flex items-center gap-1 text-[11px] text-ocean hover:underline">
                  <RotateCcw className="h-3 w-3" /> Reset
                </button>
              )}
            </div>
            <div className="mt-3 space-y-3">
              <div>
                <label className="label">Accepts material</label>
                <select className="input" value={material} onChange={(e) => setMaterial(e.target.value as PlasticCategory | '')}>
                  <option value="">All plastic types</option>
                  {PLASTIC_CATEGORIES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Within {maxKm} km</label>
                <input
                  type="range"
                  min={1}
                  max={100}
                  value={maxKm}
                  onChange={(e) => setMaxKm(Number(e.target.value))}
                  className="w-full accent-[#A6D99A]"
                  disabled={!me}
                />
                <p className="mt-1 text-[11px] text-ink3">
                  {me ? 'Drag to change the dashed circle on the map.' : 'Set your location to filter by distance.'}
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between px-1 text-xs text-ink3">
            <span>
              {filtered.length} verified centre{filtered.length === 1 ? '' : 's'}
            </span>
            {me ? <span>Nearest first</span> : <span>All areas</span>}
          </div>

          <div className="max-h-[520px] space-y-2 overflow-y-auto pr-1">
            {loading && (
              <div className="flex items-center justify-center gap-2 py-10 text-xs text-ink3">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading centres…
              </div>
            )}
            {!loading && verifiedCentres.length === 0 && (
              <EmptyState
                icon={MapPin}
                title="No verified centres yet"
                description="An administrator must add and verify recycling centres before they appear on this map."
              />
            )}
            {!loading && verifiedCentres.length > 0 && filtered.length === 0 && (
              <EmptyState icon={Search} title="No match" description="No verified centre matches these filters. Try a wider distance or another material." />
            )}
            {filtered.map((c) => {
              const km = me ? distanceKm(me, { lat: c.latitude, lng: c.longitude }) : null;
              return (
                <article
                  key={c.id}
                  className={`card p-4 transition-colors ${selectedId === c.id ? 'border-sage/50 bg-raised/70' : 'card-hover'}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button onClick={() => openCentre(c)} className="text-left text-sm font-semibold text-ink hover:text-sage">
                      {c.name}
                    </button>
                    <Badge tone="sage">
                      <ShieldCheck className="h-3 w-3" /> Verified
                    </Badge>
                  </div>
                  <p className="mt-1 flex items-start gap-1 text-[11px] leading-relaxed text-ink2">
                    <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-ink3" /> {c.address}
                    {c.pincode ? `, ${c.pincode}` : ''}
                  </p>
                  {km !== null && (
                    <p className="mt-1 flex items-center gap-1 text-[11px] text-ocean">
                      <Navigation className="h-3 w-3" /> {km.toFixed(1)} km away
                    </p>
                  )}
                  {c.opening_hours && (
                    <p className="mt-1 flex items-center gap-1 text-[11px] text-ink3">
                      <Clock className="h-3 w-3" /> {c.opening_hours}
                    </p>
                  )}
                  {c.phone && (
                    <p className="mt-1 flex items-center gap-1 text-[11px] text-ink3">
                      <Phone className="h-3 w-3" /> {c.phone}
                    </p>
                  )}
                  <div className="mt-2 flex flex-wrap gap-1">
                    {c.materials.map((m) => (
                      <span key={m} className="chip">
                        {CATEGORY_SHORT[m]}
                      </span>
                    ))}
                  </div>
                  <div className="mt-3 flex items-center justify-between">
                    <span className={`text-[11px] ${c.available ? 'text-mint' : 'text-coral'}`}>
                      {c.available ? 'Accepting collections' : 'Temporarily unavailable'}
                    </span>
                    <button onClick={() => openCentre(c)} className="inline-flex items-center gap-1 text-xs text-ocean hover:underline">
                      Show on map <ExternalLink className="h-3 w-3" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </aside>
      </div>
      <p className="mt-4 text-[11px] leading-relaxed text-ink3">
        Report pins are rounded to protect privacy. Centre details are entered by centre managers and checked by an administrator. Map data:
        OpenStreetMap contributors.
      </p>
    </div>
  );
}
