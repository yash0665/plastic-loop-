import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Building2,
  CalendarDays,
  ChevronLeft,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  PlusCircle,
  Recycle,
  Settings as SettingsIcon,
  ShieldCheck,
  User,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '../lib/auth';
import { backendMode, listNotifications } from '../lib/store';
import type { Role } from '../lib/types';
import { Avatar } from './ui';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
  roles?: Role[];
}

const MAIN_NAV: NavItem[] = [
  { to: '/app', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/app/report', label: 'Report Waste', icon: PlusCircle },
  { to: '/app/reports', label: 'My Reports', icon: ClipboardList },
  { to: '/app/map', label: 'Collection Points', icon: MapPin },
  { to: '/app/campaigns', label: 'Campaigns', icon: CalendarDays },
  { to: '/app/community', label: 'Community', icon: Users },
  { to: '/app/impact', label: 'Impact Analytics', icon: BarChart3 },
  { to: '/app/notifications', label: 'Notifications', icon: Bell },
  { to: '/app/profile', label: 'Profile', icon: User },
  { to: '/app/settings', label: 'Settings', icon: SettingsIcon },
];

const ROLE_NAV: NavItem[] = [
  { to: '/app/centre', label: 'My Centre', icon: Building2, roles: ['centre_manager', 'admin'] },
  { to: '/app/admin', label: 'Admin', icon: ShieldCheck, roles: ['admin'] },
];

export default function Layout() {
  const { profile, signOut, refresh } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('pl.sidebar') === '1');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    localStorage.setItem('pl.sidebar', collapsed ? '1' : '0');
  }, [collapsed]);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  // Points and roles change when an admin acts, so reload the profile on each page.
  useEffect(() => {
    void refresh();
  }, [location.pathname, refresh]);

  useEffect(() => {
    if (!profile) return;
    let alive = true;
    const load = () =>
      listNotifications(profile.id)
        .then((rows) => alive && setUnread(rows.filter((r) => !r.read).length))
        .catch(() => undefined);
    load();
    const timer = window.setInterval(load, 30000);
    const onRead = () => load();
    window.addEventListener('pl:notifications', onRead);
    return () => {
      alive = false;
      window.clearInterval(timer);
      window.removeEventListener('pl:notifications', onRead);
    };
  }, [profile, location.pathname]);

  if (!profile) return null;

  const nav = MAIN_NAV;
  const roleNav = ROLE_NAV.filter((n) => n.roles?.includes(profile.role));

  const handleLogout = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors duration-150 ${
      isActive ? 'bg-sage/10 text-sage' : 'text-ink2 hover:bg-raised/70 hover:text-ink'
    }`;

  const sidebar = (mini: boolean) => (
    <>
      <div className="flex h-16 items-center gap-2 px-4">
        <Link to="/app" className="flex min-w-0 items-center gap-2.5" aria-label="PlasticLoop dashboard">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-sage/15 text-sage">
            <Recycle className="h-5 w-5" />
          </span>
          {!mini && (
            <span className="min-w-0">
              <span className="block truncate text-sm font-extrabold text-ink">PlasticLoop</span>
              <span className="block truncate text-[10px] uppercase tracking-wider text-ink3">Second Life</span>
            </span>
          )}
        </Link>
        <button onClick={() => setMobileOpen(false)} className="ml-auto rounded-lg p-1.5 text-ink3 hover:bg-raised hover:text-ink md:hidden" aria-label="Close menu">
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 pb-4 pt-2" aria-label="Main navigation">
        {nav.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end} className={linkClass} title={mini ? item.label : undefined}>
            <item.icon className="h-[18px] w-[18px] shrink-0" />
            {!mini && <span className="truncate">{item.label}</span>}
            {!mini && item.label === 'Notifications' && unread > 0 && (
              <span className="ml-auto rounded-full bg-coral px-1.5 py-0.5 text-[10px] font-bold text-[#2b1f22]">{unread}</span>
            )}
          </NavLink>
        ))}
        {roleNav.length > 0 && <div className="my-2 border-t border-line/60" />}
        {roleNav.map((item) => (
          <NavLink key={item.to} to={item.to} className={linkClass} title={mini ? item.label : undefined}>
            <item.icon className="h-[18px] w-[18px] shrink-0" />
            {!mini && <span className="truncate">{item.label}</span>}
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-line/60 p-2.5">
        <button
          onClick={handleLogout}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-ink2 transition-colors hover:bg-coral/10 hover:text-coral"
          title="Log out"
        >
          <LogOut className="h-[18px] w-[18px] shrink-0" />
          {!mini && 'Logout'}
        </button>
        {!mini && (
          <p className="mt-2 px-3 text-[10px] leading-relaxed text-ink3">
            {backendMode === 'local' ? 'Local workspace · data stays in this browser' : 'Connected to Supabase'}
          </p>
        )}
      </div>
    </>
  );

  const active =
    [...nav, ...roleNav].find((n) =>
      n.end ? location.pathname === n.to : location.pathname === n.to || location.pathname.startsWith(`${n.to}/`),
    )?.label ?? 'PlasticLoop';

  return (
    <div className="min-h-screen bg-bg">
      <aside
        className="fixed inset-y-0 left-0 z-[1100] hidden flex-col border-r border-line bg-sidebar transition-[width] duration-300 md:flex"
        style={{ width: collapsed ? 76 : 260 }}
      >
        {sidebar(collapsed)}
      </aside>

      <div className="md:hidden">
        <div
          className={`fixed inset-0 z-[1050] bg-black/60 transition-opacity duration-300 ${mobileOpen ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
          onClick={() => setMobileOpen(false)}
          aria-hidden
        />
        <aside
          className={`fixed inset-y-0 left-0 z-[1100] flex w-[272px] flex-col border-r border-line bg-sidebar transition-transform duration-300 ${
            mobileOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
          aria-label="Mobile navigation"
        >
          {sidebar(false)}
        </aside>
      </div>

      <div className={`flex min-h-screen flex-col transition-[padding] duration-300 ${collapsed ? 'md:pl-[76px]' : 'md:pl-[260px]'}`}>
        <header className="sticky top-0 z-[1000] flex h-16 items-center gap-3 border-b border-line/70 bg-bg/90 px-4 backdrop-blur md:px-8">
          <button onClick={() => setMobileOpen(true)} className="rounded-lg p-2 text-ink2 hover:bg-raised md:hidden" aria-label="Open menu">
            <Menu className="h-5 w-5" />
          </button>
          <button
            onClick={() => setCollapsed((v) => !v)}
            className="hidden rounded-lg border border-line/70 p-1.5 text-ink3 hover:bg-raised hover:text-ink md:inline-flex"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <ChevronLeft className={`h-4 w-4 transition-transform ${collapsed ? 'rotate-180' : ''}`} />
          </button>
          <span className="truncate text-sm font-semibold text-ink2">{active}</span>
          <div className="ml-auto flex items-center gap-1.5">
            <Link to="/app/notifications" className="relative rounded-lg p-2 text-ink2 hover:bg-raised hover:text-ink" aria-label="Notifications">
              <Bell className="h-5 w-5" />
              {unread > 0 && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-coral ring-2 ring-bg" />}
            </Link>
            <Link to="/app/profile" className="rounded-full hover:opacity-90" aria-label="Your profile">
              <Avatar name={profile.full_name} url={profile.avatar_url} size={32} />
            </Link>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 md:px-8 md:py-8">
          <div className="mx-auto w-full max-w-6xl fade-in">
            {backendMode === 'local' && (
              <div className="mb-4 rounded-xl border border-amber/30 bg-amber/10 px-3 py-2 text-xs text-ink2">
                Local mode: data is saved in this browser only. Other browsers and devices cannot see these accounts. Connect Supabase to share data between people.
              </div>
            )}
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
