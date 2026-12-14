import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck, Loader2 } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { listNotifications, markAllNotificationsRead, markNotificationRead } from '../lib/store';
import type { AppNotification } from '../lib/types';
import { timeAgo } from '../lib/utils';
import { EmptyState, PageHeader, Tabs, useToast } from '../components/ui';

const dot: Record<string, string> = {
  neutral: 'bg-ink3',
  mint: 'bg-mint',
  sage: 'bg-sage',
  ocean: 'bg-ocean',
  lavender: 'bg-lavender',
  amber: 'bg-amber',
  coral: 'bg-coral',
};

export default function Notifications() {
  const { profile } = useAuth();
  const { push } = useToast();
  const [rows, setRows] = useState<AppNotification[]>([]);
  const [tab, setTab] = useState<'all' | 'unread'>('all');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    if (!profile) return;
    try {
      setRows(await listNotifications(profile.id));
    } catch (e) {
      push((e as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile]);

  if (!profile) return null;
  const unread = rows.filter((r) => !r.read);
  const visible = tab === 'unread' ? unread : rows;

  const markAll = async () => {
    try {
      await markAllNotificationsRead(profile.id);
      await load();
      window.dispatchEvent(new Event('pl:notifications'));
      push('All notifications marked as read.', 'success');
    } catch (e) {
      push((e as Error).message, 'error');
    }
  };

  const open = async (n: AppNotification) => {
    if (!n.read) {
      await markNotificationRead(n.id).catch(() => undefined);
      setRows((prev) => prev.map((r) => (r.id === n.id ? { ...r, read: true } : r)));
      window.dispatchEvent(new Event('pl:notifications'));
    }
  };

  return (
    <div>
      <PageHeader
        title="Notifications"
        description="Status changes, assigned collections, campaigns and badges."
        actions={
          unread.length > 0 ? (
            <button onClick={markAll} className="btn-secondary">
              <CheckCheck className="h-4 w-4" /> Mark all read
            </button>
          ) : undefined
        }
      />

      <div className="mb-4">
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { value: 'all', label: `All (${rows.length})` },
            { value: 'unread', label: `Unread (${unread.length})` },
          ]}
        />
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-ink3">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading notifications…
        </div>
      ) : visible.length === 0 ? (
        <EmptyState
          icon={Bell}
          title={tab === 'unread' ? 'No unread notifications' : 'No notifications yet'}
          description="You will get a message when your report is reviewed, a collection is assigned or you earn a badge."
        />
      ) : (
        <ul className="space-y-2">
          {visible.map((n) => (
            <li key={n.id} className={`card p-4 transition-colors ${n.read ? '' : 'border-sage/25 bg-sage/[0.04]'}`}>
              <div className="flex gap-3">
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${dot[n.tone] ?? 'bg-ink3'}`} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className={`text-sm ${n.read ? 'text-ink2' : 'font-semibold text-ink'}`}>{n.title}</p>
                    <span className="text-[11px] text-ink3">{timeAgo(n.created_at)}</span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-ink2">{n.body}</p>
                  <div className="mt-2 flex items-center gap-3 text-[11px]">
                    {n.link && (
                      <Link to={n.link} onClick={() => open(n)} className="text-mint hover:underline">
                        Open
                      </Link>
                    )}
                    {!n.read && (
                      <button onClick={() => open(n)} className="text-ink3 hover:text-ink">
                        Mark as read
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
