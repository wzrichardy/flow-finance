import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { formatCurrency } from '@/lib/i18n';
import {
  Search, X, LayoutDashboard, ArrowLeftRight, CreditCard, TrendingUp,
  Flag, Target, Building2, Calendar, Clock, BarChart2, FileBarChart,
  Lightbulb, Settings, Bot, Plus, Zap, ArrowRight
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

const QUICK_ACTIONS = [
  { label: 'Adicionar Transação', path: '/transactions', icon: Plus, color: 'text-emerald-600' },
  { label: 'Adicionar Investimento', path: '/investments', icon: TrendingUp, color: 'text-blue-600' },
  { label: 'Criar Meta', path: '/goals', icon: Flag, color: 'text-violet-600' },
  { label: 'Criar Orçamento', path: '/budgets', icon: Target, color: 'text-orange-600' },
  { label: 'Adicionar Cartão', path: '/cards', icon: CreditCard, color: 'text-pink-600' },
  { label: 'Abrir Assistente Fin', path: '/assistant', icon: Bot, color: 'text-violet-600' },
  { label: 'Ver Relatórios', path: '/reports', icon: FileBarChart, color: 'text-amber-600' },
  { label: 'Planejamento Financeiro', path: '/planning', icon: Zap, color: 'text-indigo-600' },
];

const NAV_ITEMS = [
  { label: 'Painel', path: '/', icon: LayoutDashboard },
  { label: 'Transações', path: '/transactions', icon: ArrowLeftRight },
  { label: 'Cartões', path: '/cards', icon: CreditCard },
  { label: 'Investimentos', path: '/investments', icon: TrendingUp },
  { label: 'Metas', path: '/goals', icon: Flag },
  { label: 'Orçamentos', path: '/budgets', icon: Target },
  { label: 'Contas', path: '/accounts', icon: Building2 },
  { label: 'Calendário', path: '/calendar', icon: Calendar },
  { label: 'Timeline', path: '/timeline', icon: Clock },
  { label: 'Patrimônio', path: '/net-worth', icon: BarChart2 },
  { label: 'Relatórios', path: '/reports', icon: FileBarChart },
  { label: 'Insights', path: '/insights', icon: Lightbulb },
  { label: 'Assistente IA', path: '/assistant', icon: Bot },
  { label: 'Configurações', path: '/settings', icon: Settings },
  { label: 'Busca Global', path: '/search', icon: Search },
  { label: 'Planejamento', path: '/planning', icon: Zap },
];

function normalize(str) {
  return (str || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export default function CommandPalette({ open, onClose }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [cursor, setCursor] = useState(0);
  const navigate = useNavigate();
  const inputRef = useRef(null);
  const listRef = useRef(null);

  // Focus input when opened
  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 50);
      setQuery('');
      setResults([]);
      setCursor(0);
    }
  }, [open]);

  // Keyboard shortcut Ctrl+K / Cmd+K (handled externally via parent)

  const search = useCallback(async (q) => {
    const norm = normalize(q);
    if (!norm) { setResults([]); return; }
    setLoading(true);

    const [transactions, accounts, cards, investments, goals, budgets] = await Promise.all([
      base44.entities.Transaction.list('-date', 200),
      base44.entities.BankAccount.list(),
      base44.entities.Card.list(),
      base44.entities.Investment.list(),
      base44.entities.Goal.list(),
      base44.entities.Budget.list(),
    ]).catch(() => [[], [], [], [], [], []]);

    const hits = [];

    transactions.forEach(tx => {
      if (normalize(tx.description).includes(norm) || normalize(tx.merchant).includes(norm) || normalize(tx.category).includes(norm)) {
        hits.push({ type: 'transaction', icon: ArrowLeftRight, label: tx.description, sub: tx.date?.slice(0, 10), amount: tx.amount, path: '/transactions', id: tx.id });
      }
    });

    cards.forEach(c => {
      if (normalize(c.nickname).includes(norm) || normalize(c.institution).includes(norm) || (c.last_four || '').includes(norm)) {
        hits.push({ type: 'card', icon: CreditCard, label: c.nickname, sub: c.institution, path: '/cards', id: c.id });
      }
    });

    accounts.forEach(a => {
      if (normalize(a.account_name).includes(norm) || normalize(a.institution).includes(norm)) {
        hits.push({ type: 'account', icon: Building2, label: a.account_name, sub: a.institution, amount: a.balance, path: '/accounts', id: a.id });
      }
    });

    investments.forEach(inv => {
      if (normalize(inv.name).includes(norm) || normalize(inv.institution).includes(norm)) {
        hits.push({ type: 'investment', icon: TrendingUp, label: inv.name, sub: inv.institution, amount: inv.current_value, path: '/investments', id: inv.id });
      }
    });

    goals.forEach(g => {
      if (normalize(g.name).includes(norm)) {
        hits.push({ type: 'goal', icon: Flag, label: g.name, sub: `${((g.current_amount / g.target_amount) * 100).toFixed(0)}%`, path: '/goals', id: g.id });
      }
    });

    budgets.forEach(b => {
      if (normalize(b.name || b.category).includes(norm)) {
        hits.push({ type: 'budget', icon: Target, label: b.name || b.category, sub: b.status, amount: b.limit_amount, path: '/budgets', id: b.id });
      }
    });

    // Nav items
    NAV_ITEMS.forEach(nav => {
      if (normalize(nav.label).includes(norm)) {
        hits.push({ type: 'nav', icon: nav.icon, label: nav.label, sub: 'Ir para página', path: nav.path, id: nav.path });
      }
    });

    setResults(hits.slice(0, 20));
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!query) { setResults([]); return; }
    const t = setTimeout(() => search(query), 200);
    return () => clearTimeout(t);
  }, [query, search]);

  const allItems = useMemo(() => {
    if (query) return results;
    return QUICK_ACTIONS.map(a => ({ type: 'action', icon: a.icon, label: a.label, sub: 'Ação rápida', path: a.path, color: a.color, id: a.path }));
  }, [query, results]);

  const handleSelect = (item) => {
    onClose();
    navigate(item.path);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') { onClose(); return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); setCursor(c => Math.min(c + 1, allItems.length - 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setCursor(c => Math.max(c - 1, 0)); }
    if (e.key === 'Enter' && allItems[cursor]) { handleSelect(allItems[cursor]); }
  };

  const typeLabel = { transaction: 'Transação', card: 'Cartão', account: 'Conta', investment: 'Investimento', goal: 'Meta', budget: 'Orçamento', nav: 'Página', action: 'Ação' };
  const typeColor = { transaction: 'text-emerald-600', card: 'text-pink-600', account: 'text-blue-600', investment: 'text-violet-600', goal: 'text-orange-600', budget: 'text-amber-600', nav: 'text-muted-foreground', action: 'text-violet-600' };

  if (!open) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[9999] flex items-start justify-center pt-[10vh]">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="absolute inset-0 bg-black/50 backdrop-blur-sm"
          onClick={onClose}
        />

        {/* Palette */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: -10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: -10 }}
          transition={{ duration: 0.15 }}
          className="relative bg-card border border-border rounded-2xl shadow-2xl w-full max-w-xl mx-4 overflow-hidden"
          onKeyDown={handleKeyDown}
        >
          {/* Search input */}
          <div className="flex items-center gap-3 px-4 py-3 border-b border-border">
            <Search className="h-4 w-4 text-muted-foreground shrink-0" />
            <input
              ref={inputRef}
              value={query}
              onChange={e => { setQuery(e.target.value); setCursor(0); }}
              placeholder="Buscar ou executar ação..."
              className="flex-1 bg-transparent outline-none text-sm placeholder:text-muted-foreground"
            />
            {query && (
              <button onClick={() => setQuery('')} className="text-muted-foreground hover:text-foreground">
                <X className="h-4 w-4" />
              </button>
            )}
            <kbd className="hidden sm:flex items-center gap-0.5 text-[10px] text-muted-foreground border border-border rounded px-1.5 py-0.5">ESC</kbd>
          </div>

          {/* Results */}
          <div ref={listRef} className="max-h-80 overflow-y-auto py-2">
            {!query && (
              <p className="text-[11px] text-muted-foreground px-4 pb-1">Ações Rápidas</p>
            )}
            {query && loading && (
              <div className="flex items-center justify-center py-6">
                <div className="w-5 h-5 border-2 border-violet-200 border-t-violet-600 rounded-full animate-spin" />
              </div>
            )}
            {query && !loading && results.length === 0 && (
              <div className="text-center py-6">
                <p className="text-sm text-muted-foreground">Nenhum resultado para "{query}"</p>
                <p className="text-xs text-muted-foreground mt-1">Tente outras palavras ou verifique os filtros</p>
              </div>
            )}
            {allItems.map((item, i) => {
              const Icon = item.icon;
              return (
                <button
                  key={`${item.type}-${item.id}`}
                  onClick={() => handleSelect(item)}
                  onMouseEnter={() => setCursor(i)}
                  className={`w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors ${i === cursor ? 'bg-accent' : 'hover:bg-accent/50'}`}
                >
                  <div className={`w-7 h-7 rounded-lg bg-muted flex items-center justify-center shrink-0 ${item.color || typeColor[item.type] || ''}`}>
                    <Icon className="h-3.5 w-3.5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{item.label}</p>
                    <p className="text-[11px] text-muted-foreground">{item.sub}</p>
                  </div>
                  {item.amount !== undefined && (
                    <span className="text-xs font-medium text-muted-foreground shrink-0">
                      {formatCurrency(Math.abs(item.amount), 'pt-BR')}
                    </span>
                  )}
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-md bg-muted ${typeColor[item.type] || ''} shrink-0`}>
                    {typeLabel[item.type]}
                  </span>
                  <ArrowRight className="h-3 w-3 text-muted-foreground shrink-0" />
                </button>
              );
            })}
          </div>

          {/* Footer */}
          <div className="border-t border-border px-4 py-2 flex items-center gap-4 text-[11px] text-muted-foreground">
            <span><kbd className="border border-border rounded px-1">↑↓</kbd> navegar</span>
            <span><kbd className="border border-border rounded px-1">↵</kbd> selecionar</span>
            <span><kbd className="border border-border rounded px-1">Esc</kbd> fechar</span>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
