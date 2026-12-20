import React, { useState, useEffect } from 'react';
import { useI18n, formatDateTime } from '@/lib/i18n';
import { base44 } from '@/api/base44Client';
import { Link } from 'react-router-dom';
import { syncNotifications, fetchNotifData, loadNotifSettings } from '@/lib/notificationEngine';
import {
  Bell, Check, CheckCheck, Trash2, X, Send, ArrowDownLeft, CreditCard,
  ArrowLeftRight, TrendingUp, AlertTriangle, RefreshCw, Shield, Info,
  Zap, Wallet, PiggyBank, ArrowUpRight
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

const TYPE_CONFIG = {
  pix_sent:          { icon: Send,          color: 'text-rose-600',    bg: 'bg-rose-100 dark:bg-rose-900/30'    },
  pix_received:      { icon: ArrowDownLeft, color: 'text-emerald-600', bg: 'bg-emerald-100 dark:bg-emerald-900/30' },
  debit_purchase:    { icon: ArrowUpRight,  color: 'text-rose-600',    bg: 'bg-rose-100 dark:bg-rose-900/30'    },
  credit_purchase:   { icon: CreditCard,    color: 'text-blue-600',    bg: 'bg-blue-100 dark:bg-blue-900/30'    },
  bank_transfer:     { icon: ArrowLeftRight,color: 'text-indigo-600',  bg: 'bg-indigo-100 dark:bg-indigo-900/30'},
  deposit:           { icon: Wallet,        color: 'text-emerald-600', bg: 'bg-emerald-100 dark:bg-emerald-900/30' },
  withdrawal:        { icon: PiggyBank,     color: 'text-amber-600',   bg: 'bg-amber-100 dark:bg-amber-900/30'  },
  investment_created:{ icon: TrendingUp,    color: 'text-violet-600',  bg: 'bg-violet-100 dark:bg-violet-900/30'},
  investment_redeemed:{icon: TrendingUp,   color: 'text-emerald-600', bg: 'bg-emerald-100 dark:bg-emerald-900/30'},
  budget_warning:    { icon: AlertTriangle, color: 'text-amber-600',   bg: 'bg-amber-100 dark:bg-amber-900/30'  },
  budget_exceeded:   { icon: AlertTriangle, color: 'text-rose-600',    bg: 'bg-rose-100 dark:bg-rose-900/30'    },
  sync_completed:    { icon: RefreshCw,     color: 'text-emerald-600', bg: 'bg-emerald-100 dark:bg-emerald-900/30'},
  sync_failed:       { icon: RefreshCw,     color: 'text-rose-600',    bg: 'bg-rose-100 dark:bg-rose-900/30'    },
  security:          { icon: Shield,        color: 'text-rose-600',    bg: 'bg-rose-100 dark:bg-rose-900/30'    },
  system:            { icon: Info,          color: 'text-blue-600',    bg: 'bg-blue-100 dark:bg-blue-900/30'    },
  transaction:       { icon: ArrowDownLeft, color: 'text-violet-600',  bg: 'bg-violet-100 dark:bg-violet-900/30'},
  insight:           { icon: Zap,           color: 'text-violet-600',  bg: 'bg-violet-100 dark:bg-violet-900/30'},
  card_due:          { icon: CreditCard,    color: 'text-rose-600',    bg: 'bg-rose-100 dark:bg-rose-900/30'    },
  card_closing:      { icon: CreditCard,    color: 'text-amber-600',   bg: 'bg-amber-100 dark:bg-amber-900/30'  },
  installment:       { icon: RefreshCw,     color: 'text-pink-600',    bg: 'bg-pink-100 dark:bg-pink-900/30'    },
  subscription_charge:{icon: RefreshCw,    color: 'text-violet-600',  bg: 'bg-violet-100 dark:bg-violet-900/30'},
  recurring_payment: { icon: RefreshCw,     color: 'text-indigo-600',  bg: 'bg-indigo-100 dark:bg-indigo-900/30'},
  bill_due:          { icon: Info,           color: 'text-rose-600',    bg: 'bg-rose-100 dark:bg-rose-900/30'    },
  goal_deadline:     { icon: AlertTriangle,  color: 'text-amber-600',   bg: 'bg-amber-100 dark:bg-amber-900/30'  },
  planner_deadline:  { icon: AlertTriangle,  color: 'text-amber-600',   bg: 'bg-amber-100 dark:bg-amber-900/30'  },
  calendar_event:    { icon: Info,           color: 'text-blue-600',    bg: 'bg-blue-100 dark:bg-blue-900/30'    },
};

export default function NotificationPanel({ onClose, onUnreadCountChange }) {
  const { t, locale } = useI18n();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all'); // all | unread | read

  const load = async () => {
    setLoading(true);
    try {
      const data = await base44.entities.Notification.list('-created_date', 50);
      setNotifications(data);
      const unread = data.filter(n => !n.is_read).length;
      onUnreadCountChange?.(unread);
    } catch {}
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  // Generate smart notifications from real data on open (deduped) then refresh.
  useEffect(() => {
    (async () => {
      try { const d = await fetchNotifData(); const created = await syncNotifications(d, loadNotifSettings()); if (created > 0) await load(); } catch {}
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Real-time subscription
  useEffect(() => {
    const unsub = base44.entities.Notification.subscribe((event) => {
      if (event.type === 'create') {
        setNotifications(prev => {
          const updated = [event.data, ...prev];
          onUnreadCountChange?.(updated.filter(n => !n.is_read).length);
          return updated;
        });
      } else if (event.type === 'update') {
        setNotifications(prev => {
          const updated = prev.map(n => n.id === event.data.id ? event.data : n);
          onUnreadCountChange?.(updated.filter(n => !n.is_read).length);
          return updated;
        });
      } else if (event.type === 'delete') {
        setNotifications(prev => {
          const updated = prev.filter(n => n.id !== event.data.id);
          onUnreadCountChange?.(updated.filter(n => !n.is_read).length);
          return updated;
        });
      }
    });
    return unsub;
  }, []);

  const markAsRead = async (id) => {
    await base44.entities.Notification.update(id, { is_read: true });
    setNotifications(prev => {
      const updated = prev.map(n => n.id === id ? { ...n, is_read: true } : n);
      onUnreadCountChange?.(updated.filter(n => !n.is_read).length);
      return updated;
    });
  };

  const markAsUnread = async (id) => {
    await base44.entities.Notification.update(id, { is_read: false });
    setNotifications(prev => {
      const updated = prev.map(n => n.id === id ? { ...n, is_read: false } : n);
      onUnreadCountChange?.(updated.filter(n => !n.is_read).length);
      return updated;
    });
  };

  const deleteNotification = async (id) => {
    await base44.entities.Notification.delete(id);
    setNotifications(prev => {
      const updated = prev.filter(n => n.id !== id);
      onUnreadCountChange?.(updated.filter(n => !n.is_read).length);
      return updated;
    });
  };

  const markAllRead = async () => {
    const unread = notifications.filter(n => !n.is_read);
    await Promise.all(unread.map(n => base44.entities.Notification.update(n.id, { is_read: true })));
    setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
    onUnreadCountChange?.(0);
  };

  const deleteAllRead = async () => {
    const read = notifications.filter(n => n.is_read);
    await Promise.all(read.map(n => base44.entities.Notification.delete(n.id)));
    setNotifications(prev => {
      const updated = prev.filter(n => !n.is_read);
      onUnreadCountChange?.(updated.filter(n => !n.is_read).length);
      return updated;
    });
  };

  const displayed = notifications.filter(n => {
    if (filter === 'unread') return !n.is_read;
    if (filter === 'read') return n.is_read;
    return true;
  });

  const unreadCount = notifications.filter(n => !n.is_read).length;

  return (
    <>
      <div className="fixed inset-0 z-40" onClick={onClose} />
      <div className="absolute right-0 top-12 w-80 sm:w-96 bg-card border border-border rounded-2xl shadow-2xl z-50 overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="p-4 border-b border-border shrink-0">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <h3 className="font-heading font-semibold">{t('notifications.title')}</h3>
              {unreadCount > 0 && <Badge className="bg-violet-600 text-white text-[10px] px-1.5 py-0 rounded-full">{unreadCount}</Badge>}
            </div>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onClose}><X className="h-4 w-4" /></Button>
          </div>
          {/* Filter tabs */}
          <div className="flex gap-1">
            {[['all', 'Todas'], ['unread', 'Não lidas'], ['read', 'Lidas']].map(([val, label]) => (
              <button key={val} onClick={() => setFilter(val)} className={`text-xs px-3 py-1 rounded-lg transition-colors ${filter === val ? 'bg-violet-600 text-white' : 'text-muted-foreground hover:bg-accent'}`}>{label}</button>
            ))}
          </div>
        </div>

        {/* Bulk actions */}
        {notifications.length > 0 && (
          <div className="px-4 py-2 border-b border-border flex items-center gap-2 shrink-0">
            <Button variant="ghost" size="sm" className="text-xs h-7 text-violet-600 hover:text-violet-700" onClick={markAllRead}>
              <CheckCheck className="h-3 w-3 mr-1" /> Marcar todas como lidas
            </Button>
            <Button variant="ghost" size="sm" className="text-xs h-7 text-muted-foreground hover:text-destructive" onClick={deleteAllRead}>
              <Trash2 className="h-3 w-3 mr-1" /> Limpar lidas
            </Button>
          </div>
        )}

        {/* List */}
        <div className="overflow-y-auto flex-1">
          {loading ? (
            <div className="p-8 text-center text-muted-foreground text-sm">{t('common.loading')}</div>
          ) : displayed.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground text-sm">
              <Bell className="h-8 w-8 mx-auto mb-2 opacity-30" />
              <p>{filter === 'unread' ? 'Nenhuma notificação não lida' : t('notifications.no_notifications')}</p>
            </div>
          ) : (
            displayed.map(n => {
              const cfg = TYPE_CONFIG[n.type] || TYPE_CONFIG.system;
              const Icon = cfg.icon;
              return (
                <div
                  key={n.id}
                  className={`p-3 border-b border-border last:border-0 flex gap-3 group transition-colors cursor-pointer ${!n.is_read ? 'bg-violet-50 dark:bg-violet-950/20' : 'hover:bg-accent/30'}`}
                  onClick={() => !n.is_read && markAsRead(n.id)}
                >
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${cfg.bg}`}>
                    <Icon className={`h-4 w-4 ${cfg.color}`} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className={`text-sm leading-tight ${!n.is_read ? 'font-semibold' : 'font-medium'}`}>{n.title}</p>
                    <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{n.message}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <p className="text-[10px] text-muted-foreground">{n.created_date ? formatDateTime(n.created_date, locale) : ''}</p>
                      {n.institution && <span className="text-[10px] text-muted-foreground">• {n.institution}</span>}
                    </div>
                  </div>
                  <div className="flex flex-col gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                    {!n.is_read ? (
                      <Button variant="ghost" size="icon" className="h-6 w-6" title="Marcar como lida" onClick={(e) => { e.stopPropagation(); markAsRead(n.id); }}>
                        <Check className="h-3 w-3 text-emerald-600" />
                      </Button>
                    ) : (
                      <Button variant="ghost" size="icon" className="h-6 w-6" title="Marcar como não lida" onClick={(e) => { e.stopPropagation(); markAsUnread(n.id); }}>
                        <Bell className="h-3 w-3 text-violet-600" />
                      </Button>
                    )}
                    <Button variant="ghost" size="icon" className="h-6 w-6" title="Excluir" onClick={(e) => { e.stopPropagation(); deleteNotification(n.id); }}>
                      <Trash2 className="h-3 w-3 text-destructive" />
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </div>
        <Link to="/notifications" className="block text-center text-xs text-violet-600 hover:underline py-3 border-t border-border shrink-0">Ver todas as notificações</Link>
      </div>
    </>
  );
}
