import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { CentreInput } from '../lib/store';
import { PLASTIC_CATEGORIES, type PlasticCategory, type RecyclingCentre } from '../lib/types';
import { Field } from './ui';

export default function CentreForm({
  initial,
  managers,
  canVerify,
  saving,
  onSubmit,
  onCancel,
}: {
  initial?: RecyclingCentre | null;
  managers: { id: string; full_name: string; email: string }[];
  canVerify: boolean;
  saving: boolean;
  onSubmit: (input: CentreInput) => Promise<void>;
  onCancel: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [address, setAddress] = useState(initial?.address ?? '');
  const [city, setCity] = useState(initial?.city ?? '');
  const [pincode, setPincode] = useState(initial?.pincode ?? '');
  const [lat, setLat] = useState(initial ? String(initial.latitude) : '');
  const [lng, setLng] = useState(initial ? String(initial.longitude) : '');
  const [phone, setPhone] = useState(initial?.phone ?? '');
  const [email, setEmail] = useState(initial?.email ?? '');
  const [hours, setHours] = useState(initial?.opening_hours ?? '');
  const [capacity, setCapacity] = useState(initial?.capacity_kg ? String(initial.capacity_kg) : '');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [managerId, setManagerId] = useState(initial?.manager_id ?? '');
  const [materials, setMaterials] = useState<PlasticCategory[]>(initial?.materials ?? []);
  const [verified, setVerified] = useState(initial?.verified ?? false);
  const [available, setAvailable] = useState(initial?.available ?? true);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    void onSubmit({
      name,
      address,
      city,
      pincode,
      latitude: Number(lat),
      longitude: Number(lng),
      phone: phone || null,
      email: email || null,
      opening_hours: hours || null,
      capacity_kg: capacity ? Number(capacity) : null,
      materials,
      notes: notes || null,
      manager_id: managerId || null,
      verified,
      available,
    });
  };

  return (
    <form onSubmit={submit} className="space-y-3" noValidate>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Centre name">
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Green Loop Recycling" />
        </Field>
        <Field label="Manager account">
          <select className="input" value={managerId} onChange={(e) => setManagerId(e.target.value)}>
            <option value="">No manager assigned</option>
            {managers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.full_name} ({m.email})
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Address">
        <input className="input" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Street, area" />
      </Field>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="City">
          <input className="input" value={city} onChange={(e) => setCity(e.target.value)} />
        </Field>
        <Field label="PIN code">
          <input className="input" value={pincode} onChange={(e) => setPincode(e.target.value)} />
        </Field>
        <Field label="Capacity kg/day (optional)">
          <input className="input" inputMode="numeric" value={capacity} onChange={(e) => setCapacity(e.target.value)} />
        </Field>
        <Field label="Latitude">
          <input className="input" value={lat} onChange={(e) => setLat(e.target.value)} placeholder="18.5204" />
        </Field>
        <Field label="Longitude">
          <input className="input" value={lng} onChange={(e) => setLng(e.target.value)} placeholder="73.8567" />
        </Field>
        <Field label="Opening hours">
          <input className="input" value={hours} onChange={(e) => setHours(e.target.value)} placeholder="Mon–Sat, 9am–6pm" />
        </Field>
        <Field label="Phone">
          <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </Field>
        <Field label="Public email">
          <input className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
      </div>
      <Field label="Notes (optional)">
        <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Gate access, weighing rules…" />
      </Field>
      <div>
        <label className="label">Accepted plastic types</label>
        <div className="flex flex-wrap gap-1.5">
          {PLASTIC_CATEGORIES.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMaterials((list) => (list.includes(m) ? list.filter((x) => x !== m) : [...list, m]))}
              className={`chip ${materials.includes(m) ? 'border-sage/40 bg-sage/10 text-sage' : ''}`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap gap-4 pt-1">
        <label className="flex items-center gap-2 text-xs text-ink2">
          <input type="checkbox" checked={available} onChange={(e) => setAvailable(e.target.checked)} className="h-4 w-4 accent-[#A6D99A]" /> Accepting collections
        </label>
        {canVerify && (
          <label className="flex items-center gap-2 text-xs text-ink2">
            <input type="checkbox" checked={verified} onChange={(e) => setVerified(e.target.checked)} className="h-4 w-4 accent-[#A6D99A]" /> Verified facility (shown on the public map)
          </label>
        )}
      </div>
      <div className="flex justify-end gap-2 pt-2">
        <button type="button" className="btn-ghost" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn-primary" disabled={saving}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />} Save centre
        </button>
      </div>
    </form>
  );
}
