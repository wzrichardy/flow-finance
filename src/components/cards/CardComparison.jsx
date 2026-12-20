import React, { useMemo } from 'react';
import { formatCurrency } from '@/lib/i18n';
import { calculateCardHealth } from './CardHealthScore';
import { TrendingUp, TrendingDown } from 'lucide-react';

export default function CardComparison({ cards, transactions }) {
  const activeCredit = cards.filter(c => c.status === 'active' && c.card_type !== 'debit');

  const data = useMemo(() => activeCredit.map(card => {
    const health = calculateCardHealth(card, transactions);
    return { card, health };
  }), [activeCredit, transactions]);

  if (data.length < 2) {
    return (
      <div className="bg-card border border-border rounded-2xl p-5 text-center py-10">
        <p className="text-sm text-muted-foreground">Adicione pelo menos 2 cartões de crédito para comparar.</p>
      </div>
    );
  }

  const metrics = [
    {
      label: 'Limite de Crédito',
      getValue: ({ card }) => card.credit_limit || 0,
      format: v => formatCurrency(v, 'pt-BR'),
      bestIsHigher: true,
    },
    {
      label: 'Crédito Disponível',
      getValue: ({ health }) => health?.availableCredit || 0,
      format: v => formatCurrency(v, 'pt-BR'),
      bestIsHigher: true,
    },
    {
      label: 'Fatura Atual',
      getValue: ({ health }) => health?.currentInvoice || 0,
      format: v => formatCurrency(v, 'pt-BR'),
      bestIsHigher: false,
    },
    {
      label: 'Utilização',
      getValue: ({ health }) => health?.utilizationPct || 0,
      format: v => `${v}%`,
      bestIsHigher: false,
    },
    {
      label: 'Health Score',
      getValue: ({ health }) => health?.score || 0,
      format: v => `${v}/100`,
      bestIsHigher: true,
    },
    {
      label: 'Parcelamentos Ativos',
      getValue: ({ health }) => health?.activeInstallments || 0,
      format: v => String(v),
      bestIsHigher: false,
    },
  ];

  return (
    <div className="bg-card border border-border rounded-2xl p-5 space-y-4 overflow-x-auto">
      <h3 className="font-heading font-semibold text-sm">Comparação de Cartões</h3>

      <table className="w-full text-sm min-w-[500px]">
        <thead>
          <tr className="border-b border-border">
            <th className="text-left py-2 text-xs font-medium text-muted-foreground w-36">Métrica</th>
            {data.map(({ card }) => (
              <th key={card.id} className="text-right py-2 px-3 text-xs font-medium">
                <div className="flex flex-col items-end">
                  <span className="truncate max-w-[100px]">{card.nickname}</span>
                  <span className="text-muted-foreground font-normal text-[11px]">{card.institution}</span>
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {metrics.map((metric) => {
            const values = data.map(d => metric.getValue(d));
            const best = metric.bestIsHigher ? Math.max(...values) : Math.min(...values);
            const worst = metric.bestIsHigher ? Math.min(...values) : Math.max(...values);

            return (
              <tr key={metric.label} className="border-b border-border/50">
                <td className="py-2.5 text-xs text-muted-foreground">{metric.label}</td>
                {data.map((d, i) => {
                  const val = values[i];
                  const isBest = val === best;
                  const isWorst = val === worst && values.length > 1 && best !== worst;
                  return (
                    <td key={d.card.id} className="text-right py-2.5 px-3">
                      <span className={`text-xs font-semibold flex items-center justify-end gap-1 ${isBest ? 'text-emerald-600' : isWorst ? 'text-rose-500' : ''}`}>
                        {isBest && <TrendingUp className="h-3 w-3" />}
                        {isWorst && <TrendingDown className="h-3 w-3" />}
                        {metric.format(val)}
                      </span>
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>

      <p className="text-[11px] text-muted-foreground">
        <span className="text-emerald-600 font-medium">Verde</span> = melhor valor · <span className="text-rose-500 font-medium">Vermelho</span> = atenção necessária
      </p>
    </div>
  );
}
