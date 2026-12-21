// Smart Notifications engine — scans real user data and generates deduped notifications.
// Never creates financial transactions. Only creates Notification records.
import { base44 } from '@/api/base44Client';
import { generateInsights } from '@/lib/finEngine';

const NOTIF_SETTINGS_KEY = 'fin_notif_settings';

export const NOTIF_CATEGORIES = [
  { key: 'bills', label: 'Contas a Pagar' },
  { key: 'cards', label: 'Cartões' },
  { key: 'installments', label: 'Parcelas' },
  { key: 'subscriptions', label: 'Assinaturas' },
  { key: 'budgets', label: 'Orçamentos' },
  { key: 'goals', label: 'Metas' },
  { key: 'planner', label: 'Planejador' },
  { key: 'calendar', label: 'Calendário' },
  { key: 'fin_ai', label: 'Fin AI' },
];

export const DEFAULT_NOTIF_SETTINGS = {
  categories: { bills: true, cards: true, installments: true, subscriptions: true, budgets: true, goals: true, planner: true, calendar: true, fin_ai: true },
  thresholds: { p50: false, p75: true, p90: true, p100: true },
  sensitive_preview: false,
};

export function loadNotifSettings() {
  try {
    const s = JSON.parse(localStorage.getItem(NOTIF_SETTINGS_KEY) || 'null') || {};
    return {
      categories: { ...DEFAULT_NOTIF_SETTINGS.categories, ...(s.categories || {}) },
      thresholds: { ...DEFAULT_NOTIF_SETTINGS.thresholds, ...(s.thresholds || {}) },
      sensitive_preview: !!s.sensitive_preview,
    };
  } catch { return DEFAULT_NOTIF_SETTINGS; }
}
export function saveNotifSettings(s) { localStorage.setItem(NOTIF_SETTINGS_KEY, JSON.stringify(s)); }

// type → route + category group, used by Notification Center & Panel.
export const TYPE_META = {
  card_due:           { group: 'cards',         route: '/cards' },
  card_closing:       { group: 'cards',         route: '/cards' },
  installment:        { group: 'installments',  route: '/transactions' },
  subscription_charge:{ group: 'subscriptions', route: '/subscriptions' },
  recurring_payment:  { group: 'calendar',      route: '/calendar' },
  bill_due:           { group: 'bills',         route: '/calendar' },
  budget_warning:     { group: 'budgets',       route: '/budgets' },
  budget_exceeded:    { group: 'budgets',       route: '/budgets' },
  goal_deadline:      { group: 'goals',         route: '/goals' },
  planner_deadline:   { group: 'planner',       route: '/planner' },
  calendar_event:     { group: 'calendar',      route: '/calendar' },
  insight:            { group: 'fin_ai',        route: '/assistant' },
  // existing transactional types grouped under 'system' for filtering
  pix_sent:           { group: 'system', route: '/transactions' },
  pix_received:       { group: 'system', route: '/transactions' },
  debit_purchase:     { group: 'system', route: '/transactions' },
  credit_purchase:    { group: 'system', route: '/transactions' },
  bank_transfer:      { group: 'system', route: '/transactions' },
  deposit:            { group: 'system', route: '/transactions' },
  withdrawal:         { group: 'system', route: '/transactions' },
  investment_created: { group: 'system', route: '/investments' },
  investment_redeemed:{ group: 'system', route: '/investments' },
  budget_warning_x:   { group: 'system', route: '/' },
  sync_completed:     { group: 'system', route: '/integrations' },
  sync_failed:        { group: 'system', route: '/integrations' },
  security:           { group: 'system', route: '/settings' },
  system:             { group: 'system', route: '/' },
  transaction:        { group: 'system', route: '/transactions' },
};

const todayStr = () => new Date().toISOString().slice(0, 10);
const daysUntil = (dateStr) => {
  if (!dateStr) return null;
  const d = new Date(dateStr.length <= 10 ? dateStr + 'T12:00:00' : dateStr);
  if (isNaN(d)) return null;
  const diff = d.getTime() - new Date(new Date().toDateString()).getTime();
  return Math.round(diff / 86400000);
};
const nextCardDate = (day) => {
  const now = new Date();
  let d = new Date(now.getFullYear(), now.getMonth(), day);
  if (d < new Date(now.toDateString())) d = new Date(now.getFullYear(), now.getMonth() + 1, day);
  return d;
};
const fmtDay = (du) => (du === 0 ? 'hoje' : du === 1 ? 'amanhã' : `em ${du} dias`);

const BRL = (n) => `R$ ${(n || 0).toFixed(2)}`;

function build(data, settings) {
  const out = [];
  const cats = settings.categories || DEFAULT_NOTIF_SETTINGS.categories;
  const thr = settings.thresholds || DEFAULT_NOTIF_SETTINGS.thresholds;
  const { cards = [], subscriptions = [], budgets = [], goals = [], plans = [], calendarEvents = [], transactions = [] } = data;
  const now = new Date();

  // Cards — due & closing
  if (cats.cards) {
    cards.filter(c => c.status === 'active' && (c.card_type === 'credit' || c.card_type === 'multiple')).forEach(card => {
      if (card.due_day) {
        const d = nextCardDate(card.due_day);
        const du = daysUntil(d.toISOString().slice(0, 10));
        if (du !== null && du >= 0 && du <= 5) {
          out.push({ type: 'card_due', title: `Vencimento da fatura ${du === 0 ? 'hoje' : 'em ' + du + ' dia' + (du > 1 ? 's' : '')}`,
            message: `A fatura de ${card.nickname} (${card.institution || 'cartão'}) vence ${fmtDay(du)}. Valor atual: ${BRL(card.used_limit || 0)}.`,
            related_id: `card_due_${card.id}_${d.toISOString().slice(0, 10)}`, institution: card.institution, amount: card.used_limit || 0 });
        }
      }
      if (card.closing_day) {
        const d = nextCardDate(card.closing_day);
        const du = daysUntil(d.toISOString().slice(0, 10));
        if (du !== null && du >= 0 && du <= 3) {
          out.push({ type: 'card_closing', title: `Fechamento da fatura ${fmtDay(du)}`,
            message: `O cartão ${card.nickname} (${card.institution || 'cartão'}) fecha ${fmtDay(du)}. Novas compras entram na próxima fatura.`,
            related_id: `card_closing_${card.id}_${d.toISOString().slice(0, 10)}`, institution: card.institution });
        }
      }
    });
  }

  // Installments — upcoming pending installments
  if (cats.installments) {
    transactions.filter(t => t.installment_total && t.installment_total > 1 && t.status === 'pending').forEach(t => {
      const du = daysUntil(t.date);
      if (du !== null && du >= 0 && du <= 7) {
        out.push({ type: 'installment', title: `Parcela de ${BRL(Math.abs(t.amount))} ${fmtDay(du)}`,
          message: `Parcela ${t.installment_current}/${t.installment_total} de "${t.description || t.merchant || 'compra'}" vence ${fmtDay(du)}.`,
          related_id: `inst_${t.installment_group_id || t.id}_${(t.date || '').slice(0, 10)}`, institution: t.institution, amount: Math.abs(t.amount) });
      }
    });
  }

  // Subscriptions
  if (cats.subscriptions) {
    subscriptions.filter(s => s.status === 'active' && s.next_billing_date).forEach(s => {
      const du = daysUntil(s.next_billing_date);
      if (du !== null && du >= 0 && du <= 7) {
        out.push({ type: 'subscription_charge', title: `Assinatura de ${BRL(s.amount)} ${fmtDay(du)}`,
          message: `"${s.name}"${s.provider ? ' · ' + s.provider : ''} será cobrada ${fmtDay(du)}.`,
          related_id: `sub_${s.id}_${s.next_billing_date}`, amount: s.amount });
      }
    });
  }

  // Budgets — threshold alerts (deduped per budget + threshold)
  if (cats.budgets) {
    budgets.filter(b => b.status === 'active' && b.limit_amount > 0).forEach(b => {
      const pct = (b.spent_amount || 0) / b.limit_amount;
      const thresholds = [
        { key: 'p100', at: 1.00, type: 'budget_exceeded', word: 'excedido' },
        { key: 'p90', at: 0.90, type: 'budget_warning', word: '90%' },
        { key: 'p75', at: 0.75, type: 'budget_warning', word: '75%' },
        { key: 'p50', at: 0.50, type: 'budget_warning', word: '50%' },
      ];
      for (const th of thresholds) {
        if (!thr[th.key]) continue;
        if (pct >= th.at) {
          const periodKey = `${(b.month || '')}_${(b.year || '')}`;
          out.push({ type: th.type, title: `Orçamento ${b.category} — ${th.word}${th.at >= 1 ? '' : ' atingido'}`,
            message: `Você usou ${BRL(b.spent_amount || 0)} de ${BRL(b.limit_amount)} (${(pct * 100).toFixed(0)}%) em ${b.category}.`,
            related_id: `budget_${b.id}_${th.key}_${periodKey}`, amount: b.spent_amount || 0 });
          break; // only the highest applicable threshold (prevents duplicate alerts)
        }
      }
    });
  }

  // Goals
  if (cats.goals) {
    goals.filter(g => g.status === 'active' && g.target_date).forEach(g => {
      const du = daysUntil(g.target_date);
      if (du !== null && du >= 0 && du <= 14) {
        const pct = g.target_amount > 0 ? Math.min(100, (g.current_amount / g.target_amount) * 100) : 0;
        out.push({ type: 'goal_deadline', title: `Meta "${g.name}" ${du === 0 ? 'vence hoje' : 'vence em ' + du + ' dias'}`,
          message: `Faltam ${BRL(Math.max(0, g.target_amount - g.current_amount))} e ${fmtDay(du)}. Progresso atual: ${pct.toFixed(0)}%.`,
          related_id: `goal_${g.id}_${g.target_date}`, amount: g.target_amount });
      }
    });
  }

  // Planner
  if (cats.planner) {
    plans.filter(p => p.status !== 'completed' && p.status !== 'cancelled' && p.target_date).forEach(p => {
      const du = daysUntil(p.target_date);
      if (du !== null && du >= 0 && du <= 14) {
        out.push({ type: 'planner_deadline', title: `Plano "${p.name}" ${du === 0 ? 'vence hoje' : 'vence em ' + du + ' dias'}`,
          message: `Seu plano "${p.name}" tem prazo ${fmtDay(du)}. Valor alvo: ${BRL(p.target_amount)}.`,
          related_id: `plan_${p.id}_${p.target_date}`, amount: p.target_amount });
      }
    });
  }

  // Calendar events (financial)
  if (cats.calendar) {
    (calendarEvents || []).filter(e => e.status === 'pending' && e.date).forEach(e => {
      const du = daysUntil(e.date);
      if (du !== null && du >= 0 && du <= 7) {
        const isBill = ['card_due', 'automatic_debit'].includes(e.event_type);
        out.push({ type: isBill ? 'bill_due' : 'calendar_event',
          title: `${e.title} ${fmtDay(du)}`,
          message: `${e.description || (isBill ? 'Conta a pagar' : 'Evento financeiro')}${e.institution ? ' · ' + e.institution : ''}${e.amount ? ' · ' + BRL(e.amount) : ''}.`,
          related_id: `cal_${e.id}_${e.date}`, institution: e.institution, amount: e.amount });
      }
    });
  }

  // Bills — recurring payments (automatic_debit transactions scheduled future)
  if (cats.bills) {
    transactions.filter(t => t.is_automatic_debit && t.status === 'scheduled' && t.date).forEach(t => {
      const du = daysUntil(t.date);
      if (du !== null && du >= 0 && du <= 7) {
        out.push({ type: 'recurring_payment', title: `Débito automático ${fmtDay(du)}`,
          message: `"${t.description || 'Pagamento'}" de ${BRL(Math.abs(t.amount))} será debitado ${fmtDay(du)}.`,
          related_id: `recurring_${t.id}_${(t.date || '').slice(0, 10)}`, institution: t.institution, amount: Math.abs(t.amount) });
      }
    });
  }

  // Fin AI insights
  if (cats.fin_ai) {
    try {
      const insights = generateInsights(data);
      const tStr = todayStr();
      insights.slice(0, 3).forEach(ins => {
        out.push({ type: 'insight', title: `Fin: ${ins.title || 'Insight'}`,
          message: ins.description || ins.message || '',
          related_id: `insight_${ins.id || (ins.title || '').slice(0, 20)}_${tStr}` });
      });
    } catch {}
  }

  return out;
}

export function generateNotifications(data, settings = DEFAULT_NOTIF_SETTINGS) {
  try { return build(data, settings); } catch { return []; }
}

// Load existing notifications, dedupe by related_id, persist new ones.
export async function syncNotifications(data, settings = loadNotifSettings()) {
  const generated = generateNotifications(data, settings);
  if (!generated.length) return 0;
  try {
    const existing = await base44.entities.Notification.list('-created_date', 200);
    const present = new Set(existing.map(n => n.related_id).filter(Boolean));
    const fresh = generated.filter(g => g.related_id && !present.has(g.related_id));
    if (!fresh.length) return 0;
    await base44.entities.Notification.bulkCreate(fresh);
    return fresh.length;
  } catch { return 0; }
}

// Collect all the data the engine needs from the API.
export async function fetchNotifData() {
  const safe = (p) => p.catch(() => []);
  const [transactions, cards, subscriptions, budgets, goals, plans, calendarEvents] = await Promise.all([
    safe(base44.entities.Transaction.list('-date', 300)),
    safe(base44.entities.Card.list()),
    safe(base44.entities.Subscription.list()),
    safe(base44.entities.Budget.list()),
    safe(base44.entities.Goal.list()),
    safe(base44.entities.FinancialPlan.list()),
    safe(base44.entities.CalendarEvent.list('-date', 100)),
  ]);
  return { transactions, cards, subscriptions, budgets, goals, plans, calendarEvents };
}
