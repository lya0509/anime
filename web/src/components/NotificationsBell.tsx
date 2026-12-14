import React, { useEffect, useState } from 'react';
import { Bell, CheckCheck, RefreshCw } from 'lucide-react';
import { api } from '../api/client.ts';

interface NotificationItem {
  id: string;
  animeId: string;
  title: string;
  episode: number;
  message: string;
  createdAt: string;
  read: boolean;
}

export function NotificationsBell() {
  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [trackedCount, setTrackedCount] = useState(0);
  const [checking, setChecking] = useState(false);

  const load = async () => {
    try {
      const data = await api.getNotifications();
      setUnreadCount(data.unreadCount);
      setItems(data.items);
      setTrackedCount(data.tracked.length);
    } catch {
      // ignore transient errors
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleCheckNow = async () => {
    setChecking(true);
    try {
      await api.checkReleases();
      await load();
    } finally {
      setChecking(false);
    }
  };

  const handleMarkRead = async () => {
    await api.markNotificationsRead();
    await load();
  };

  return (
    <div style={{ position: 'relative' }}>
      <button
        className="btn-secondary"
        aria-label="Notificaciones de estrenos"
        onClick={() => {
          setOpen((v) => !v);
          if (!open) void load();
        }}
        style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
      >
        <Bell size={16} />
        {unreadCount > 0 && (
          <span
            style={{
              background: 'var(--accent, #f97316)',
              color: '#fff',
              borderRadius: '999px',
              padding: '0.05rem 0.45rem',
              fontSize: '0.72rem',
              fontWeight: 700,
              lineHeight: 1.3,
            }}
          >
            {unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Panel de notificaciones"
          style={{
            position: 'absolute',
            right: 0,
            top: 'calc(100% + 0.5rem)',
            width: '320px',
            maxWidth: '90vw',
            background: 'rgba(15, 18, 28, 0.96)',
            border: '1px solid rgba(255,255,255,0.12)',
            borderRadius: '14px',
            padding: '0.9rem',
            boxShadow: '0 18px 40px rgba(0,0,0,0.55)',
            zIndex: 100,
            color: '#fff',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem' }}>
            <div>
              <strong style={{ fontSize: '0.95rem' }}>Notificaciones</strong>
              <div style={{ fontSize: '0.75rem', opacity: 0.7 }}>
                Siguiendo {trackedCount} {trackedCount === 1 ? 'anime' : 'animes'}
              </div>
            </div>
            <div style={{ display: 'flex', gap: '0.35rem' }}>
              <button
                className="btn-secondary"
                onClick={handleCheckNow}
                disabled={checking}
                title="Revisar estrenos ahora"
                style={{ padding: '0.3rem 0.5rem', fontSize: '0.75rem' }}
              >
                <RefreshCw size={13} />
              </button>
              {unreadCount > 0 && (
                <button
                  className="btn-secondary"
                  onClick={handleMarkRead}
                  title="Marcar todas como leídas"
                  style={{ padding: '0.3rem 0.5rem', fontSize: '0.75rem' }}
                >
                  <CheckCheck size={13} />
                </button>
              )}
            </div>
          </div>

          {items.length === 0 ? (
            <p style={{ fontSize: '0.82rem', opacity: 0.75, margin: '0.5rem 0' }}>
              Sin alertas nuevas todavía. Cuando salga un episodio de tus animes seguidos aparecerá aquí.
            </p>
          ) : (
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: '260px', overflowY: 'auto' }}>
              {items.map((item) => (
                <li
                  key={item.id}
                  style={{
                    padding: '0.6rem',
                    borderRadius: '10px',
                    background: item.read ? 'rgba(255,255,255,0.04)' : 'rgba(249, 115, 22, 0.14)',
                    border: item.read ? '1px solid rgba(255,255,255,0.06)' : '1px solid rgba(249, 115, 22, 0.35)',
                    fontSize: '0.82rem',
                  }}
                >
                  <div style={{ fontWeight: 600 }}>{item.message}</div>
                  <div style={{ fontSize: '0.72rem', opacity: 0.65, marginTop: '0.2rem' }}>
                    Ep. {item.episode} · {new Date(item.createdAt).toLocaleTimeString()}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
