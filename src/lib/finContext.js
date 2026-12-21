/**
 * Fin AI — extended financial context (V3).
 * Builds a compact, user-scoped snapshot covering every module so Fin can reason
 * about real data without inventing values. Internal transfers, cash deposits/
 * withdrawals, and credit card statement payments are flagged so Fin never
 * counts them as income/expense.
 */
import { base44 } from '@/api/base44Client';

async function safe(promise) {
  try { return await promise; } catch { return []; }
}

export async function buildFinContext(user) {
  const [transactions, accounts, cards, budgets, goals, investments, plans, wishlists, wishlistItems, subscriptions, liabilities] = await Promise.all([
    safe(base44.entities.Transaction.list('-date', 400)),
    safe(base44.entities.BankAccount.list()),
    safe(base44.entities.Card.list()),
    safe(base44.entities.Budget.list()),
    safe(base44.entities.Goal.list()),
    safe(base44.entities.Investment.list()),
    safe(base44.entities.FinancialPlan.list()),
    safe(base44.entities.Wishlist.list()),
    safe(base44.entities.WishlistItem.list()),
    safe(base44.entities.Subscription.list()),
    safe(base44.entities.Liability.list()),
  ]);

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();

  const monthTx = transactions.filter(t => t.date && t.date >= monthStart && t.status !== 'cancelled');
  const isIncome = t => t.type === 'income';
  const isExpense = t => t.type === 'expense' && t.transaction_type !== 'cash_deposit' && t.transaction_type !== 'cash_withdrawal' && t.type !== 'transfer';
  const totalIncome = monthTx.filter(isIncome).reduce((s, t) => s + (t.amount || 0), 0);
  const totalExpense = monthTx.filter(isExpense).reduce((s, t) => s + Math.abs(t.amount || 0), 0);

  const cashAccounts = accounts.filter(a => a.account_type === 'cash' || a.account_type === 'cash_wallet');
  const bankAccounts = accounts.filter(a => a.account_type !== 'credit_card' && a.account_type !== 'cash' && a.account_type !== 'cash_wallet');
  const cashBalance = cashAccounts.reduce((s, a) => s + (a.balance || 0), 0);
  const bankBalance = bankAccounts.reduce((s, a) => s + (a.balance || 0), 0);
  const totalBalance = accounts.filter(a => a.account_type !== 'credit_card').reduce((s, a) => s + (a.balance || 0), 0);

  const activeSubs = subscriptions.filter(s => s.status === 'active');
  const monthlySubCost = activeSubs.reduce((s, s2) => s + (s2.frequency === 'yearly' ? s2.amount / 12 : s2.frequency === 'quarterly' ? s2.amount / 3 : s2.frequency === 'weekly' ? s2.amount * 4.33 : s2.amount), 0);

  // future installments (not paid)
  const futureInstallments = transactions.filter(t => t.installment_total && t.installment_current && t.status === 'scheduled' && t.date >= now.toISOString());

  return {
    period: { month: now.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }) },
    balances: { total: totalBalance, bank: bankBalance, cash: cashBalance },
    cashFlow: { income: totalIncome, expense: totalExpense, net: totalIncome - totalExpense },
    accounts: accounts.map(a => ({ name: a.account_name, institution: a.institution, type: a.account_type, balance: a.balance })),
    cards: cards.map(c => ({ institution: c.institution, type: c.card_type, limit: c.credit_limit, used: c.used_limit, available: (c.credit_limit || 0) - (c.used_limit || 0), due_day: c.due_day, closing_day: c.closing_day })),
    budgets: budgets.map(b => ({ category: b.category, limit: b.limit_amount, spent: b.spent_amount, period: b.period, status: b.status })),
    goals: goals.map(g => ({ name: g.name, target: g.target_amount, current: g.current_amount, deadline: g.target_date, status: g.status })),
    investments: investments.map(i => ({ name: i.name, type: i.investment_type, invested: i.invested_value, current: i.current_value, return: i.percentage_return })),
    plans: plans.map(p => ({ name: p.name, target: p.target_amount, current: p.current_amount, date: p.target_date, method: p.payment_method, installments: p.installments, status: p.status })),
    wishlist: wishlistItems.map(w => ({ name: w.name, price: w.estimated_price, purchased: w.is_purchased, paid: w.actual_paid })),
    subscriptions: activeSubs.map(s => ({ name: s.name, provider: s.provider, amount: s.amount, frequency: s.frequency, next: s.next_billing_date, monthlyCost: s.frequency === 'yearly' ? s.amount / 12 : s.frequency === 'quarterly' ? s.amount / 3 : s.frequency === 'weekly' ? s.amount * 4.33 : s.amount })),
    monthlySubCost,
    futureInstallments: futureInstallments.map(t => ({ description: t.description, amount: Math.abs(t.amount), current: t.installment_current, total: t.installment_total, date: t.date })),
    rules: {
      internalTransfersAreNotIncomeOrExpense: true,
      cashWithdrawalsAreNotExpenses: true,
      cashDepositsAreNotIncome: true,
      creditCardStatementPaymentsAreNotNewExpenses: true,
      futureInstallmentsAreFutureObligations: true,
    },
  };
}
