import { base44 } from '@/api/base44Client';
import {
  Calendar, Clock, DollarSign, TrendingUp, CreditCard, Zap, Target, RefreshCw,
} from 'lucide-react';

export const EVENT_TYPE_CONFIG = {
  pix_scheduled:        { label: 'PIX Agendado',       color: '#8B5CF6', bg: 'bg-purple-100 dark:bg-purple-900/30', icon: Zap },
  automatic_debit:      { label: 'Débito Automático',  color: '#F97316', bg: 'bg-orange-100 dark:bg-orange-900/30', icon: RefreshCw },
  card_due:             { label: 'Venc. Cartão',       color: '#EF4444', bg: 'bg-red-100 dark:bg-red-900/30',       icon: CreditCard },
  card_closing:         { label: 'Fechamento Cartão',  color: '#F59E0B', bg: 'bg-amber-100 dark:bg-amber-900/30',   icon: CreditCard },
  installment:          { label: 'Parcela',            color: '#EC4899', bg: 'bg-pink-100 dark:bg-pink-900/30',     icon: DollarSign },
  bank_transfer:        { label: 'Transferência',     color: '#0EA5E9', bg: 'bg-cyan-100 dark:bg-cyan-900/30',     icon: DollarSign },
  investment_maturity:  { label: 'Vencimento Invest.',color: '#3B82F6', bg: 'bg-blue-100 dark:bg-blue-900/30',     icon: TrendingUp },
  investment_purchase:  { label: 'Compra Invest.',     color: '#3B82F6', bg: 'bg-blue-100 dark:bg-blue-900/30',     icon: TrendingUp },
  investment_redemption:{ label: 'Resgate Invest.',    color: '#22C55E', bg: 'bg-green-100 dark:bg-green-900/30',   icon: TrendingUp },
  income:               { label: 'Receita',            color: '#22C55E', bg: 'bg-green-100 dark:bg-green-900/30',   icon: DollarSign },
  salary:               { label: 'Salário',            color: '#22C55E', bg: 'bg-green-100 dark:bg-green-900/30',   icon: DollarSign },
  budget_deadline:      { label: 'Prazo Orçamento',    color: '#F97316', bg: 'bg-orange-100 dark:bg-orange-900/30', icon: Target },
  goal_deadline:        { label: 'Prazo Meta',         color: '#F59E0B', bg: 'bg-amber-100 dark:bg-amber-900/30',   icon: Target },
  manual:               { label: 'Manual',             color: '#6B7280', bg: 'bg-gray-100 dark:bg-gray-800/30',     icon: Calendar },
};

export const RECURRENCE_OPTIONS = [
  { value: 'daily', label: 'Diária' },
  { value: 'weekly', label: 'Semanal' },
  { value: 'monthly', label: 'Mensal' },
  { value: 'yearly', label: 'Anual' },
  { value: 'custom', label: 'Personalizada' },
];

export const CALENDAR_CATEGORIES = [
  { value: '', label: '—' },
  { value: 'housing', label: 'Moradia' },
  { value: 'utilities', label: 'Contas/Utilidades' },
  { value: 'food', label: 'Alimentação' },
  { value: 'transportation', label: 'Transporte' },
  { value: 'subscriptions', label: 'Assinaturas' },
  { value: 'health', label: 'Saúde' },
  { value: 'education', label: 'Educação' },
  { value: 'entertainment', label: 'Lazer' },
  { value: 'shopping', label: 'Compras' },
  { value: 'salary', label: 'Salário' },
  { value: 'investments', label: 'Investimentos' },
  { value: 'other', label: 'Outro' },
];

export const MAX_OCCURRENCES = 12;

export function isSeriesEvent(evt) {
  return !!evt && evt.related_module === 'recurring_series' && !!evt.related_entity_id;
}

export function seriesId() {
  const r = (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : (Date.now().toString(36) + Math.random().toString(36).slice(2));
  return 'rs-' + r;
}

export function generateOccurrences(baseDate, rule, max = MAX_OCCURRENCES) {
  const start = new Date(baseDate + 'T12:00:00');
  if (isNaN(start.getTime())) return [];
  const out = [];
  for (let i = 0; i < max; i++) {
    const d = new Date(start);
    if (rule === 'daily') d.setDate(d.getDate() + i);
    else if (rule === 'weekly') d.setDate(d.getDate() + i * 7);
    else if (rule === 'monthly') d.setMonth(d.getMonth() + i);
    else if (rule === 'yearly') d.setFullYear(d.getFullYear() + i);
    else break; // custom não materializa
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

// Aplica edição de acordo com o escopo selecionado.
export async function applyScopeUpdate(evt, payload, scope) {
  const clean = {};
  for (const k in payload) {
    if (payload[k] !== undefined) clean[k] = payload[k];
  }
  if (scope === 'this') {
    if (clean.is_recurring === false && evt.related_module === 'recurring_series') {
      clean.related_module = '';
      clean.related_entity_id = '';
    }
    await base44.entities.CalendarEvent.update(evt.id, clean);
    return;
  }
  const groupId = evt.related_entity_id;
  const set = { ...clean };
  delete set.date;
  delete set.related_entity_id;
  delete set.related_module;
  if (!Object.keys(set).length) return;
  if (scope === 'future') {
    await base44.entities.CalendarEvent.updateMany(
      { related_entity_id: groupId, date: { $gte: evt.date } },
      { $set: set }
    );
  } else {
    await base44.entities.CalendarEvent.updateMany(
      { related_entity_id: groupId },
      { $set: set }
    );
  }
}

// Aplica exclusão de acordo com o escopo.
export async function applyScopeDelete(evt, scope) {
  if (!isSeriesEvent(evt)) {
    await base44.entities.CalendarEvent.delete(evt.id);
    return;
  }
  const groupId = evt.related_entity_id;
  if (scope === 'this') {
    await base44.entities.CalendarEvent.delete(evt.id);
  } else if (scope === 'future') {
    await base44.entities.CalendarEvent.deleteMany({ related_entity_id: groupId, date: { $gte: evt.date } });
  } else {
    await base44.entities.CalendarEvent.deleteMany({ related_entity_id: groupId });
  }
}

// Indica se o evento está vinculado a um registro financeiro (não-série).
export function hasFinancialLink(evt) {
  return !!evt && !!evt.related_entity_id && !!evt.related_module &&
    evt.related_module !== 'recurring_series' && evt.related_module !== '';
}

// Exporta Clock para reuso opcional
export { Clock };
