export type Role = 'citizen' | 'volunteer' | 'centre_manager' | 'admin';

export const ROLE_LABELS: Record<Role, string> = {
  citizen: 'Citizen',
  volunteer: 'Volunteer',
  centre_manager: 'Recycling centre manager',
  admin: 'Administrator',
};

export const PLASTIC_CATEGORIES = [
  'PET bottles',
  'HDPE containers',
  'LDPE packaging',
  'Plastic wrappers',
  'PP packaging',
  'Mixed plastic',
  'Other / unidentified',
] as const;
export type PlasticCategory = (typeof PLASTIC_CATEGORIES)[number];

export const CATEGORY_SHORT: Record<PlasticCategory, string> = {
  'PET bottles': 'PET',
  'HDPE containers': 'HDPE',
  'LDPE packaging': 'LDPE',
  'Plastic wrappers': 'Wrappers',
  'PP packaging': 'PP',
  'Mixed plastic': 'Mixed',
  'Other / unidentified': 'Other',
};

export type ReportStatus =
  | 'submitted'
  | 'under_review'
  | 'approved'
  | 'assigned'
  | 'in_progress'
  | 'collected'
  | 'resolved'
  | 'rejected';

export const REPORT_STATUSES: { value: ReportStatus; label: string; tone: Tone }[] = [
  { value: 'submitted', label: 'Submitted', tone: 'neutral' },
  { value: 'under_review', label: 'Under review', tone: 'amber' },
  { value: 'approved', label: 'Approved', tone: 'mint' },
  { value: 'assigned', label: 'Assigned', tone: 'ocean' },
  { value: 'in_progress', label: 'Collection in progress', tone: 'lavender' },
  { value: 'collected', label: 'Collected', tone: 'sage' },
  { value: 'resolved', label: 'Resolved', tone: 'sage' },
  { value: 'rejected', label: 'Rejected', tone: 'coral' },
];

export type Tone = 'neutral' | 'mint' | 'sage' | 'ocean' | 'lavender' | 'amber' | 'coral';

export const URGENCIES = ['low', 'medium', 'high'] as const;
export type Urgency = (typeof URGENCIES)[number];

export type Table =
  | 'profiles'
  | 'reports'
  | 'report_images'
  | 'recycling_centres'
  | 'centre_materials'
  | 'collection_assignments'
  | 'volunteers'
  | 'campaigns'
  | 'campaign_registrations'
  | 'collections'
  | 'point_transactions'
  | 'achievements'
  | 'user_achievements'
  | 'notifications'
  | 'audit_logs';

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  city: string | null;
  avatar_url: string | null;
  role: Role;
  points: number;
  suspended: boolean;
  created_at: string;
}

export interface WasteReport {
  id: string;
  code: string;
  user_id: string;
  category: PlasticCategory;
  quantity_kg: number;
  address: string;
  latitude: number | null;
  longitude: number | null;
  description: string | null;
  urgency: Urgency;
  status: ReportStatus;
  centre_id: string | null;
  created_at: string;
  updated_at: string;
  reporter?: Pick<Profile, 'id' | 'full_name' | 'avatar_url'>;
  images: string[];
}

export interface RecyclingCentre {
  id: string;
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
  verified: boolean;
  available: boolean;
  manager_id: string | null;
  notes: string | null;
  materials: PlasticCategory[];
  created_at: string;
}

export interface CollectionAssignment {
  id: string;
  report_id: string;
  centre_id: string;
  status: 'pending' | 'accepted' | 'in_progress' | 'completed' | 'cancelled';
  note: string | null;
  created_at: string;
  updated_at: string;
}

export interface Volunteer {
  id: string;
  user_id: string;
  activities: string[];
  area: string;
  availability: string;
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
  full_name?: string;
  email?: string;
}

export interface Campaign {
  id: string;
  title: string;
  description: string;
  starts_at: string;
  meeting_point: string;
  latitude: number | null;
  longitude: number | null;
  max_participants: number;
  points: number;
  status: 'upcoming' | 'completed' | 'cancelled';
  collected_kg: number;
  before_image: string | null;
  after_image: string | null;
  created_at: string;
  registered?: number;
  mine?: boolean;
  my_status?: CampaignRegistration['status'];
}

export interface CampaignRegistration {
  id: string;
  campaign_id: string;
  user_id: string;
  status: 'registered' | 'attended' | 'no_show';
  created_at: string;
}

export interface CollectedRecord {
  id: string;
  report_id: string | null;
  centre_id: string | null;
  campaign_id: string | null;
  quantity_kg: number;
  category: PlasticCategory | null;
  recorded_by: string;
  created_at: string;
}

export interface PointTransaction {
  id: string;
  user_id: string;
  amount: number;
  reason: string;
  ref_id: string | null;
  created_at: string;
}

export interface Achievement {
  id: string;
  key: string;
  title: string;
  description: string;
  icon: string;
  points_required: number;
}

export interface UserAchievement {
  id: string;
  user_id: string;
  achievement_id: string;
  earned_at: string;
}

export interface AppNotification {
  id: string;
  user_id: string;
  title: string;
  body: string;
  tone: Tone;
  link: string | null;
  read: boolean;
  created_at: string;
}

export interface AuditLog {
  id: string;
  actor_id: string;
  actor_name: string;
  action: string;
  entity: string;
  entity_id: string | null;
  details: string | null;
  created_at: string;
}

export type FilterOp = 'eq' | 'neq' | 'in' | 'gte' | 'lte';

export interface Filter {
  col: string;
  op: FilterOp;
  value: unknown;
}

export interface SelectOptions {
  where?: Filter[];
  order?: { col: string; asc?: boolean };
  limit?: number;
}

export interface Store {
  mode: 'local' | 'supabase';
  signUp(email: string, password: string, fullName: string): Promise<void>;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  sessionUserId(): string | null;
  loadProfile(): Promise<Profile | null>;
  onAuthChange(cb: () => void): () => void;
  /** Called when saved data changes (other tabs in local mode). */
  onDataChange(cb: () => void): () => void;
  resetPassword(email: string): Promise<void>;
  updatePassword(password: string): Promise<void>;
  deleteAccount(): Promise<void>;
  select<T>(table: Table, opts?: SelectOptions): Promise<T[]>;
  insert<T>(table: Table, row: Record<string, unknown>): Promise<T>;
  update<T>(table: Table, id: string, patch: Record<string, unknown>): Promise<T>;
  remove(table: Table, id: string): Promise<void>;
  upload(file: File, folder: string): Promise<string>;
  awardPoints(userId: string, amount: number, reason: string, refId?: string): Promise<void>;
}
