import React, { useState, useMemo } from 'react';
import { formatCurrency } from '@/lib/i18n';
import { calculateCardHealth } from './CardHealthScore';
import { Zap, AlertTriangle, CheckCircle, Star, ChevronDown, ChevronUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const CATEGORIES = [
  'food', 'restaurants', 'supermarket', 'transportation', 'fuel', 'health',
  'pharmacy', 'shopping', 'entertainment', 'education', 'bills', 'travel',
  'subscriptions', 'other',
];

const CAT_LABELS = {
  food: 'Alimentação', restaurants: 'Restaurantes', supermarket: 'Supermercado',
  transportation: 'Transporte', fuel: 'Combustível', health: 'Saúde',
  pharmacy: 'Farmácia', shopping: 'Compras', entertainment: 'Entretenimento',
  education: 'Educação', bills: 'Contas', travel: 'Viagem',
  subscriptions: 'Assinaturas', other: 'Outros',
};

function rankCards(cards, transactions, purchaseAmount) {
  return cards
    .filter(c => c.status === 'active' && c.card_type !== 'debit')
    .map(card => {
      const health = calculateCardHealth(card, transactions);
      if (!health) return null;
      const wouldExceed = purchaseAmount > health.availableCredit;
      const newInvoice = health.currentInvoice + purchaseAmount;
      const newUtil = card.credit_limit > 0 ? (newInvoice / card.credit_limit) * 100 : 100;

      // Score: lower utilization + higher available = better
      let rankScore = 0;
      if (!wouldExceed) rankScore += 50;
      rankScore += Math.max(0, 30 - newUtil * 0.3);
      rankScore += health.score * 0.2;

      return { card, health, wouldExceed, newInvoice, newUtil: Math.round(newUtil), rankScore };
    })
    .filter(Boolean)
    .sort((a, b) => b.rankScore - a.rankScore);
}

export default function PurchaseSimulator({ cards, transactions }) {
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('shopping');
  const [installments, setInstallments] = useState('1');
  const [expanded, setExpanded] = useState(null);
  const [simulated, setSimulated] = useState(false);

  const purchaseAmount = parseFloat(amount) || 0;
  const numInstallments = parseInt(installments) || 1;
  const monthlyAmount = numInstallments > 1 ? purchaseAmount / numInstallments : purchaseAmount;

  const ranked = useMemo(() => {
    if (!simulated || purchaseAmount <= 0) return [];
    return rankCards(cards, transactions, monthlyAmount);
  }, [simulated, purchaseAmount, monthlyAmount, cards, transactions]);

  const handleSimulate = () => {
    if (purchaseAmount > 0) setSimulated(true);
  };

  return (
    <div className="bg-card border border-border rounded-2xl p-5 space-y-5">
      <div className="flex items-center gap-3">
        <Zap className="h-5 w-5 text-violet-600" />
        <h3 className="font-heading font-semibold text-sm">Qual Cartão Usar?</h3>
      </div>

      <p className="text-xs text-muted-foreground">Simule uma compra e veja qual cartão é a melhor opção com base nos seus dados reais.</p>

      <div className="space-y-3">
        <div>
          <label className="text-xs font-medium mb-1 block">Valor da Compra</label>
          <Input
            type="number"
            placeholder="R$ 0,00"
            value={amount}
            onChange={e => { setAmount(e.target.value); setSimulated(false); }}
            className="rounded-xl"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-medium mb-1 block">Categoria</label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger className="rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CATEGORIES.map(c => (
                  <SelectItem key={c} value={c}>{CAT_LABELS[c]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-xs font-medium mb-1 block">Parcelas</label>
            <Select value={installments} onValueChange={v => { setInstallments(v); setSimulated(false); }}>
              <SelectTrigger className="rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[1, 2, 3, 4, 5, 6, 8, 10, 12, 18, 24].map(n => (
                  <SelectItem key={n} value={String(n)}>{n === 1 ? 'À vista' : `${n}x de ${formatCurrency(purchaseAmount / n || 0, 'pt-BR')}`}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <Button
          onClick={handleSimulate}
          disabled={purchaseAmount <= 0}
          className="w-full rounded-xl bg-violet-600 hover:bg-violet-700"
        >
          <Zap className="h-4 w-4 mr-2" /> Simular
        </Button>
      </div>

      {simulated && ranked.length === 0 && (
        <div className="text-center py-4">
          <p className="text-sm text-muted-foreground">Nenhum cartão de crédito ativo encontrado para comparar.</p>
        </div>
      )}

      {simulated && ranked.length > 0 && (
        <div className="space-y-3">
          <p className="text-xs font-medium text-muted-foreground">Recomendações para {formatCurrency(purchaseAmount, 'pt-BR')}{numInstallments > 1 ? ` em ${numInstallments}x` : ''}:</p>
          {ranked.map(({ card, health, wouldExceed, newInvoice, newUtil }, idx) => (
            <div
              key={card.id}
              className={`rounded-xl border p-4 cursor-pointer transition-all ${idx === 0 ? 'border-violet-300 dark:border-violet-700 bg-violet-50 dark:bg-violet-950/20' : 'border-border'}`}
              onClick={() => setExpanded(expanded === card.id ? null : card.id)}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  {idx === 0 && <Star className="h-4 w-4 text-violet-600 shrink-0 fill-current" />}
                  {idx === 1 && <CheckCircle className="h-4 w-4 text-blue-500 shrink-0" />}
                  {idx > 1 && <div className="w-5 h-5 rounded-full bg-muted flex items-center justify-center text-[10px] font-bold shrink-0">{idx + 1}</div>}
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">{card.nickname}</p>
                    <p className="text-xs text-muted-foreground">{card.institution}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {wouldExceed && <AlertTriangle className="h-4 w-4 text-rose-500" />}
                  {idx === 0 && <span className="text-[10px] bg-violet-600 text-white px-1.5 py-0.5 rounded-full">Melhor</span>}
                  {expanded === card.id ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
                </div>
              </div>

              {expanded === card.id && (
                <div className="mt-3 space-y-2 pt-3 border-t border-border">
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <p className="text-muted-foreground">Nova fatura</p>
                      <p className="font-semibold">{formatCurrency(newInvoice, 'pt-BR')}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Nova utilização</p>
                      <p className={`font-semibold ${newUtil > 90 ? 'text-rose-600' : newUtil > 60 ? 'text-amber-600' : 'text-emerald-600'}`}>{newUtil}%</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Crédito restante</p>
                      <p className="font-semibold">{formatCurrency(Math.max(0, health.creditLimit - newInvoice), 'pt-BR')}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Health Score</p>
                      <p className="font-semibold">{health.score}/100</p>
                    </div>
                  </div>
                  {wouldExceed && (
                    <div className="bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-lg p-2 text-xs text-rose-700 dark:text-rose-400">
                      ⚠️ Esta compra excederia o crédito disponível deste cartão.
                    </div>
                  )}
                  {!wouldExceed && newUtil > 90 && (
                    <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg p-2 text-xs text-amber-700 dark:text-amber-400">
                      ⚠️ Esta compra elevaria a utilização acima de 90%.
                    </div>
                  )}
                  {idx === 0 && !wouldExceed && (
                    <div className="bg-violet-50 dark:bg-violet-950/30 border border-violet-200 dark:border-violet-800 rounded-lg p-2 text-xs text-violet-700 dark:text-violet-400">
                      ✓ Recomendado: menor utilização entre os cartões elegíveis.
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
