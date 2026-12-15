/**
 * Business layer. Pages call these functions only. The same code runs on the
 * local store and on Supabase, so behaviour is identical in both modes.
 */
import { createLocalStore } from './localStore';
import { createSupabaseStore, supabaseEnabled } from './supabaseStore';
import type {
  Achievement,
  AppNotification,
  AuditLog,
  Campaign,
  CampaignRegistration,
  CollectedRecord,
  CollectionAssignment,
  Filter,
  PlasticCategory,
  PointTransaction,
  Profile,
  RecyclingCentre,
  ReportStatus,
  Role,
  Store,
  Tone,
  Urgency,
  UserAchievement,
  Volunteer,
  WasteReport,
} from './types';
import { CATEGORY_SHORT, REPORT_STATUSES } from './types';
import { compressImage, lastMonths, monthKey } from './utils';

export const store: Store = supabaseEnabled ? createSupabaseStore() : createLocalStore();
export const backendMode = store.mode;

const nowIso = () => new Date().toISOString();

/** Run a callback when saved data changes (another tab in local mode). */
export function onDataChange(cb: () => void) {
  return store.onDataChange(cb);
}

/* ------------------------------------------------------------------ notify */

export async function notify(userId: string, title: string, body: string, tone: Tone = 'mint', link?: string) {
  await store.insert<AppNotification>('notifications', { user_id: userId, title, body, tone, link: link ?? null, read: false });
}

export async function listNotifications(userId: string) {
  return store.select<AppNotification>('notifications', { where: [{ col: 'user_id', op: 'eq', value: userId }], order: { col: 'created_at', asc: false } });
}

export async function markNotificationRead(id: string) {
  await store.update<AppNotification>('notifications', id, { read: true });
}

export async function markAllNotificationsRead(userId: string) {
  const rows = await store.select<AppNotification>('notifications', { where: [{ col: 'user_id', op: 'eq', value: userId }, { col: 'read', op: 'eq', value: false }] });
  for (const row of rows) await store.update<AppNotification>('notifications', row.id, { read: true });
}

/* ------------------------------------------------------------------- audit */

export async function logAudit(actor: Profile | null, action: string, entity: string, entityId?: string, details?: string) {
  await store.insert<AuditLog>('audit_logs', {
    actor_id: actor?.id ?? null,
    actor_name: actor?.full_name ?? 'system',
    action,
    entity,
    entity_id: entityId ?? null,
    details: details ?? null,
  });
}

export async function listAudit(): Promise<AuditLog[]> {
  return store.select<AuditLog>('audit_logs', { order: { col: 'created_at', asc: false }, limit: 100 });
}

/* ----------------------------------------------------------------- reports */

export interface ReportInput {
  userId: string;
  category: PlasticCategory;
  quantity_kg: number;
  address: string;
  latitude: number | null;
  longitude: number | null;
  description: string;
  urgency: Urgency;
  images: File[];
}

function makeCode(): string {
  const d = new Date();
  const rnd = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `PL-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}-${rnd}`;
}

export async function createReport(input: ReportInput): Promise<WasteReport> {
  if (!input.category) throw new Error('Choose a plastic category.');
  if (!Number.isFinite(input.quantity_kg) || input.quantity_kg <= 0) throw new Error('Enter an estimated quantity in kilograms.');
  if (input.quantity_kg > 5000) throw new Error('Quantity looks too large. Contact the team for commercial loads.');
  if (input.address.trim().length < 5) throw new Error('Describe the location in at least 5 characters.');
  if (input.description.length > 800) throw new Error('Description is too long (maximum 800 characters).');
  if (input.images.length > 4) throw new Error('Add at most 4 photographs.');

  const dayAgo = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const recent = await store.select<WasteReport>('reports', {
    where: [
      { col: 'user_id', op: 'eq', value: input.userId },
      { col: 'created_at', op: 'gte', value: dayAgo },
    ],
  });
  if (recent.length >= 10) throw new Error('You reached the limit of 10 reports per day. Try again tomorrow.');
  const duplicate = recent.find(
    (r) =>
      r.category === input.category &&
      Math.abs(Number(r.quantity_kg) - input.quantity_kg) < 0.05 &&
      r.address.trim().toLowerCase() === input.address.trim().toLowerCase(),
  );
  if (duplicate) throw new Error(`This report already exists (${duplicate.code}). Track it under My Reports.`);

  const urls: string[] = [];
  for (const file of input.images) {
    const small = await compressImage(file);
    urls.push(await store.upload(small, 'reports'));
  }

  const row = await store.insert<WasteReport>('reports', {
    code: makeCode(),
    user_id: input.userId,
    category: input.category,
    quantity_kg: input.quantity_kg,
    address: input.address.trim(),
    latitude: input.latitude,
    longitude: input.longitude,
    description: input.description.trim() || null,
    urgency: input.urgency,
    status: 'submitted',
    centre_id: null,
    updated_at: nowIso(),
  });
  for (const url of urls) await store.insert('report_images', { report_id: row.id, url });
  await logAudit(null, 'report.create', 'reports', row.id, `${input.category} · ${input.quantity_kg} kg`);
  await evaluateAchievements(input.userId);
  return { ...row, images: urls };
}

export async function listReports(opts: { userId?: string; statuses?: ReportStatus[] } = {}): Promise<WasteReport[]> {
  const where: Filter[] = [];
  if (opts.userId) where.push({ col: 'user_id', op: 'eq', value: opts.userId });
  if (opts.statuses?.length) where.push({ col: 'status', op: 'in', value: opts.statuses });
  const rows = await store.select<WasteReport>('reports', { where, order: { col: 'created_at', asc: false } });
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const [images, profiles] = await Promise.all([
    store.select<{ report_id: string; url: string; created_at: string }>('report_images', {
      where: [{ col: 'report_id', op: 'in', value: ids }],
      order: { col: 'created_at', asc: true },
    }),
    store.select<Profile>('profiles'),
  ]);
  const byId = new Map(profiles.map((p) => [p.id, p]));
  return rows.map((r) => {
    const p = byId.get(r.user_id);
    return {
      ...r,
      quantity_kg: Number(r.quantity_kg),
      images: images.filter((i) => i.report_id === r.id).map((i) => i.url),
      reporter: p ? { id: p.id, full_name: p.full_name, avatar_url: p.avatar_url } : undefined,
    };
  });
}

export async function withdrawReport(reportId: string, userId: string) {
  const rows = await store.select<WasteReport>('reports', { where: [{ col: 'id', op: 'eq', value: reportId }] });
  const report = rows[0];
  if (!report) throw new Error('Report not found.');
  if (report.user_id !== userId) throw new Error('You can only withdraw your own report.');
  if (!['submitted', 'under_review', 'rejected'].includes(report.status)) {
    throw new Error('This report is already in the collection process and cannot be withdrawn.');
  }
  const images = await store.select<{ id: string }>('report_images', { where: [{ col: 'report_id', op: 'eq', value: reportId }] });
  for (const img of images) await store.remove('report_images', img.id);
  await store.remove('reports', reportId);
  await logAudit(null, 'report.withdraw', 'reports', reportId, report.code);
}

export async function deleteReport(reportId: string, actor: Profile) {
  const rows = await store.select<WasteReport>('reports', { where: [{ col: 'id', op: 'eq', value: reportId }] });
  const report = rows[0];
  if (!report) throw new Error('Report not found.');
  if (['collected', 'resolved'].includes(report.status)) {
    throw new Error('A collected report cannot be deleted. Keep the impact record.');
  }
  const [images, tasks] = await Promise.all([
    store.select<{ id: string }>('report_images', { where: [{ col: 'report_id', op: 'eq', value: reportId }] }),
    store.select<CollectionAssignment>('collection_assignments', { where: [{ col: 'report_id', op: 'eq', value: reportId }] }),
  ]);
  for (const image of images) await store.remove('report_images', image.id);
  for (const task of tasks) await store.remove('collection_assignments', task.id);
  await store.remove('reports', reportId);
  await logAudit(actor, 'report.delete', 'reports', reportId, report.code);
}

export async function setReportStatus(reportId: string, status: ReportStatus, actor: Profile, note?: string) {
  const rows = await store.select<WasteReport>('reports', { where: [{ col: 'id', op: 'eq', value: reportId }] });
  const report = rows[0];
  if (!report) throw new Error('Report not found.');
  const previous = report.status;
  if (status === 'rejected' && ['collected', 'resolved'].includes(previous)) {
    throw new Error('A collected report cannot be rejected.');
  }
  await store.update<WasteReport>('reports', reportId, { status, updated_at: nowIso() });

  if (status === 'approved' && previous !== 'approved') {
    await ensurePointsOnce(report.user_id, 10, 'report_approved', reportId);
  }
  if (status === 'rejected') {
    // Close any open collection task so a centre does not keep a rejected report.
    const tasks = await store.select<CollectionAssignment>('collection_assignments', {
      where: [{ col: 'report_id', op: 'eq', value: reportId }],
    });
    for (const task of tasks) {
      if (task.status !== 'completed' && task.status !== 'cancelled') {
        await store.update<CollectionAssignment>('collection_assignments', task.id, { status: 'cancelled', updated_at: nowIso() });
      }
    }
    await store.update<WasteReport>('reports', reportId, { centre_id: null });
  }
  const meta = REPORT_STATUSES.find((s) => s.value === status);
  await notify(report.user_id, `Report ${report.code}: ${meta?.label ?? status}`, note?.trim() || 'The status of your plastic report changed.', meta?.tone ?? 'mint', '/app/reports');
  await logAudit(actor, `report.status.${status}`, 'reports', reportId, note ?? `${previous} → ${status}`);
  await evaluateAchievements(report.user_id);
}

export async function assignReportToCentre(reportId: string, centreId: string, actor: Profile, note?: string) {
  const [reports, centres] = await Promise.all([
    store.select<WasteReport>('reports', { where: [{ col: 'id', op: 'eq', value: reportId }] }),
    store.select<RecyclingCentre>('recycling_centres', { where: [{ col: 'id', op: 'eq', value: centreId }] }),
  ]);
  const report = reports[0];
  const centre = centres[0];
  if (!report) throw new Error('Report not found.');
  if (!centre) throw new Error('Choose a recycling centre.');
  if (!centre.verified) throw new Error('Only verified centres can receive collection tasks.');
  if (['collected', 'resolved', 'rejected'].includes(report.status)) {
    throw new Error('This report is already closed and cannot be assigned again.');
  }
  // Cancel an earlier open task when the report moves to another centre.
  const previousTasks = await store.select<CollectionAssignment>('collection_assignments', {
    where: [{ col: 'report_id', op: 'eq', value: reportId }],
  });
  for (const task of previousTasks) {
    if (task.status !== 'completed' && task.status !== 'cancelled') {
      await store.update<CollectionAssignment>('collection_assignments', task.id, { status: 'cancelled', updated_at: nowIso() });
    }
  }
  await store.insert<CollectionAssignment>('collection_assignments', {
    report_id: reportId,
    centre_id: centreId,
    status: 'pending',
    note: note ?? null,
    updated_at: nowIso(),
  });
  await store.update<WasteReport>('reports', reportId, { status: 'assigned', centre_id: centreId, updated_at: nowIso() });
  await notify(report.user_id, `Collection assigned for ${report.code}`, `${centre.name} will collect the plastic.`, 'ocean', '/app/reports');
  if (centre.manager_id) {
    await notify(centre.manager_id, `New collection task: ${report.code}`, `${report.quantity_kg} kg of ${report.category} near ${report.address}.`, 'ocean', '/app/centre');
  }
  await logAudit(actor, 'report.assign', 'reports', reportId, `${centre.name}`);
}

export async function listAssignments(centreId?: string) {
  return store.select<CollectionAssignment>('collection_assignments', {
    where: centreId ? [{ col: 'centre_id', op: 'eq', value: centreId }] : [],
    order: { col: 'created_at', asc: false },
  });
}

export async function updateAssignmentStatus(id: string, status: CollectionAssignment['status'], actor: Profile) {
  await store.update<CollectionAssignment>('collection_assignments', id, { status, updated_at: nowIso() });
  await logAudit(actor, 'assignment.update', 'collection_assignments', id, status);
  if (status === 'completed') {
    const rows = await store.select<CollectionAssignment>('collection_assignments', { where: [{ col: 'id', op: 'eq', value: id }] });
    const a = rows[0];
    if (a) await setReportStatus(a.report_id, 'collected', actor, 'Collection completed by the centre.');
  }
}

/* ----------------------------------------------------------------- centres */

export interface CentreInput {
  name: string;
  address: string;
  city: string;
  pincode: string;
  latitude: number;
  longitude: number;
  phone: string | null;
  email: string | null;
  opening_hours: string | null;
  capacity_kg: number | null;
  materials: PlasticCategory[];
  notes: string | null;
  manager_id: string | null;
  verified?: boolean;
  available?: boolean;
}

export async function listCentres(opts: { verifiedOnly?: boolean } = {}): Promise<RecyclingCentre[]> {
  const rows = await store.select<RecyclingCentre>('recycling_centres', {
    where: opts.verifiedOnly ? [{ col: 'verified', op: 'eq', value: true }] : [],
    order: { col: 'name', asc: true },
  });
  if (!rows.length) return [];
  const materials = await store.select<{ centre_id: string; material: string }>('centre_materials');
  return rows.map((c) => ({
    ...c,
    latitude: Number(c.latitude),
    longitude: Number(c.longitude),
    materials: materials.filter((m) => m.centre_id === c.id).map((m) => m.material as PlasticCategory),
  }));
}

export async function saveCentre(input: CentreInput, actor: Profile, id?: string): Promise<RecyclingCentre> {
  if (actor.role !== 'admin' && actor.role !== 'centre_manager') {
    throw new Error('Only an administrator or a centre manager can save a centre.');
  }
  if (!input.name.trim()) throw new Error('Centre name is required.');
  if (!input.address.trim()) throw new Error('Address is required.');
  if (!Number.isFinite(input.latitude) || !Number.isFinite(input.longitude)) throw new Error('Add the map coordinates of the centre.');
  if (!input.materials.length) throw new Error('Choose at least one accepted plastic type.');
  const payload = {
    name: input.name.trim(),
    address: input.address.trim(),
    city: input.city.trim(),
    pincode: input.pincode.trim(),
    latitude: input.latitude,
    longitude: input.longitude,
    phone: input.phone?.trim() || null,
    email: input.email?.trim() || null,
    opening_hours: input.opening_hours?.trim() || null,
    capacity_kg: input.capacity_kg,
    notes: input.notes?.trim() || null,
    manager_id: input.manager_id,
    verified: input.verified ?? false,
    available: input.available ?? true,
  };
  let centre: RecyclingCentre;
  if (id) {
    centre = await store.update<RecyclingCentre>('recycling_centres', id, payload);
    const existing = await store.select<{ id: string }>('centre_materials', { where: [{ col: 'centre_id', op: 'eq', value: id }] });
    for (const m of existing) await store.remove('centre_materials', m.id);
  } else {
    centre = await store.insert<RecyclingCentre>('recycling_centres', payload);
  }
  for (const material of input.materials) {
    await store.insert('centre_materials', { centre_id: centre.id, material });
  }
  await logAudit(actor, id ? 'centre.update' : 'centre.create', 'recycling_centres', centre.id, input.name);
  return { ...centre, materials: input.materials };
}

export async function setCentreAvailability(id: string, available: boolean, actor: Profile) {
  const rows = await store.select<RecyclingCentre>('recycling_centres', { where: [{ col: 'id', op: 'eq', value: id }] });
  const centre = rows[0];
  if (!centre) throw new Error('Centre not found.');
  await store.update<RecyclingCentre>('recycling_centres', id, { available });
  await logAudit(actor, 'centre.availability', 'recycling_centres', id, available ? 'available' : 'unavailable');
}

export async function setCentreVerified(id: string, verified: boolean, actor: Profile) {
  if (actor.role !== 'admin') throw new Error('Only an administrator can verify a centre.');
  const rows = await store.select<RecyclingCentre>('recycling_centres', { where: [{ col: 'id', op: 'eq', value: id }] });
  const centre = rows[0];
  if (!centre) throw new Error('Centre not found.');
  await store.update<RecyclingCentre>('recycling_centres', id, { verified });
  await logAudit(actor, verified ? 'centre.verify' : 'centre.unverify', 'recycling_centres', id, centre.name);
  if (centre.manager_id) {
    await notify(
      centre.manager_id,
      verified ? 'Your centre is verified' : 'Centre verification removed',
      verified ? `${centre.name} now appears on the public map.` : `${centre.name} is hidden from the public map.`,
      verified ? 'sage' : 'amber',
      '/app/centre',
    );
  }
}

/* --------------------------------------------------------------- campaigns */

export async function listCampaigns(): Promise<Campaign[]> {
  const me = store.sessionUserId();
  const [campaigns, regs] = await Promise.all([
    store.select<Campaign>('campaigns', { order: { col: 'starts_at', asc: true } }),
    store.select<CampaignRegistration>('campaign_registrations'),
  ]);
  return campaigns.map((c) => {
    const myReg = me ? regs.find((r) => r.campaign_id === c.id && r.user_id === me) : undefined;
    return {
      ...c,
      max_participants: Number(c.max_participants),
      points: Number(c.points),
      collected_kg: Number(c.collected_kg || 0),
      registered: regs.filter((r) => r.campaign_id === c.id && r.status !== 'no_show').length,
      mine: Boolean(myReg),
      my_status: myReg?.status,
    };
  });
}

export interface CampaignInput {
  title: string;
  description: string;
  starts_at: string;
  meeting_point: string;
  latitude: number | null;
  longitude: number | null;
  max_participants: number;
  points: number;
}

export async function saveCampaign(input: CampaignInput, actor: Profile, id?: string): Promise<Campaign> {
  if (actor.role !== 'admin') throw new Error('Only an administrator can create or change campaigns.');
  if (input.title.trim().length < 4) throw new Error('Give the campaign a title.');
  if (!input.starts_at) throw new Error('Choose a date and time.');
  if (input.max_participants < 1) throw new Error('Maximum participants must be at least 1.');
  const payload = {
    title: input.title.trim(),
    description: input.description.trim(),
    starts_at: new Date(input.starts_at).toISOString(),
    meeting_point: input.meeting_point.trim(),
    latitude: input.latitude,
    longitude: input.longitude,
    max_participants: input.max_participants,
    points: input.points,
  };
  const campaign = id
    ? await store.update<Campaign>('campaigns', id, payload)
    : await store.insert<Campaign>('campaigns', { ...payload, status: 'upcoming', collected_kg: 0, before_image: null, after_image: null });
  await logAudit(actor, id ? 'campaign.update' : 'campaign.create', 'campaigns', campaign.id, input.title);
  return campaign;
}

export async function registerForCampaign(campaignId: string, userId: string) {
  const [rows, regs, profiles] = await Promise.all([
    store.select<Campaign>('campaigns', { where: [{ col: 'id', op: 'eq', value: campaignId }] }),
    store.select<CampaignRegistration>('campaign_registrations', { where: [{ col: 'campaign_id', op: 'eq', value: campaignId }] }),
    store.select<Profile>('profiles', { where: [{ col: 'id', op: 'eq', value: userId }] }),
  ]);
  const campaign = rows[0];
  if (!campaign) throw new Error('Campaign not found.');
  if (campaign.status !== 'upcoming') throw new Error('This campaign is closed.');
  if (new Date(campaign.starts_at).getTime() < Date.now()) throw new Error('This campaign has already started.');
  if (regs.some((r) => r.user_id === userId)) throw new Error('You are already registered for this campaign.');
  if (regs.length >= Number(campaign.max_participants)) throw new Error('This campaign is full.');
  await store.insert<CampaignRegistration>('campaign_registrations', { campaign_id: campaignId, user_id: userId, status: 'registered' });
  await notify(userId, 'Campaign registration confirmed', `You joined "${campaign.title}".`, 'amber', '/app/campaigns');
  await logAudit(profiles[0] ?? null, 'campaign.register', 'campaigns', campaignId, campaign.title);
  await evaluateAchievements(userId);
}

export async function cancelCampaignRegistration(campaignId: string, userId: string) {
  const regs = await store.select<CampaignRegistration>('campaign_registrations', {
    where: [
      { col: 'campaign_id', op: 'eq', value: campaignId },
      { col: 'user_id', op: 'eq', value: userId },
    ],
  });
  if (regs.some((r) => r.status === 'attended')) {
    throw new Error('Your attendance is already verified, so this registration cannot be cancelled.');
  }
  for (const r of regs) await store.remove('campaign_registrations', r.id);
}

export async function listCampaignRegistrations(campaignId: string) {
  const [regs, profiles] = await Promise.all([
    store.select<CampaignRegistration>('campaign_registrations', { where: [{ col: 'campaign_id', op: 'eq', value: campaignId }] }),
    store.select<Profile>('profiles'),
  ]);
  const byId = new Map(profiles.map((p) => [p.id, p]));
  return regs.map((r) => ({ ...r, full_name: byId.get(r.user_id)?.full_name ?? 'Member', email: byId.get(r.user_id)?.email ?? '' }));
}

export async function setAttendance(regId: string, status: CampaignRegistration['status'], actor: Profile) {
  if (actor.role !== 'admin') throw new Error('Only an administrator can verify attendance.');
  const regs = await store.select<CampaignRegistration>('campaign_registrations', { where: [{ col: 'id', op: 'eq', value: regId }] });
  const reg = regs[0];
  if (!reg) throw new Error('Registration not found.');
  await store.update<CampaignRegistration>('campaign_registrations', regId, { status });
  if (status === 'attended') {
    const campaigns = await store.select<Campaign>('campaigns', { where: [{ col: 'id', op: 'eq', value: reg.campaign_id }] });
    const points = Number(campaigns[0]?.points || 25);
    await ensurePointsOnce(reg.user_id, points, 'campaign_attended', reg.campaign_id);
    await notify(reg.user_id, 'Attendance verified', `You earned ${points} green points for ${campaigns[0]?.title ?? 'the campaign'}.`, 'sage', '/app/community');
  }
  await logAudit(actor, 'campaign.attendance', 'campaign_registrations', regId, status);
  await evaluateAchievements(reg.user_id);
}

export async function completeCampaign(
  id: string,
  input: { collected_kg: number; before_image: string | null; after_image: string | null },
  actor: Profile,
) {
  if (actor.role !== 'admin') throw new Error('Only an administrator can complete a campaign.');
  if (!Number.isFinite(input.collected_kg) || input.collected_kg <= 0) throw new Error('Enter a collected quantity above 0 kg.');
  const rows = await store.select<Campaign>('campaigns', { where: [{ col: 'id', op: 'eq', value: id }] });
  const campaign = rows[0];
  if (!campaign) throw new Error('Campaign not found.');
  if (campaign.status === 'completed') throw new Error('This campaign is already completed.');
  if (campaign.status === 'cancelled') throw new Error('A cancelled campaign cannot be completed.');
  await store.update<Campaign>('campaigns', id, {
    status: 'completed',
    collected_kg: input.collected_kg,
    before_image: input.before_image,
    after_image: input.after_image,
  });
  await store.insert<CollectedRecord>('collections', {
    report_id: null,
    centre_id: null,
    campaign_id: id,
    quantity_kg: input.collected_kg,
    category: 'Mixed plastic',
    recorded_by: actor.id,
  });
  await logAudit(actor, 'campaign.complete', 'campaigns', id, `${input.collected_kg} kg`);
}

/* -------------------------------------------------------------- volunteers */

export async function getVolunteer(userId: string): Promise<Volunteer | null> {
  const rows = await store.select<Volunteer>('volunteers', { where: [{ col: 'user_id', op: 'eq', value: userId }] });
  return rows[0] ?? null;
}

export async function listVolunteers(): Promise<Volunteer[]> {
  const [rows, profiles] = await Promise.all([store.select<Volunteer>('volunteers', { order: { col: 'created_at', asc: false } }), store.select<Profile>('profiles')]);
  const byId = new Map(profiles.map((p) => [p.id, p]));
  return rows.map((v) => ({ ...v, full_name: byId.get(v.user_id)?.full_name ?? 'Member', email: byId.get(v.user_id)?.email ?? '' }));
}

export async function applyVolunteer(userId: string, input: { activities: string[]; area: string; availability: string }) {
  if (!input.activities.length) throw new Error('Choose at least one activity type.');
  if (!input.area.trim()) throw new Error('Add your preferred area.');
  const existing = await getVolunteer(userId);
  if (existing) {
    await store.update<Volunteer>('volunteers', existing.id, { activities: input.activities, area: input.area, availability: input.availability, status: 'pending' });
  } else {
    await store.insert<Volunteer>('volunteers', { user_id: userId, ...input, status: 'pending' });
  }
  await logAudit(null, 'volunteer.apply', 'volunteers', userId, input.area);
  await evaluateAchievements(userId);
}

export async function setVolunteerStatus(id: string, status: Volunteer['status'], actor: Profile) {
  if (actor.role !== 'admin') throw new Error('Only an administrator can review volunteer applications.');
  const rows = await store.select<Volunteer>('volunteers', { where: [{ col: 'id', op: 'eq', value: id }] });
  const vol = rows[0];
  if (!vol) throw new Error('Volunteer application not found.');
  await store.update<Volunteer>('volunteers', id, { status });
  if (status === 'approved') {
    const profiles = await store.select<Profile>('profiles', { where: [{ col: 'id', op: 'eq', value: vol.user_id }] });
    const p = profiles[0];
    if (p && p.role === 'citizen') await store.update<Profile>('profiles', p.id, { role: 'volunteer' });
    await notify(vol.user_id, 'Volunteer application accepted', 'You are now part of the PlasticLoop volunteer network.', 'lavender', '/app/community');
  } else if (status === 'rejected') {
    await notify(vol.user_id, 'Volunteer application not accepted', 'You can apply again with different preferences.', 'coral', '/app/community');
  }
  await logAudit(actor, `volunteer.${status}`, 'volunteers', id, vol.area);
}

/* ------------------------------------------------------------- collections */

export async function listCollections(): Promise<CollectedRecord[]> {
  return store.select<CollectedRecord>('collections', { order: { col: 'created_at', asc: false } });
}

export async function recordCollection(
  input: { report_id: string | null; centre_id: string | null; quantity_kg: number; category: PlasticCategory | null; recorded_by: string },
  actor: Profile,
) {
  if (!Number.isFinite(input.quantity_kg) || input.quantity_kg <= 0) throw new Error('Enter the collected quantity in kilograms.');
  const record = await store.insert<CollectedRecord>('collections', { ...input, campaign_id: null });
  if (input.report_id) {
    await setReportStatus(input.report_id, 'collected', actor, `${input.quantity_kg} kg recorded at the centre.`);
  }
  const points = Math.min(100, Math.round(input.quantity_kg * 2));
  if (points > 0) await ensurePointsOnce(input.recorded_by, points, 'collection_verified', record.id);
  await evaluateAchievements(input.recorded_by);
  await logAudit(actor, 'collection.record', 'collections', record.id, `${input.quantity_kg} kg`);
  return record;
}

/* ------------------------------------------------------- points & badges */

async function ensurePointsOnce(userId: string, amount: number, reason: string, refId: string) {
  const rows = await store.select<PointTransaction>('point_transactions', {
    where: [
      { col: 'user_id', op: 'eq', value: userId },
      { col: 'reason', op: 'eq', value: reason },
      { col: 'ref_id', op: 'eq', value: refId },
    ],
  });
  if (rows.length) return;
  await store.awardPoints(userId, amount, reason, refId);
}

export async function listPoints(userId: string) {
  return store.select<PointTransaction>('point_transactions', { where: [{ col: 'user_id', op: 'eq', value: userId }], order: { col: 'created_at', asc: false }, limit: 100 });
}

export async function leaderboard(period: 'all' | 'month' = 'all') {
  const [profiles, txs] = await Promise.all([store.select<Profile>('profiles'), store.select<PointTransaction>('point_transactions')]);
  const month = monthKey(new Date().toISOString());
  const scores = profiles
    .filter((p) => !p.suspended)
    .map((p) => ({
      profile: p,
      points:
        period === 'all'
          ? Number(p.points || 0)
          : txs.filter((t) => t.user_id === p.id && monthKey(t.created_at) === month).reduce((s, t) => s + Number(t.amount), 0),
    }))
    .sort((a, b) => b.points - a.points);
  return scores;
}

export async function cityLeaderboard() {
  const [profiles, collections] = await Promise.all([store.select<Profile>('profiles'), store.select<CollectedRecord>('collections')]);
  const byCity = new Map<string, { city: string; members: number; points: number }>();
  for (const p of profiles) {
    const city = (p.city || 'Not set').trim();
    const entry = byCity.get(city) ?? { city, members: 0, points: 0 };
    entry.members += 1;
    entry.points += Number(p.points || 0);
    byCity.set(city, entry);
  }
  return [...byCity.values()].sort((a, b) => b.points - a.points);
}

export async function listAchievements(): Promise<Achievement[]> {
  return store.select<Achievement>('achievements', { order: { col: 'points_required', asc: true } });
}

export async function myAchievements(userId: string) {
  const [all, mine] = await Promise.all([listAchievements(), store.select<UserAchievement>('user_achievements', { where: [{ col: 'user_id', op: 'eq', value: userId }] })]);
  const earned = new Map(mine.map((m) => [m.achievement_id, m.earned_at]));
  return all.map((a) => ({ achievement: a, earned_at: earned.get(a.id) ?? null }));
}

export async function evaluateAchievements(userId: string) {
  const [profiles, reports, vols, regs, collections, all, mine] = await Promise.all([
    store.select<Profile>('profiles', { where: [{ col: 'id', op: 'eq', value: userId }] }),
    store.select<WasteReport>('reports', { where: [{ col: 'user_id', op: 'eq', value: userId }] }),
    store.select<Volunteer>('volunteers', { where: [{ col: 'user_id', op: 'eq', value: userId }] }),
    store.select<CampaignRegistration>('campaign_registrations', { where: [{ col: 'user_id', op: 'eq', value: userId }] }),
    store.select<CollectedRecord>('collections', { where: [{ col: 'recorded_by', op: 'eq', value: userId }] }),
    listAchievements(),
    store.select<UserAchievement>('user_achievements', { where: [{ col: 'user_id', op: 'eq', value: userId }] }),
  ]);
  const profile = profiles[0];
  if (!profile) return;
  const earned = new Set(mine.map((m) => m.achievement_id));
  const approved = reports.filter((r) => ['approved', 'assigned', 'in_progress', 'collected', 'resolved'].includes(r.status)).length;
  const attended = regs.filter((r) => r.status === 'attended').length;
  const collectedKg = collections.reduce((s, c) => s + Number(c.quantity_kg || 0), 0);
  const totalCollectedByCampaigns = attended;
  const ok: Record<string, boolean> = {
    first_report: reports.length >= 1,
    reporter_10: approved >= 10,
    points_100: Number(profile.points || 0) >= 100,
    points_500: Number(profile.points || 0) >= 500,
    points_1000: Number(profile.points || 0) >= 1000,
    volunteer: vols.length > 0 && vols[0].status === 'approved',
    campaign: totalCollectedByCampaigns >= 1,
    collector_50: collectedKg >= 50,
  };
  for (const a of all) {
    if (ok[a.key] && !earned.has(a.id)) {
      await store.insert('user_achievements', { user_id: userId, achievement_id: a.id });
      await notify(userId, `Badge earned: ${a.title}`, a.description, 'amber', '/app/community');
    }
  }
}

/* --------------------------------------------------------------- profiles */

export async function listUsers(): Promise<Profile[]> {
  return store.select<Profile>('profiles', { order: { col: 'created_at', asc: false } });
}

export async function updateProfile(userId: string, patch: Partial<Pick<Profile, 'full_name' | 'phone' | 'city' | 'avatar_url'>>, avatar?: File | null) {
  let avatar_url = patch.avatar_url;
  if (avatar) {
    const small = await compressImage(avatar, 600, 0.8);
    avatar_url = await store.upload(small, 'avatars');
  }
  const clean = { ...patch, ...(avatar ? { avatar_url } : {}) };
  if (clean.full_name !== undefined && clean.full_name.trim().length < 2) throw new Error('Name is too short.');
  return store.update<Profile>('profiles', userId, clean);
}

export async function setUserRole(userId: string, role: Role, actor: Profile) {
  if (actor.role !== 'admin') throw new Error('Only an administrator can change roles.');
  const rows = await store.select<Profile>('profiles', { where: [{ col: 'id', op: 'eq', value: userId }] });
  const target = rows[0];
  if (!target) throw new Error('User not found.');
  if (target.id === actor.id) throw new Error('You cannot change your own role.');
  await store.update<Profile>('profiles', userId, { role });
  await notify(userId, 'Your role changed', `You are now a ${role.replace('_', ' ')} on PlasticLoop.`, 'ocean', '/app/profile');
  await logAudit(actor, 'user.role', 'profiles', userId, role);
}

export async function setUserSuspended(userId: string, suspended: boolean, actor: Profile) {
  if (actor.role !== 'admin') throw new Error('Only an administrator can suspend accounts.');
  if (userId === actor.id) throw new Error('You cannot suspend your own account.');
  await store.update<Profile>('profiles', userId, { suspended });
  await logAudit(actor, suspended ? 'user.suspend' : 'user.restore', 'profiles', userId);
}

/* ------------------------------------------------------------- analytics */

export interface ImpactStats {
  reportedKg: number;
  collectedKg: number;
  recycledKg: number;
  reports: number;
  resolved: number;
  openReports: number;
  volunteers: number;
  centres: number;
  campaignsCompleted: number;
  participants: number;
  monthly: { month: string; reported: number; collected: number }[];
  categories: { name: string; kg: number }[];
  areas: { area: string; kg: number }[];
  campaignPerf: { name: string; collected: number; participants: number }[];
}

export async function getImpact(from?: string, to?: string): Promise<ImpactStats> {
  const [reports, collections, centres, volunteers, campaigns, regs] = await Promise.all([
    listReports(),
    listCollections(),
    listCentres(),
    listVolunteers(),
    listCampaigns(),
    store.select<CampaignRegistration>('campaign_registrations'),
  ]);
  const inRange = (iso: string) => (!from || iso >= from) && (!to || iso <= to);
  const reportsIn = reports.filter((r) => inRange(r.created_at));
  const collectionsIn = collections.filter((c) => inRange(c.created_at));
  const verifiedCentres = new Set(centres.filter((c) => c.verified).map((c) => c.id));

  const reportedKg = reportsIn.filter((r) => r.status !== 'rejected').reduce((s, r) => s + Number(r.quantity_kg || 0), 0);
  const collectedKg = collectionsIn.reduce((s, c) => s + Number(c.quantity_kg || 0), 0);
  const recycledKg = collectionsIn.filter((c) => c.centre_id && verifiedCentres.has(c.centre_id)).reduce((s, c) => s + Number(c.quantity_kg || 0), 0);

  const months = lastMonths(6);
  const monthly = months.map((key) => ({
    month: key,
    reported: reportsIn.filter((r) => monthKey(r.created_at) === key && r.status !== 'rejected').reduce((s, r) => s + Number(r.quantity_kg || 0), 0),
    collected: collectionsIn.filter((c) => monthKey(c.created_at) === key).reduce((s, c) => s + Number(c.quantity_kg || 0), 0),
  }));

  const catMap = new Map<string, number>();
  for (const r of reportsIn.filter((r) => r.status !== 'rejected')) {
    catMap.set(r.category, (catMap.get(r.category) ?? 0) + Number(r.quantity_kg || 0));
  }
  const categories = [...catMap.entries()].map(([name, kg]) => ({ name: CATEGORY_SHORT[name as PlasticCategory] ?? name, kg })).sort((a, b) => b.kg - a.kg);

  const areaMap = new Map<string, number>();
  for (const r of reportsIn.filter((r) => r.status !== 'rejected')) {
    const area = r.address.split(',')[0].trim() || 'Unknown';
    areaMap.set(area, (areaMap.get(area) ?? 0) + Number(r.quantity_kg || 0));
  }
  const areas = [...areaMap.entries()].map(([area, kg]) => ({ area, kg })).sort((a, b) => b.kg - a.kg).slice(0, 8);

  return {
    reportedKg,
    collectedKg,
    recycledKg,
    reports: reportsIn.length,
    resolved: reportsIn.filter((r) => r.status === 'resolved' || r.status === 'collected').length,
    openReports: reportsIn.filter((r) => ['submitted', 'under_review', 'approved', 'assigned', 'in_progress'].includes(r.status)).length,
    volunteers: volunteers.filter((v) => v.status === 'approved').length,
    centres: verifiedCentres.size,
    campaignsCompleted: campaigns.filter((c) => c.status === 'completed').length,
    participants: regs.filter((r) => r.status === 'attended').length,
    monthly,
    categories,
    areas,
    campaignPerf: campaigns
      .filter((c) => c.status === 'completed')
      .map((c) => ({ name: c.title.slice(0, 18), collected: Number(c.collected_kg || 0), participants: c.registered ?? 0 })),
  };
}

export async function getProfileStats(userId: string) {
  const [reports, collections, txs, regs, campaigns] = await Promise.all([
    listReports({ userId }),
    store.select<CollectedRecord>('collections', { where: [{ col: 'recorded_by', op: 'eq', value: userId }] }),
    listPoints(userId),
    store.select<CampaignRegistration>('campaign_registrations', { where: [{ col: 'user_id', op: 'eq', value: userId }] }),
    listCampaigns(),
  ]);
  const reportedKg = reports.filter((r) => r.status !== 'rejected').reduce((s, r) => s + Number(r.quantity_kg || 0), 0);
  const collectedKg = collections.reduce((s, c) => s + Number(c.quantity_kg || 0), 0);
  const resolved = reports.filter((r) => r.status === 'resolved' || r.status === 'collected').length;
  const months = lastMonths(6);
  const monthly = months.map((key) => ({
    month: key,
    points: txs.filter((t) => monthKey(t.created_at) === key).reduce((s, t) => s + Number(t.amount), 0),
  }));
  const attendedIds = new Set(regs.filter((r) => r.status === 'attended').map((r) => r.campaign_id));
  return {
    reports,
    reportedKg,
    collectedKg,
    resolved,
    monthly,
    points: txs.reduce((s, t) => s + Number(t.amount), 0),
    campaigns: campaigns.filter((c) => attendedIds.has(c.id)),
    upcoming: campaigns.filter((c) => c.status === 'upcoming'),
    registrations: regs,
  };
}

export async function publicFeed() {
  const [reports, campaigns] = await Promise.all([
    store.select<WasteReport>('reports', { order: { col: 'created_at', asc: false }, limit: 6 }),
    store.select<Campaign>('campaigns', { order: { col: 'starts_at', asc: false }, limit: 4 }),
  ]);
  const safe = reports
    .filter((r) => r.status !== 'rejected')
    .map((r) => ({ id: r.id, category: r.category, quantity_kg: Number(r.quantity_kg), status: r.status, city: r.address.split(',')[0], created_at: r.created_at }));
  return { reports: safe, campaigns };
}

export { REPORT_STATUSES };
