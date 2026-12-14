import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapContainer, Marker, ScaleControl, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import { AlertTriangle, Camera, CheckCircle2, Crosshair, Loader2, MapPin, Search, Trash2, X } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { createReport } from '../lib/store';
import { PLASTIC_CATEGORIES, URGENCIES, type PlasticCategory, type Urgency, type WasteReport } from '../lib/types';
import { Field, PageHeader, useToast } from '../components/ui';
import { MAP_COLORS, TILE_ATTRIBUTION, TILE_URL, pinIcon } from '../components/mapIcon';

function LocationPicker({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onPick(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
    },
  });
  return null;
}

/** Moves the map when a place is found, or when the GPS pin is set. */
function LocationFocus({ target }: { target: { lat: number; lng: number; tick: number } | null }) {
  const map = useMap();
  useEffect(() => {
    if (!target) return;
    map.flyTo([target.lat, target.lng], 16, { duration: 0.65 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target?.tick]);
  return null;
}

export default function ReportWaste() {
  const { profile } = useAuth();
  const { push } = useToast();
  const [category, setCategory] = useState<PlasticCategory | ''>('');
  const [quantity, setQuantity] = useState('');
  const [urgency, setUrgency] = useState<Urgency>('medium');
  const [address, setAddress] = useState('');
  const [description, setDescription] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [focus, setFocus] = useState<{ lat: number; lng: number; tick: number } | null>(null);
  const [place, setPlace] = useState('');
  const [searchingPlace, setSearchingPlace] = useState(false);
  const [addressBusy, setAddressBusy] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<WasteReport | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const previewUrls = useMemo(() => previews, [previews]);

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    const next = [...files];
    for (const file of Array.from(list)) {
      if (!file.type.startsWith('image/')) return setError('Only image files can be added.');
      if (file.size > 12 * 1024 * 1024) return setError(`${file.name} is larger than 12 MB.`);
      next.push(file);
    }
    if (next.length > 4) return setError('Add at most 4 photographs.');
    setFiles(next);
    setPreviews(next.map((f) => URL.createObjectURL(f)));
    setError('');
  };

  const removeFile = (index: number) => {
    const next = files.filter((_, i) => i !== index);
    setFiles(next);
    setPreviews(next.map((f) => URL.createObjectURL(f)));
  };

  const locate = () => {
    if (!navigator.geolocation) return setError('This browser cannot read your location.');
    setError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const point = { lat: Number(pos.coords.latitude.toFixed(6)), lng: Number(pos.coords.longitude.toFixed(6)) };
        setCoords(point);
        setFocus({ ...point, tick: Date.now() });
      },
      () => setError('Location access was refused. Pick the point on the map instead.'),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const searchPlace = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = place.trim();
    if (q.length < 3) return setError('Type at least 3 characters to search a place.');
    setSearchingPlace(true);
    setError('');
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`, {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) throw new Error('Place search is not available now. Pick the point on the map instead.');
      const data = (await res.json()) as { lat: string; lon: string }[];
      if (!data.length) {
        setError('No place found with that name. Check the spelling, or tap the map.');
        return;
      }
      const point = { lat: Number(Number(data[0].lat).toFixed(6)), lng: Number(Number(data[0].lon).toFixed(6)) };
      setCoords(point);
      setFocus({ ...point, tick: Date.now() });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSearchingPlace(false);
    }
  };

  const fillAddressFromPin = async () => {
    if (!coords) return;
    setAddressBusy(true);
    setError('');
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${coords.lat}&lon=${coords.lng}`, {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) throw new Error('Address lookup is not available now. Type the address by hand.');
      const data = (await res.json()) as { display_name?: string };
      if (!data.display_name) {
        setError('No address was found for this pin. Type the address by hand.');
        return;
      }
      setAddress(data.display_name.split(',').slice(0, 5).join(',').trim());
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setAddressBusy(false);
    }
  };

  const reset = () => {
    setCreated(null);
    setCategory('');
    setQuantity('');
    setUrgency('medium');
    setAddress('');
    setDescription('');
    setFiles([]);
    setPreviews([]);
    setCoords(null);
    setFocus(null);
    setPlace('');
    setError('');
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setError('');
    const kgValue = Number(quantity.replace(',', '.'));
    if (!category) return setError('Choose a plastic category.');
    if (!Number.isFinite(kgValue) || kgValue <= 0) return setError('Enter an estimated quantity in kilograms.');
    if (address.trim().length < 5) return setError('Describe the location so the collector can find it.');
    if (files.length === 0) return setError('Add at least one photograph of the waste.');
    setBusy(true);
    try {
      const report = await createReport({
        userId: profile.id,
        category: category as PlasticCategory,
        quantity_kg: kgValue,
        address: address.trim(),
        latitude: coords?.lat ?? null,
        longitude: coords?.lng ?? null,
        description,
        urgency,
        images: files,
      });
      setCreated(report);
      push('Report submitted. Track it under My Reports.', 'success');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (created) {
    return (
      <div className="mx-auto max-w-xl">
        <div className="card card-pad text-center">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-sage/15 text-sage">
            <CheckCircle2 className="h-6 w-6" />
          </span>
          <h1 className="mt-4 text-lg font-bold text-ink">Report submitted</h1>
          <p className="mt-1 text-sm text-ink2">An administrator will review it. You will get a notification when the status changes.</p>
          <div className="mt-5 rounded-xl border border-line bg-sidebar px-4 py-3 text-left">
            <p className="text-[11px] uppercase tracking-wide text-ink3">Report ID</p>
            <p className="font-mono text-sm font-semibold text-ink">{created.code}</p>
            <p className="mt-2 text-xs text-ink2">
              {created.category} · {created.quantity_kg} kg · {created.urgency} urgency
            </p>
          </div>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link to="/app/reports" className="btn-primary">
              Track my reports
            </Link>
            <button className="btn-secondary" onClick={reset}>
              Report another
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="Report plastic waste" description="Accurate reports get collected faster. Add a clear photograph and a precise location." />

      <form onSubmit={submit} className="grid gap-4 lg:grid-cols-[1.35fr_1fr]" noValidate>
        <div className="space-y-4">
          <section className="card card-pad space-y-4">
            <div>
              <label className="label">Plastic category</label>
              <div className="flex flex-wrap gap-2">
                {PLASTIC_CATEGORIES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCategory(c)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                      category === c ? 'border-sage/50 bg-sage/15 text-sage' : 'border-line bg-bg/40 text-ink2 hover:border-line hover:text-ink'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Estimated quantity (kg)" hint="A close estimate is enough.">
                <input className="input" inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder="e.g. 4.5" />
              </Field>
              <div>
                <label className="label">Urgency</label>
                <div className="flex gap-2">
                  {URGENCIES.map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => setUrgency(u)}
                      className={`flex-1 rounded-xl border px-2 py-2.5 text-xs font-semibold capitalize transition-colors ${
                        urgency === u
                          ? u === 'high'
                            ? 'border-coral/50 bg-coral/15 text-coral'
                            : u === 'medium'
                              ? 'border-amber/50 bg-amber/15 text-amber'
                              : 'border-mint/50 bg-mint/15 text-mint'
                          : 'border-line bg-bg/40 text-ink3 hover:text-ink2'
                      }`}
                    >
                      {u}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <Field label="Waste location" hint="Street, landmark, area and city. Add the map pin below for accuracy.">
              <input className="input" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="e.g. Near Sai Temple, Kothrud, Pune" />
            </Field>

            <Field label="Description (optional)" error={description.length > 800 ? 'Maximum 800 characters.' : undefined} hint={`${description.length}/800`}>
              <textarea className="input min-h-[96px] resize-y" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Type of waste, access notes, nearby landmark…" />
            </Field>
          </section>

          <section className="card card-pad">
            <div className="flex items-center justify-between">
              <label className="label mb-0">Photographs</label>
              <span className="text-[11px] text-ink3">{files.length}/4 · JPEG or PNG · max 12 MB each</span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {previewUrls.map((src, i) => (
                <div key={src} className="group relative aspect-square overflow-hidden rounded-xl border border-line">
                  <img src={src} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => removeFile(i)}
                    className="absolute right-1.5 top-1.5 rounded-full bg-black/70 p-1 text-ink hover:bg-black"
                    aria-label={`Remove photo ${i + 1}`}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              {files.length < 4 && (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="grid aspect-square place-items-center rounded-xl border border-dashed border-line text-ink3 transition-colors hover:border-sage/40 hover:text-sage"
                >
                  <span className="flex flex-col items-center gap-1 text-[11px]">
                    <Camera className="h-5 w-5" /> Add photo
                  </span>
                </button>
              )}
            </div>
            <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => addFiles(e.target.files)} />
          </section>
        </div>

        <div className="space-y-4">
          <section className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-line/60 px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink3">Map pin</p>
              <button type="button" onClick={locate} className="btn-secondary btn-sm">
                <Crosshair className="h-3.5 w-3.5" /> Use my location
              </button>
            </div>
            <div className="flex gap-2 border-b border-line/60 px-3 py-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink3" />
                <input
                  className="input py-2 pl-8 text-xs"
                  value={place}
                  onChange={(e) => setPlace(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void searchPlace();
                    }
                  }}
                  placeholder="Search a place, street or landmark"
                  aria-label="Search a place for the map pin"
                />
              </div>
              <button type="button" onClick={() => void searchPlace()} className="btn-secondary btn-sm" disabled={searchingPlace}>
                {searchingPlace ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MapPin className="h-3.5 w-3.5" />} Find
              </button>
            </div>
            <div className="relative h-64">
              <MapContainer center={[20.5937, 78.9629]} zoom={4} scrollWheelZoom className="h-full w-full">
                <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} />
                <ScaleControl position="bottomleft" imperial={false} />
                <LocationPicker onPick={(lat, lng) => setCoords({ lat, lng })} />
                <LocationFocus target={focus} />
                {coords && <Marker position={[coords.lat, coords.lng]} icon={pinIcon(MAP_COLORS.picked, 26)} />}
              </MapContainer>
            </div>
            <div className="space-y-2 px-4 py-3 text-[11px] leading-relaxed text-ink3">
              {coords ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-ink2">
                    {coords.lat}, {coords.lng}
                  </span>
                  <div className="flex gap-2">
                    <button type="button" onClick={fillAddressFromPin} disabled={addressBusy} className="inline-flex items-center gap-1 text-ocean hover:underline disabled:opacity-50">
                      {addressBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : <MapPin className="h-3 w-3" />} Use this address
                    </button>
                    <button type="button" onClick={() => setCoords(null)} className="inline-flex items-center gap-1 text-coral hover:underline">
                      <X className="h-3 w-3" /> Clear pin
                    </button>
                  </div>
                </div>
              ) : (
                <span>Tap the map to place the pin, search a place above, or use your current location.</span>
              )}
            </div>
          </section>

          {error && (
            <p className="flex items-start gap-2 rounded-xl border border-coral/30 bg-coral/10 px-3.5 py-3 text-xs text-coral">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
            </p>
          )}

          <button type="submit" disabled={busy} className="btn-primary w-full">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />} Submit report
          </button>
          <p className="text-[11px] leading-relaxed text-ink3">
            Your name is shown to the assigned centre only. Duplicate reports are blocked automatically, and the daily limit is 10 reports.
          </p>
        </div>
      </form>
    </div>
  );
}
