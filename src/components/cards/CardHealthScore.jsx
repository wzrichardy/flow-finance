import React, { useMemo } from 'react';
import { formatCurrency } from '@/lib/i18n';
import { Shield, TrendingUp, TrendingDown, AlertTriangle, CheckCircle } from 'lucide-react';
import { RadialBarChart, RadialBar, ResponsiveContainer, Tooltip } from 'recharts';

function getHealthLevel(score) {
  if (score >= 90) return { label: 'Excelente', color: '#22C55E', bg: 'bg-emerald-50 dark:bg-emerald-950/30', text: 'text-emerald-700 dark:text-emerald-400' };
  if (score >= 75) return { label: 'Bom', color: '#3B82F6', bg: 'bg-blue-50 dark:bg-blue-950/30', text: 'text-blue-700 dark:text-blue-400' };
  if (score >= 50) return { label: 'Regular', color: '#F59E0B', bg: 'bg-amber-50 dark:bg-amber-950/30', text: 'text-amber-700 dark:text-amber-400' };
  if (score >= 25) return { label: 'Atenção', color: '#F97316', bg: 'bg-orange-50 dark:bg-orange-950/30', text: 'text-orange-700 dark:text-orange-400' };
  return { label: 'Crítico', color: '#EF4444', bg: 'bg-rose-50 dark:bg-rose-950/30', text: 'text-rose-700 dark:text-rose-400' };
}

export function calculateCardHealth(card, transactions) {
  if (!card || card.card_type === 'debit') return null;

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  const last3MonthsStart = new Date(now.getFullYear(), now.getMonth() - 3, 1).toISOString();

  const cardTxs = transactions.filter(tx =>
    tx.type === 'expense' &&
    (tx.bank_account_id === card.id || tx.institution === card.institution)
  );

  const thisMonthTxs = cardTxs.filter(tx => tx.date >= monthStart);
  const last3MonthTxs = cardTxs.filter(tx => tx.date >= last3MonthsStart);

  const currentInvoice = thisMonthTxs.reduce((s, tx) => s + Math.abs(tx.amount), 0);
  const creditLimit = card.credit_limit || 0;
  const utilizationPct = creditLimit > 0 ? (currentInvoice / creditLimit) * 100 : 0;

  const activeInstallments = transactions.filter(tx =>
    tx.installment_total > 0 &&
    tx.installment_current < tx.installment_total &&
    tx.institution === card.institution
  ).length;

  // Monthly spend for last 3 months
  const monthlySpends = [];
  for (let i = 0; i < 3; i++) {
    const mStart = new Date(now.getFullYear(), now.getMonth() - i, 1).toISOString();
    const mEnd = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59).toISOString();
    const spend = cardTxs.filter(tx => tx.date >= mStart && tx.date <= mEnd).reduce((s, tx) => s + Math.abs(tx.amount), 0);
    monthlySpends.push(spend);
  }
  const avgMonthlySpend = monthlySpends.length > 0 ? monthlySpends.reduce((a, b) => a + b, 0) / monthlySpends.length : 0;

  // Score calculation (0-100)
  let score = 100;

  // Utilization penalty (0-40 points)
  if (utilizationPct > 90) score -= 40;
  else if (utilizationPct > 75) score -= 25;
  else if (utilizationPct > 50) score -= 15;
  else if (utilizationPct > 30) score -= 8;

  // Installments penalty (0-20 points)
  if (activeInstallments > 10) score -= 20;
  else if (activeInstallments > 5) score -= 12;
  else if (activeInstallments > 3) score -= 6;

  // Spending trend (0-15 points)
  if (monthlySpends.length >= 2 && monthlySpends[0] > 0 && monthlySpends[1] > 0) {
    const trend = (monthlySpends[0] - monthlySpends[1]) / monthlySpends[1];
    if (trend > 0.3) score -= 15;
    else if (trend > 0.15) score -= 8;
  }

  // No activity bonus (+5)
  if (cardTxs.length === 0) score = Math.min(score + 5, 100);

  score = Math.max(0, Math.min(100, Math.round(score)));

  return {
    score,
    utilizationPct: Math.round(utilizationPct),
    currentInvoice,
    creditLimit,
    availableCredit: Math.max(0, creditLimit - currentInvoice),
    activeInstallments,
    avgMonthlySpend,
    monthlySpends,
    last3MonthTxs,
  };
}

export default function CardHealthScore({ card, transactions }) {
  const health = useMemo(() => calculateCardHealth(card, transactions), [card, transactions]);

  if (!health) {
    return (
      <div className="bg-card border border-border rounded-2xl p-5">
        <p className="text-sm text-muted-foreground">Health Score disponível apenas para cartões de crédito.</p>
      </div>
    );
  }

  const level = getHealthLevel(health.score);
  const chartData = [{ name: 'Score', value: health.score, fill: level.color }];

  const factors = [
    {
      label: 'Utilização do Limite',
      value: `${health.utilizationPct}%`,
      status: health.utilizationPct <= 30 ? 'good' : health.utilizationPct <= 60 ? 'warn' : 'bad',
      note: health.utilizationPct <= 30 ? 'Excelente' : health.utilizationPct <= 60 ? 'Moderado' : 'Alto',
    },
    {
      label: 'Parcelamentos Ativos',
      value: String(health.activeInstallments),
      status: health.activeInstallments <= 3 ? 'good' : health.activeInstallments <= 6 ? 'warn' : 'bad',
      note: health.activeInstallments <= 3 ? 'Baixo' : health.activeInstallments <= 6 ? 'Moderado' : 'Elevado',
    },
    {
      label: 'Gasto Médio Mensal',
      value: formatCurrency(health.avgMonthlySpend, 'pt-BR'),
      status: 'neutral',
      note: health.creditLimit > 0 ? `${((health.avgMonthlySpend / health.creditLimit) * 100).toFixed(0)}% do limite` : '',
    },
    {
      label: 'Crédito Disponível',
      value: formatCurrency(health.availableCredit, 'pt-BR'),
      status: health.availableCredit > 0 ? 'good' : 'bad',
      note: health.availableCredit > 0 ? 'Disponível' : 'Sem crédito',
    },
  ];

  return (
    <div className="bg-card border border-border rounded-2xl p-5 space-y-5">
      <div className="flex items-center gap-3">
        <Shield className="h-5 w-5 text-violet-600" />
        <h3 className="font-heading font-semibold text-sm">Card Health Score</h3>
        <span className={`ml-auto text-xs font-semibold px-2 py-1 rounded-full ${level.bg} ${level.text}`}>{level.label}</span>
      </div>

      <div className="flex items-center gap-6">
        <div className="w-28 h-28 shrink-0">
          <ResponsiveContainer width="100%" height="100%">
            <RadialBarChart cx="50%" cy="50%" innerRadius="60%" outerRadius="90%" startAngle={90} endAngle={-270} data={chartData}>
              <RadialBar dataKey="value" cornerRadius={8} background={{ fill: 'hsl(var(--muted))' }} />
            </RadialBarChart>
          </ResponsiveContainer>
        </div>
        <div>
          <p className="text-4xl font-bold font-heading" style={{ color: level.color }}>{health.score}</p>
          <p className="text-xs text-muted-foreground mt-1">de 100 pontos</p>
          <p className={`text-sm font-semibold mt-2 ${level.text}`}>{level.label}</p>
          <p className="text-xs text-muted-foreground">Score pessoal de organização financeira</p>
        </div>
      </div>

      <div className="space-y-3">
        {factors.map((f, i) => (
          <div key={i} className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {f.status === 'good' && <CheckCircle className="h-3.5 w-3.5 text-emerald-500 shrink-0" />}
              {f.status === 'warn' && <AlertTriangle className="h-3.5 w-3.5 text-amber-500 shrink-0" />}
              {f.status === 'bad' && <TrendingDown className="h-3.5 w-3.5 text-rose-500 shrink-0" />}
              {f.status === 'neutral' && <TrendingUp className="h-3.5 w-3.5 text-muted-foreground shrink-0" />}
              <span className="text-xs text-muted-foreground">{f.label}</span>
            </div>
            <div className="text-right">
              <span className="text-xs font-semibold">{f.value}</span>
              {f.note && <span className="text-[11px] text-muted-foreground ml-2">({f.note})</span>}
            </div>
          </div>
        ))}
      </div>

      {/* Utilization bar */}
      {health.creditLimit > 0 && (
        <div>
          <div className="flex justify-between text-xs text-muted-foreground mb-1">
            <span>Utilização</span>
            <span>{health.utilizationPct}%</span>
          </div>
          <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
            <div
              className="h-full rounded-full transition-all"
              style={{ width: `${Math.min(health.utilizationPct, 100)}%`, backgroundColor: level.color }}
            />
          </div>
          <div className="flex justify-between text-[11px] text-muted-foreground mt-1">
            <span>0%</span>
            <span className="text-amber-500">50%</span>
            <span className="text-rose-500">90%</span>
            <span>100%</span>
          </div>
        </div>
      )}

      <p className="text-[11px] text-muted-foreground italic">
        Este score é apenas para organização financeira pessoal e não representa nenhum score de crédito oficial.
      </p>
    </div>
  );
}
