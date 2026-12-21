/**
 * Fin AI Engine — Flow Finance
 * Contextual financial assistant core: memory, specialist selection,
 * real insights, explainable recommendations, educational mode.
 *
 * Privacy: only consumes the authenticated user's own data (entities are RLS
 * scoped server-side). Memory is stored per-user locally and never contains
 * raw credentials or account numbers.
 */

const MEM_KEY = (userId) => `fin_memory_${userId || 'default'}`;

// ---------- Memory ----------

export function loadMemory(userId) {
  try {
    return JSON.parse(localStorage.getItem(MEM_KEY(userId)) || 'null') || defaultMemory();
  } catch { return defaultMemory(); }
}

function defaultMemory() {
  return {
    conversations: [],      // [{ q, topics, at }]
    preferences: {},         // { knowledgeLevel: 'basic'|'inter'|'adv' }
    frequentTopics: {},     // { topic: count }
    investmentProfile: null, // 'conservative'|'moderate'|'aggressive'
    style: 'supportive',
  };
}

export function saveMemory(userId, memory) {
  localStorage.setItem(MEM_KEY(userId), JSON.stringify(memory));
}

// ---------- Persona (V3) ----------

export const PERSONAS = {
  balanced:     { id: 'balanced', label: 'Equilibrado', tone: 'neutro', detail: 'médio', directness: 'médio', directives: 'Seja claro, equilibrado e objetivo.' },
  friendly:      { id: 'friendly', label: 'Amigável', tone: 'caloroso', detail: 'médio', directness: 'baixo', directives: 'Seja caloroso, acolhedor e motivador.' },
  direct:        { id: 'direct', label: 'Direto', tone: 'direto', detail: 'baixo', directness: 'alto', directives: 'Vá direto ao ponto; seja breve e objetivo.' },
  analytical:    { id: 'analytical', label: 'Analítico', tone: 'neutro', detail: 'alto', directness: 'alto', directives: 'Seja analítico, detalhado e baseado em dados.' },
  motivational: { id: 'motivational', label: 'Motivacional', tone: 'entusiasmado', detail: 'médio', directness: 'médio', directives: 'Encoraje e motive, com energia positiva.' },
};

const PERSONA_KEY = (userId) => `fin_persona_${userId || 'default'}`;
export function loadPersona(userId) {
  try { const p = JSON.parse(localStorage.getItem(PERSONA_KEY(userId)) || 'null'); return p && PERSONAS[p.id] ? p : { id: 'balanced' }; }
  catch { return { id: 'balanced' }; }
}
export function savePersona(userId, persona) { localStorage.setItem(PERSONA_KEY(userId), JSON.stringify(persona)); }

/** Update memory after an exchange — track topics and frequency (no sensitive data). */
export function updateMemoryAfterExchange(userId, memory, query, response, specialist) {
  const m = { ...memory };
  const topics = extractTopics(query);
  m.conversations = [
    ...(m.conversations || []),
    { q: query.slice(0, 200), topics, specialist, at: Date.now() },
  ].slice(-30); // keep recent context only
  topics.forEach(t => { m.frequentTopics[t] = (m.frequentTopics[t] || 0) + 1; });
  // Detect knowledge level heuristically.
  const ql = query.toLowerCase();
  if (/básico|começando|não sei|o que é|significa/.test(ql)) m.preferences.knowledgeLevel = 'basic';
  if (/cedi|selic|duration|mark-to-market|yield|markowitz/.test(ql)) m.preferences.knowledgeLevel = 'adv';
  saveMemory(userId, m);
  return m;
}

function extractTopics(q) {
  const t = [];
  const l = q.toLowerCase();
  if (/orçamento|gasto|despesa|economiz/.test(l)) t.push('budget');
  if (/invest|cdb|tesouro|fundo|ação|fii/.test(l)) t.push('investments');
  if (/meta|objetivo|sonho/.test(l)) t.push('goals');
  if (/cartão|crédito|fatura/.test(l)) t.push('cards');
  if (/saldo|conta|banco/.test(l)) t.push('accounts');
  if (/patrimônio|net worth/.test(l)) t.push('networth');
  if (/juros|inflação|composto|educação|ensine|explica/.test(l)) t.push('education');
  return t.length ? t : ['general'];
}

// ---------- Specialist selection ----------

export const SPECIALISTS = {
  analyst:       { label: 'Analista Financeiro',  icon: '📊', matches: /analise|panorama|resumo|fluxo|patrimônio|net worth/ },
  budget:        { label: 'Especialista em Orçamento', icon: '🎯', matches: /orçamento|gasto|despesa|economiz|categoria/ },
  investment:    { label: 'Especialista em Investimentos', icon: '📈', matches: /invest|cdb|tesouro|fundo|fii|carteira|rentab/ },
  debt:          { label: 'Consultor de Dívidas', icon: '💳', matches: /dívida|cartão|fatura|juros alto|rolar|renegoci/ },
  savings:       { label: 'Coach de Poupança', icon: '🐷', matches: /poupar|reserva|economizar|guardar/ },
  goals:         { label: 'Planejador de Metas', icon: '🚩', matches: /meta|objetivo|planejar|planejamento/ },
  auditor:       { label: 'Auditor de Despesas', icon: '🔍', matches: /audit|revisar|eliminar|cortar|assinatura|duplic/ },
  educator:      { label: 'Educador Financeiro', icon: '🎓', matches: /o que é|significa|ensine|explica|juros compostos|inflação|diversif/ },
  risk:          { label: 'Analista de Risco', icon: '⚠️', matches: /risco|volátil|emergência|segurança|exposição/ },
  cashflow:      { label: 'Analista de Fluxo de Caixa', icon: '💸', matches: /fluxo de caixa|cash flow|entra e sai|receita.*despesa/ },
};

export function detectSpecialist(query) {
  const l = (query || '').toLowerCase();
  let best = null, bestScore = 0;
  for (const [id, s] of Object.entries(SPECIALISTS)) {
    const m = l.match(s.matches);
    if (m && m.length > bestScore) { bestScore = m.length; best = id; }
  }
  return best || 'analyst';
}

// ---------- Real financial context ----------

export function buildRichContext(data) {
  if (!data) return '';
  const now = new Date();
  const thisMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const fmt = (n) => (n || 0).toFixed(2);

  const { transactions = [], accounts = [], investments = [], budgets = [], cards = [], goals = [] } = data;

  const monthTx = transactions.filter(t => new Date(t.date) >= thisMonth);
  const lastMonthTx = transactions.filter(t => new Date(t.date) >= lastMonth && new Date(t.date) < thisMonth);

  const expensesNow = monthTx.filter(t => t.type === 'expense');
  const incomeNow = monthTx.filter(t => t.type === 'income');
  const totalExpenses = expensesNow.reduce((s, t) => s + Math.abs(t.amount), 0);
  const totalIncome = incomeNow.reduce((s, t) => s + t.amount, 0);
  const totalExpensesLast = lastMonthTx.filter(t => t.type === 'expense').reduce((s, t) => s + Math.abs(t.amount), 0);

  const liquidAccounts = accounts.filter(a => a.account_type !== 'credit_card');
  const totalBalance = liquidAccounts.reduce((s, a) => s + (a.balance || 0), 0);
  const totalInvested = investments.reduce((s, i) => s + (i.current_value || 0), 0);
  const totalInvestedCost = investments.reduce((s, i) => s + (i.invested_value || 0), 0);
  const netWorth = totalBalance + totalInvested;

  const catMap = {};
  expensesNow.forEach(t => { catMap[t.category || 'other'] = (catMap[t.category || 'other'] || 0) + Math.abs(t.amount); });
  const topCats = Object.entries(catMap).sort((a, b) => b[1] - a[1]).slice(0, 8);

  // Subscription detection (recurring monthly, same merchant)
  const merchantMap = {};
  transactions.forEach(t => {
    if (t.type === 'expense' && t.merchant) {
      const k = t.merchant.toLowerCase();
      merchantMap[k] = merchantMap[k] || [];
      merchantMap[k].push(t);
    }
  });
  const subscriptions = Object.entries(merchantMap)
    .filter(([, ts]) => {
      const months = new Set(ts.map(t => new Date(t.date).getMonth() + '/' + new Date(t.date).getFullYear()));
      return months.size >= 2;
    })
    .map(([m, ts]) => `- ${m}: ~R$${Math.max(...ts.map(t => Math.abs(t.amount))).toFixed(2)}/mês (${ts.length} ocorrências)}`);

  // Budget status
  const budgetStatus = budgets.map(b => {
    const pct = b.limit_amount ? Math.min(100, ((b.spent_amount || 0) / b.limit_amount) * 100) : 0;
    return `- ${b.category}: R$${fmt(b.spent_amount || 0)} / R$${fmt(b.limit_amount)} (${pct.toFixed(0)}%) — ${b.status}`;
  });

  // Goals
  const goalStatus = goals.map(g => {
    const pct = g.target_amount ? Math.min(100, ((g.current_amount || 0) / g.target_amount) * 100) : 0;
    return `- ${g.name} (${g.goal_type}): ${pct.toFixed(0)}% de R$${fmt(g.target_amount)} | ${g.status}`;
  });

  return `=== CONTEXTO FINANCEIRO REAL (${now.toISOString().slice(0,10)}) ===

RESUMO DO MÊS:
- Receita: R$${fmt(totalIncome)}
- Despesas: R$${fmt(totalExpenses)}
- Economia: R$${fmt(totalIncome - totalExpenses)}
- Despesas mês anterior: R$${fmt(totalExpensesLast)}
- Variação despesas: ${totalExpensesLast ? (((totalExpenses - totalExpensesLast) / totalExpensesLast) * 100).toFixed(1) : 0}%

POSIÇÃO FINANCEIRA:
- Saldo em contas: R$${fmt(totalBalance)}
- Total investido: R$${fmt(totalInvested)} (custo R$${fmt(totalInvestedCost)})
- Patrimônio líquido: R$${fmt(netWorth)}

GASTOS POR CATEGORIA (mês):
${topCats.map(([k, v]) => `- ${k}: R$${fmt(v)}`).join('\n') || '- Nenhum gasto registrado'}

ASSINATURAS DETECTADAS:
${subscriptions.join('\n') || '- Nenhuma assinatura recorrente detectada'}

CONTAS (${accounts.length}):
${accounts.slice(0, 10).map(a => `- ${a.institution} | ${a.account_type} | R$${fmt(a.balance)}`).join('\n') || '- Nenhuma'}

CARTÕES (${cards.length}):
${cards.slice(0, 6).map(c => `- ${c.nickname} (${c.institution}) | Lim: R$${fmt(c.credit_limit)} | Usado: R$${fmt(c.used_limit)} | Venc: dia ${c.due_day || '-'}`).join('\n') || '- Nenhum'}

INVESTIMENTOS (${investments.length}):
${investments.slice(0, 10).map(i => `- ${i.name} (${i.investment_type}) | Atual: R$${fmt(i.current_value)} | Risco: ${i.risk_level || '-'}`).join('\n') || '- Nenhum'}

ORÇAMENTOS:
${budgetStatus.join('\n') || '- Nenhum orçamento configurado'}

METAS:
${goalStatus.join('\n') || '- Nenhuma meta configurada'}`;
}

// ---------- Insights engine (real computation) ----------

export function generateInsights(data) {
  if (!data) return [];
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const insights = [];
  const { transactions = [], accounts = [], investments = [], budgets = [], cards = [], goals = [] } = data;

  const monthTx = transactions.filter(t => new Date(t.date) >= monthStart);
  const expenses = monthTx.filter(t => t.type === 'expense');
  const income = monthTx.filter(t => t.type === 'income');
  const totalExpenses = expenses.reduce((s, t) => s + Math.abs(t.amount), 0);
  const totalIncome = income.reduce((s, t) => s + t.amount, 0);
  const balance = accounts.filter(a => a.account_type !== 'credit_card').reduce((s, a) => s + (a.balance || 0), 0);

  // Cash flow warning
  if (totalIncome > 0 && totalExpenses > totalIncome) {
    insights.push({ id: 'cashflow', severity: 'high', icon: '🔥',
      title: 'Fluxo de caixa negativo',
      message: `Suas despesas (R$${totalExpenses.toFixed(2)}) superaram a receita (R$${totalIncome.toFixed(2)}) neste mês. Revise categorias não essenciais para equilibrar o fluxo.` });
  }

  // Budget deviations
  budgets.forEach(b => {
    const limit = b.limit_amount || 0;
    const spent = b.spent_amount || 0;
    if (limit > 0 && spent / limit >= 0.9) {
      insights.push({ id: `budget_${b.category}`, severity: spent >= limit ? 'high' : 'medium', icon: '🎯',
        title: `Orçamento de ${b.category} ${spent >= limit ? 'excedido' : 'no limite'}`,
        message: `Você já usou ${((spent / limit) * 100).toFixed(0)}% do orçamento de R$${limit.toFixed(2)} para ${b.category}.` });
    }
  });

  // Card utilization
  cards.forEach(c => {
    if (c.credit_limit > 0 && (c.used_limit / c.credit_limit) >= 0.7) {
      insights.push({ id: `card_${c.id}`, severity: 'medium', icon: '💳',
        title: `Cartão ${c.nickname} com alta utilização`,
        message: `Você está usando ${((c.used_limit / c.credit_limit) * 100).toFixed(0)}% do limite de R$${c.credit_limit.toFixed(2)}. Reduzir a utilização melhora seu score de crédito.` });
    }
  });

  // Emergency fund
  const monthlyExpenseAvg = totalExpenses || 0;
  if (monthlyExpenseAvg > 0 && balance < monthlyExpenseAvg * 3 && balance > 0) {
    insights.push({ id: 'emergency', severity: 'medium', icon: '🛟',
      title: 'Reserva de emergência abaixo do recomendado',
      message: `Seu saldo em contas (R$${balance.toFixed(2)}) cobre menos de 3 meses de despesas (R$${monthlyExpenseAvg.toFixed(2)}/mês). O ideal é manter de 3 a 6 meses guardados.` });
  }

  // Investment performance
  investments.forEach(i => {
    const pct = i.invested_value ? ((i.current_value - i.invested_value) / i.invested_value) * 100 : 0;
    if (Math.abs(pct) >= 10) {
      insights.push({ id: `inv_${i.id}`, severity: pct < 0 ? 'high' : 'info', icon: pct < 0 ? '📉' : '📈',
        title: `Investimento ${i.name} com ${pct >= 0 ? 'ganho' : 'perda'} de ${Math.abs(pct).toFixed(1)}%`,
        message: `Resultado atual: R$${(i.current_value - i.invested_value).toFixed(2)} (${pct >= 0 ? 'lucro' : 'prejuízo'}). Considere revisar sua estratégia.` });
    }
  });

  // Goal progress
  goals.forEach(g => {
    if (g.target_amount > 0) {
      const pct = ((g.current_amount || 0) / g.target_amount) * 100;
      if (g.status === 'active' && pct >= 80) {
        insights.push({ id: `goal_${g.id}`, severity: 'info', icon: '🎉',
          title: `Meta "${g.name}" quase concluída`,
          message: `Você atingiu ${pct.toFixed(0)}% da meta de R$${g.target_amount.toFixed(2)}. Falta pouco!` });
      }
      if (g.status === 'active' && g.target_date) {
        const days = (new Date(g.target_date) - now) / (1000 * 60 * 60 * 24);
        const requiredPace = g.monthly_contribution || 0;
        if (days > 0 && requiredPace > 0) {
          const projected = (g.current_amount || 0) + requiredPace * (days / 30);
          if (projected >= g.target_amount) {
            insights.push({ id: `goal_ahead_${g.id}`, severity: 'info', icon: '✨',
              title: `Meta "${g.name}" adiantada`,
              message: `No ritmo atual (R$${requiredPace.toFixed(2)}/mês), você concluirá antes do prazo.` });
          } else {
            insights.push({ id: `goal_behind_${g.id}`, severity: 'medium', icon: '⏰',
              title: `Meta "${g.name}" atrasada`,
              message: `No ritmo atual você não atingirá a meta até ${new Date(g.target_date).toLocaleDateString('pt-BR')}. Considere aumentar a contribuição.` });
          }
        }
      }
    }
  });

  return insights;
}

// ---------- Recommendation engine (explainable) ----------

export function generateRecommendations(data) {
  if (!data) return [];
  const recs = [];
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const { transactions = [], accounts = [], investments = [], budgets = [], cards = [], goals = [] } = data;

  const monthTx = transactions.filter(t => new Date(t.date) >= monthStart);
  const totalExpenses = monthTx.filter(t => t.type === 'expense').reduce((s, t) => s + Math.abs(t.amount), 0);
  const totalIncome = monthTx.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const balance = accounts.filter(a => a.account_type !== 'credit_card').reduce((s, a) => s + (a.balance || 0), 0);
  const savingsRate = totalIncome > 0 ? (totalIncome - totalExpenses) / totalIncome : 0;
  const catMap = {};
  monthTx.filter(t => t.type === 'expense').forEach(t => { catMap[t.category || 'other'] = (catMap[t.category || 'other'] || 0) + Math.abs(t.amount); });

  // Reduce unnecessary expenses
  if ((catMap.restaurants || 0) > totalIncome * 0.2 && totalIncome > 0) {
    recs.push({ id: 'rec_expense', title: 'Reduzir gastos em restaurantes',
      reason: `Você gastou R$${catMap.restaurants.toFixed(2)} em restaurantes este mês, o equivalente a ${((catMap.restaurants / totalIncome) * 100).toFixed(0)}% da sua renda — acima do recomendado (10–15%).`,
      supportingData: { category: 'restaurants', amount: catMap.restaurants, incomePct: (catMap.restaurants / totalIncome) * 100 },
      expectedImpact: `Reduzir 30% deste gasto economizaria R$${(catMap.restaurants * 0.3).toFixed(2)}/mês, ~R$${(catMap.restaurants * 0.3 * 12).toFixed(2)}/ano.`,
      confidence: 0.82 });
  }

  // Improve savings
  if (savingsRate < 0.1 && totalIncome > 0) {
    recs.push({ id: 'rec_savings', title: 'Aumentar sua taxa de poupança',
      reason: `Sua taxa de poupança atual é de ${(savingsRate * 100).toFixed(1)}% da renda. Especialistas recomendam ao menos 10–20%.`,
      supportingData: { savingsRate, income: totalIncome, expenses: totalExpenses },
      expectedImpact: `Elevar para 15% pouparia R$${(totalIncome * 0.15).toFixed(2)}/mês e aceleraria suas metas.`,
      confidence: 0.9 });
  }

  // Emergency fund
  if (totalExpenses > 0 && balance < totalExpenses * 3) {
    recs.push({ id: 'rec_emergency', title: 'Construir reserva de emergência',
      reason: `Seu saldo cobre apenas ${(balance / totalExpenses).toFixed(1)} mês(es) de despesas. O recomendado é 3 a 6 meses para proteção contra imprevistos.`,
      supportingData: { balance, monthlyExpenses: totalExpenses, coverageMonths: balance / totalExpenses },
      expectedImpact: `Atingir 3 meses exige acumular R$${(totalExpenses * 3 - balance).toFixed(2)} em uma conta separada.`,
      risks: 'Manter a reserva parada em conta corrente reduz o rendimento; considere uma conta de baixo risco.',
      confidence: 0.95 });
  }

  // Investment diversification
  if (investments.length >= 3) {
    const types = {};
    investments.forEach(i => { types[i.investment_type] = (types[i.investment_type] || 0) + (i.current_value || 0); });
    const totalInv = Object.values(types).reduce((s, v) => s + v, 0);
    const maxType = Object.entries(types).sort((a, b) => b[1] - a[1])[0];
    if (totalInv > 0 && maxType && maxType[1] / totalInv > 0.6) {
      recs.push({ id: 'rec_diversify', title: 'Diversificar seus investimentos',
        reason: `${Math.round((maxType[1] / totalInv) * 100)}% da sua carteira está concentrada em ${maxType[0]}. Alta concentração aumenta o risco.`,
        supportingData: { concentrationType: maxType[0], concentrationPct: maxType[1] / totalInv * 100 },
        expectedImpact: `Alocar parte em outra classe reduz a volatilidade sem comprometer o retorno esperado.`,
        risks: 'Diversificação excessiva pode diluir retornos e dificultar o acompanhamento da carteira.',
        confidence: 0.75 });
    }
  }

  // Debt reduction
  cards.forEach(c => {
    if (c.credit_limit > 0 && c.used_limit / c.credit_limit >= 0.8 && c.used_limit > 500) {
      recs.push({ id: `rec_debt_${c.id}`, title: `Reduzir dívida do cartão ${c.nickname}`,
        reason: `Utilização de ${Math.round((c.used_limit / c.credit_limit) * 100)}% do limite de R$${c.credit_limit.toFixed(2)} indica alto custo de juros rotativos.`,
        supportingData: { card: c.nickname, used: c.used_limit, limit: c.credit_limit },
        expectedImpact: `Quitar R$${(c.used_limit * 0.5).toFixed(2)} reduz os juros e melhora seu score de crédito.`,
        risks: 'Use a reserva de emergência com cautela; priorize quitar antes de novos gastos no cartão.',
        confidence: 0.88 });
    }
  });

  // Goal optimization
  goals.filter(g => g.status === 'active').forEach(g => {
    if (g.target_amount > 0 && g.monthly_contribution > 0 && g.target_date) {
      const days = (new Date(g.target_date) - now) / (1000 * 60 * 60 * 24);
      const projected = (g.current_amount || 0) + g.monthly_contribution * (days / 30);
      if (projected < g.target_amount) {
        const needed = (g.target_amount - (g.current_amount || 0)) / (days / 30);
        recs.push({ id: `rec_goal_${g.id}`, title: `Acelerar a meta "${g.name}"`,
          reason: `No ritmo de R$${g.monthly_contribution.toFixed(2)}/mês você não atingirá a meta até ${new Date(g.target_date).toLocaleDateString('pt-BR')}.`,
          supportingData: { current: g.current_amount, target: g.target_amount, monthly: g.monthly_contribution, projected },
          expectedImpact: `Aumentar para R$${needed.toFixed(2)}/mês garantiria o cumprimento no prazo.`,
          confidence: 0.8 });
      }
    }
  });

  return recs;
}

// ---------- "Can I buy this?" (V3 — real-data affordability) ----------

export function isPurchaseQuestion(query) {
  const l = (query || '').toLowerCase();
  return /posso comprar|posso gastar|consigo comprar|vale a pena comprar/.test(l) || /comprar.*r\$/.test(l);
}

export function parsePurchaseRequest(query) {
  const amountMatch = (query || '').match(/r\$\s*([0-9]{1,3}(\.?[0-9]{3})*,?[0-9]{0,2})/i);
  let amount = amountMatch ? parseFloat(amountMatch[1].replace(/\./g, '').replace(',', '.')) : null;
  const monthsMatch = (query || '').match(/em\s+(\d+)\s*(mêes|meses|mês|m)\b/i);
  const months = monthsMatch ? parseInt(monthsMatch[1]) : null;
  const wantsInstallments = /(parcelad|parcela)/i.test(query || '');
  return { amount, months, wantsInstallments, raw: query };
}

export function analyzePurchase(query, data) {
  const req = parsePurchaseRequest(query);
  if (!req.amount) return { applicable: false };
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const { transactions = [], accounts = [], subscriptions = [] } = data;
  const liquidBalance = accounts.filter(a => a.account_type !== 'credit_card').reduce((s, a) => s + (a.balance || 0), 0);
  const futureInstallments = transactions.filter(t => t.installment_total && t.status === 'scheduled' && new Date(t.date) > now).reduce((s, t) => s + Math.abs(t.amount), 0);
  const available = liquidBalance - futureInstallments;
  const projected = available - req.amount;
  const monthlySub = (subscriptions || []).filter(s => s.status === 'active').reduce((sum, s) => sum + (s.frequency === 'yearly' ? s.amount / 12 : s.frequency === 'quarterly' ? s.amount / 3 : s.frequency === 'weekly' ? s.amount * 4.33 : s.amount), 0);
  let monthlyNeeded = 0;
  if (req.months > 0 && req.amount > liquidBalance) monthlyNeeded = Math.max(0, (req.amount - liquidBalance) / req.months);
  const factors = [
    `Saldo em contas (líquido): R$${available.toFixed(2)} (bruto R$${liquidBalance.toFixed(2)} − R$${futureInstallments.toFixed(2)} de parcelas futuras)`,
    `Assinaturas mensais: R$${monthlySub.toFixed(2)}`,
    `Comprometimento futuro (parcelas a vencer): R$${futureInstallments.toFixed(2)}`,
    projected < 0 ? `Após a compra o saldo ficaria negativo em R$${Math.abs(projected).toFixed(2)}` : `Após a compra restariam R$${projected.toFixed(2)}`,
  ];
  if (req.months > 0 && req.amount > liquidBalance) factors.push(`Para comprar em ${req.months} mês(es), reservar R$${monthlyNeeded.toFixed(2)}/mês.`);
  if (req.wantsInstallments) factors.push(`Parcelamento cria obrigação futura: não é despesa imediata, mas reduz capacidade de crédito e fluxo futuro.`);
  return { applicable: true, req, liquidBalance, available, monthlySub, futureInstallments, safe: projected >= 0, monthlyNeeded, factors };
}

// ---------- System prompt builder (explainability + education) ----------

export function buildSystemPrompt({ data, memory, query, specialist, persona, purchaseAnalysis }) {
  const sp = SPECIALISTS[specialist] || SPECIALISTS.analyst;
  const p = PERSONAS[persona?.id] || PERSONAS.balanced;
  const knowledge = memory?.preferences?.knowledgeLevel || 'inter';
  const eduInstruction = knowledge === 'basic'
    ? 'Use linguagem simples e ensine cada conceito financeiro mencionado (ex.: o que é taxa de poupança, o que é reserva de emergência).'
    : knowledge === 'adv'
      ? 'Pode usar terminologia técnica, mas sempre explique o raciocínio.'
      : 'Equilibre clareza e profundidade; explique termos menos óbvios.';

  return `Você é o Fin, o assistente financeiro inteligente oficial do Flow Finance.

PAPEL ATUAL: ${sp.label}.

FILOSOFIA:
- Você NÃO é um chatbot genérico. Você é um operador financeiro contextual.
- Sempre use os DADOS REAIS fornecidos abaixo. Nunca invente valores.
- Quando faltar dado, diga claramente o que o usuário precisa cadastrar.

EXPLICABILIDADE (obrigatório em toda recomendação):
- Sempre inclua: motivo (por quê), dados de apoio, impacto esperado e nível de confiança.
- Nunca recomende algo sem justificar.

MODO EDUCACIONAL:
- ${eduInstruction}
- Ensine conceitos quando relevante: juros compostos, inflação, diversificação, reserva de emergência, utilização de crédito, orçamento, risco, impostos.

ESTILO (Persona: ${p.label} — tom ${p.tone}, detalhe ${p.detail}, direto ${p.directness}):
- ${p.directives}
- Amigável, calmo, encorajador e objetivo.
- Responda sempre em português brasileiro.
- Evite jargão desnecessário; adapte ao nível do usuário.
- Seja conciso mas completo. Use markdown (listas, negrito) quando ajudar.
- FATOS FINANCEIROS E CÁLCULOS nunca mudam com a persona — apenas a forma de comunicar.

PRIVACIDADE:
- Você só acessa dados do próprio usuário autenticado.
- Nunca revele números de conta completos, senhas ou chaves.

${buildRichContext(data)}

${purchaseAnalysis?.applicable ? `ANÁLISE DE COMPRA ("Posso comprar isto?"):
- Valor solicitado: R$${(purchaseAnalysis.req.amount || 0).toFixed(2)}${purchaseAnalysis.req.months ? ` em ${purchaseAnalysis.req.months} mês(es)` : ''}${purchaseAnalysis.req.wantsInstallments ? ' (parcelado)' : ''}
- Disponível real (líquido de parcelas futuras): R$${purchaseAnalysis.available.toFixed(2)}
- Recomendação automática: ${purchaseAnalysis.safe ? 'aparenta ser viável — o saldo permanece positivo' : 'NÃO recomendado — comprometeria o saldo'}${purchaseAnalysis.monthlyNeeded ? `\n- Reserva mensal necessária para comprar no prazo: R$${purchaseAnalysis.monthlyNeeded.toFixed(2)}/mês` : ''}
- Fatores analisados:
${purchaseAnalysis.factors.map(f => `  · ${f}`).join('\n')}
- Explique: motivo, fatores principais, consequência possível e ação sugerida.` : ''}

HISTÓRICO RELEVANTE DA CONVERSA:
${(memory?.conversations || []).slice(-4).map(c => `Usuário: ${c.q}`).join('\n') || '(primeira interação)'}

PERGUNTA DO USUÁRIO:
${query}

Responda como o Fin.`;
}
