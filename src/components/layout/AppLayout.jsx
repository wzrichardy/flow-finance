import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { motion, AnimatePresence } from 'framer-motion';
import NotificationPanel from '@/components/notifications/NotificationPanel';
import { Outlet, Link, useLocation } from 'react-router-dom';
import { useI18n } from '@/lib/i18n';
import { useTheme } from '@/lib/theme';
import { base44 } from '@/api/base44Client';
import {
  LayoutDashboard, ArrowLeftRight, TrendingUp, Target, Building2,
  FileBarChart, Lightbulb, Settings, Bell, Menu, X, Sun, Moon,
  LogOut, ChevronLeft, Bot, CreditCard, Flag, Calendar, Clock, BarChart2, Search, Zap, Plug2,
  PieChart, Gift, Repeat, Sparkles } from
'lucide-react';
import CommandPalette from '@/components/CommandPalette';
import V3Welcome from '@/pages/V3Welcome';

const navItems = [
{ key: 'dashboard', path: '/', icon: LayoutDashboard },
{ key: 'accounts', path: '/accounts', icon: Building2 },
{ key: 'cards', path: '/cards', icon: CreditCard },
{ key: 'transactions', path: '/transactions', icon: ArrowLeftRight },
{ key: 'budgets', path: '/budgets', icon: Target },
{ key: 'calendar', path: '/calendar', icon: Calendar },
{ key: 'investments', path: '/investments', icon: TrendingUp },
{ key: 'planning', path: '/planning', icon: Zap },
{ key: 'goals', path: '/goals', icon: Flag },
{ key: 'timeline', path: '/timeline', icon: Clock },
{ key: 'net_worth', path: '/net-worth', icon: BarChart2 },
{ key: 'insights', path: '/insights', icon: Lightbulb },
{ key: 'analytics', path: '/analytics', icon: PieChart },
{ key: 'reports', path: '/reports', icon: FileBarChart },
{ key: 'planner', path: '/planner', icon: Sparkles },
{ key: 'wishlist', path: '/wishlist', icon: Gift },
{ key: 'subscriptions', path: '/subscriptions', icon: Repeat },
{ key: 'assistant', path: '/assistant', icon: Bot },
{ key: 'search', path: '/search', icon: Search },
{ key: 'integrations', path: '/integrations', icon: Plug2 }];


export default function AppLayout() {
  const { t } = useI18n();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [v3Status, setV3Status] = useState(null); // null=checking, 'show'=show welcome, 'done'=proceed

  // V3 one-time welcome: show only for authenticated users who haven't completed it (stored on the user profile, not the device).
  useEffect(() => {
    base44.auth.me()
      .then((u) => setV3Status(u?.v3_welcome_completed === true ? 'done' : 'show'))
      .catch(() => setV3Status('done'));
  }, []);

  // Load initial unread count
  useEffect(() => {
    base44.entities.Notification.filter({ is_read: false }).
    then((data) => setUnreadCount(data.length)).
    catch(() => {});
  }, []);

  // Subscribe to real-time notification changes
  useEffect(() => {
    const unsub = base44.entities.Notification.subscribe(() => {
      base44.entities.Notification.filter({ is_read: false }).
      then((data) => setUnreadCount(data.length)).
      catch(() => {});
    });
    return unsub;
  }, []);

  useEffect(() => {
    const handler = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        setPaletteOpen((p) => !p);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const handleLogout = () => {
    base44.auth.logout('/login');
  };

  if (v3Status === null) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-background">
        <div className="w-8 h-8 border-4 border-violet-200 border-t-violet-600 rounded-full animate-spin" />
      </div>
    );
  }
  if (v3Status === 'show') {
    return <V3Welcome onDone={() => setV3Status('done')} />;
  }

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      {/* Mobile overlay */}
      <AnimatePresence>
        {sidebarOpen &&
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)} />

        }
      </AnimatePresence>

      {/* Sidebar */}
      <aside className={`
        fixed lg:static inset-y-0 left-0 z-50
        ${sidebarCollapsed ? 'w-[72px]' : 'w-64'}
        bg-card border-r border-border
        transform transition-all duration-300 ease-in-out
        ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
        flex flex-col
      `}>
        {/* Logo */}
        <div className={`h-16 flex items-center border-b border-border ${sidebarCollapsed ? 'justify-center px-2' : 'px-6'}`}>
          {!sidebarCollapsed &&
          <div className="flex items-center gap-3 flex-1">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 flex items-center justify-center">
                <span className="text-white font-bold text-sm">F</span>
              </div>
              <span className="font-heading font-bold text-lg tracking-tight">Finança</span>
            </div>
          }
          {sidebarCollapsed &&
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 flex items-center justify-center">
              <span className="text-white font-bold text-sm">F</span>
            </div>
          }
          <Button
            variant="ghost"
            size="icon"
            className="hidden lg:flex h-8 w-8 shrink-0"
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}>
            
            <ChevronLeft className={`h-4 w-4 transition-transform ${sidebarCollapsed ? 'rotate-180' : ''}`} />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden h-8 w-8"
            onClick={() => setSidebarOpen(false)}>
            
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* Nav */}
        <nav className="flex-1 py-4 space-y-1 px-3 overflow-y-auto">
          {navItems.map((item) => {
            const isActive = item.path === '/' ? location.pathname === '/' : location.pathname.startsWith(item.path);
            const Icon = item.icon;
            return (
              <Link
                key={item.key}
                to={item.path}
                onClick={() => setSidebarOpen(false)}
                className={`
                  flex items-center gap-3 transition-all duration-200 rounded-xl px-4
                  ${sidebarCollapsed ? 'justify-center px-2 py-3' : "py-3"}
                  ${isActive ?
                'bg-violet-600 text-white shadow-lg shadow-violet-600/25' :
                'text-muted-foreground hover:bg-accent hover:text-foreground'}
                `
                }>
                
                <Icon className="h-5 w-5 shrink-0" />
                {!sidebarCollapsed && <span className="text-sm font-medium">{t(`nav.${item.key}`) || item.key}</span>}
              </Link>);

          })}
        </nav>

        {/* Bottom */}
        <div className="p-3 border-t border-border space-y-1">
          <Link
            to="/settings"
            onClick={() => setSidebarOpen(false)}
            className={`
              flex items-center gap-3 rounded-xl px-4 py-3 text-muted-foreground hover:bg-accent hover:text-foreground transition-all
              ${sidebarCollapsed ? 'justify-center px-2' : ''}
              ${location.pathname === '/settings' ? 'bg-accent text-foreground' : ''}
            `}>
            
            <Settings className="h-5 w-5 shrink-0" />
            {!sidebarCollapsed && <span className="text-sm font-medium">{t('nav.settings')}</span>}
          </Link>
          <button
            onClick={handleLogout}
            className={`
              flex items-center gap-3 rounded-xl px-4 py-3 text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-all w-full
              ${sidebarCollapsed ? 'justify-center px-2' : ''}
            `}>
            
            <LogOut className="h-5 w-5 shrink-0" />
            {!sidebarCollapsed && <span className="text-sm font-medium">{t('settings.logout')}</span>}
          </button>
        </div>
      </aside>

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <header className="h-16 border-b border-border bg-card/80 backdrop-blur-xl flex items-center justify-between px-4 lg:px-8 shrink-0">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            onClick={() => setSidebarOpen(true)}>
            
            <Menu className="h-5 w-5" />
          </Button>

          <div className="flex-1" />

          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" onClick={() => setPaletteOpen(true)} className="rounded-full hidden sm:flex" title="Busca Global (Ctrl+K)">
              <Search className="h-5 w-5" />
            </Button>
            <Button variant="ghost" size="icon" onClick={toggleTheme} className="rounded-full">
              {theme === 'light' ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
            </Button>

            <div className="relative">
              <Button
                variant="ghost"
                size="icon"
                className="rounded-full relative"
                onClick={() => setShowNotifications(!showNotifications)}>
                
                <Bell className="h-5 w-5" />
                {unreadCount > 0 &&
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 bg-violet-600 text-white text-[10px] font-bold rounded-full flex items-center justify-center px-0.5">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                }
              </Button>
              {showNotifications &&
              <NotificationPanel
                onClose={() => setShowNotifications(false)}
                onUnreadCountChange={setUnreadCount} />

              }
            </div>
          </div>
        </header>

        <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />

        {/* Content */}
        <main className="flex-1 overflow-y-auto">
          <div className="p-4 lg:p-8 max-w-7xl mx-auto">
            <Outlet />
          </div>
        </main>
      </div>
    </div>);

}
