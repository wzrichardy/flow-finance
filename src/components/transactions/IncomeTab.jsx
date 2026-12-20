import React, { useState, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { useI18n, formatCurrency, formatDateTime } from '@/lib/i18n';
import { CATEGORY_COLORS } from '@/lib/constants';
import { Plus, Search, Pencil, Trash2, X, ArrowDownLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { CalendarPicker } from '@/components/ui/calendar-picker';
import { motion, AnimatePresence } from 'framer-motion';

const INCOME_CATEGORIES = [
  { value: 'salary', label: 'Salário' },
  { value: 'pix_received', label: 'PIX Recebido' },
  { value: 'transfer', label: 'Transferência Recebida (TED/DOC)' },
  { value: 'refund', label: 'Reembolso / Cashback' },
  { value: 'investments', label: 'Rendimento de Investimento' },
  { value: 'other', label: 'Outra Receita' },
];

const PAYMENT_METHODS = [
  { value: 'pix', label: 'PIX' },
  { value: 'ted', label: 'TED' },
  { value: 'doc', label: 'DOC' },
  { value: 'bank_transfer', label: 'Transferência Bancária' },
  { value: 'cash', label: 'Dinheiro / Depósito' },
  { value: 'other', label: 'Outro' },
];

const EMPTY_FORM = { amount: '', description: '', category: 'salary', date: '', payment_method: 'pix', bank_account_id: '', notes: '' };

export default function IncomeTab({ transactions, accounts, onRefresh }) {
  const { t, locale } = useI18n();
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [showDialog, setShowDialog] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const income = useMemo(() => {
    let r = transactions.filter(tx => tx.type === 'income');
    if (catFilter !== 'all') r = r.filter(tx => tx.category === catFilter);
    if (search) {
      const q = search.toLowerCase();
      r = r.filter(tx => tx.description?.toLowerCase().includes(q));
    }
    return r;
  }, [transactions, search, catFilter]);

  const totalIncome = income.reduce((s, tx) => s + tx.amount, 0);

  const openAdd = () => { setEditing(null); setForm(EMPTY_FORM); setShowDialog(true); };
  const openEdit = (tx) => {
    setEditing(tx);
    setForm({ amount: String(tx.amount), description: tx.description || '', category: tx.category || 'salary', date: tx.date || '', payment_method: tx.payment_method || 'pix', bank_account_id: tx.bank_account_id || '', notes: tx.notes || '' });
    setShowDialog(true);
  };

  const handleSave = async () => {
    if (!form.amount || !form.date || !form.category) return;
    const amt = parseFloat(form.amount);
    if (isNaN(amt) || amt <= 0) return;
    setSaving(true);
    const payload = {
      amount: amt,
      type: 'income',
      transaction_type: 'other',
      category: form.category,
      description: form.description || INCOME_CATEGORIES.find(c => c.value === form.category)?.label || 'Receita',
      date: form.date,
      payment_method: form.payment_method,
      bank_account_id: form.bank_account_id || undefined,
      notes: form.notes,
      status: 'completed',
    };
    if (editing) {
      await base44.entities.Transaction.update(editing.id, payload);
      // Reverse old effect on old account, apply new effect on new account (handles account change).
      const oldAmt = editing.type === 'income' ? editing.amount : 0;
      const oldAccId = editing.bank_account_id || null;
      const newAccId = form.bank_account_id || null;
      const upd = [];
      if (oldAccId === newAccId) {
        if (oldAccId) { const a = accounts.find(x => x.id === oldAccId); if (a) upd.push(base44.entities.BankAccount.update(oldAccId, { balance: (a.balance || 0) - oldAmt + amt })); }
      } else {
        if (oldAccId) { const a = accounts.find(x => x.id === oldAccId); if (a) upd.push(base44.entities.BankAccount.update(oldAccId, { balance: (a.balance || 0) - oldAmt })); }
        if (newAccId) { const a = accounts.find(x => x.id === newAccId); if (a) upd.push(base44.entities.BankAccount.update(newAccId, { balance: (a.balance || 0) + amt })); }
      }
      if (upd.length) await Promise.all(upd);
    } else {
      await base44.entities.Transaction.create(payload);
      // Update account balance
      if (form.bank_account_id) {
        const acc = accounts.find(a => a.id === form.bank_account_id);
        if (acc) {
          await base44.entities.BankAccount.update(form.bank_account_id, { balance: (acc.balance || 0) + amt });
        }
      }
    }
    setSaving(false);
    setShowDialog(false);
    onRefresh();
  };

  const handleDelete = async (tx) => {
    if (!confirm('Excluir esta receita?')) return;
    try {
      await base44.entities.Transaction.delete(tx.id);
      // Section 16: Reverse balance effect on deletion
      if (tx.bank_account_id) {
        const acc = accounts.find(a => a.id === tx.bank_account_id);
        if (acc) {
          await base44.entities.BankAccount.update(tx.bank_account_id, { balance: (acc.balance || 0) - tx.amount });
        }
      }
    } catch {}
    onRefresh();
  };

  const f = (k, v) => setForm(p => ({ ...p, [k]: v }));

  return (
    <div className="space-y-4">
      {/* Summary */}
      {income.length > 0 && (
        <div className="bg-emerald-50 dark:bg-emerald-950/30 rounded-2xl p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">Total de Receitas</p>
            <p className="text-xl font-bold text-emerald-700 dark:text-emerald-400">{formatCurrency(totalIncome, locale)}</p>
          </div>
          <ArrowDownLeft className="h-8 w-8 text-emerald-500/40" />
        </div>
      )}

      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Buscar receitas..." value={search} onChange={e => setSearch(e.target.value)} className="pl-9 rounded-xl" />
        </div>
        <Select value={catFilter} onValueChange={setCatFilter}>
          <SelectTrigger className="w-48 rounded-xl"><SelectValue placeholder="Todas as categorias" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas as categorias</SelectItem>
            {INCOME_CATEGORIES.map(c => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
          </SelectContent>
        </Select>
        {(search || catFilter !== 'all') && <Button variant="ghost" size="icon" onClick={() => { setSearch(''); setCatFilter('all'); }}><X className="h-4 w-4" /></Button>}
        <Button onClick={openAdd} className="rounded-xl bg-emerald-600 hover:bg-emerald-700 shrink-0">
          <Plus className="h-4 w-4 mr-1" /> Registrar Receita
        </Button>
      </div>

      {/* List */}
      <div className="bg-card border border-border rounded-2xl overflow-hidden">
        {income.length === 0 ? (
          <div className="p-12 text-center text-muted-foreground text-sm">
            <ArrowDownLeft className="h-12 w-12 mx-auto text-muted-foreground/20 mb-3" />
            <p>Nenhuma receita registrada</p>
            <p className="text-xs mt-1">Registre seus salários, PIX recebidos, reembolsos e outras entradas</p>
          </div>
        ) : (
          <div className="divide-y divide-border">
            <AnimatePresence>
              {income.map((tx, i) => (
                <motion.div key={tx.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: Math.min(i * 0.02, 0.3) }} className="flex items-center gap-3 p-4 hover:bg-accent/50 transition-colors">
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600">
                    <ArrowDownLeft className="h-5 w-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{tx.description}</p>
                    <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                      <Badge variant="outline" className="text-[10px] rounded-lg" style={{ borderColor: '#10B981' + '60', color: '#10B981' }}>
                        {INCOME_CATEGORIES.find(c => c.value === tx.category)?.label || tx.category}
                      </Badge>
                      {tx.payment_method && (
                        <Badge variant="secondary" className="text-[10px] rounded-lg">
                          {PAYMENT_METHODS.find(m => m.value === tx.payment_method)?.label || tx.payment_method}
                        </Badge>
                      )}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-semibold text-emerald-600">+{formatCurrency(tx.amount, locale)}</p>
                    <p className="text-[10px] text-muted-foreground">{formatDateTime(tx.date, locale)}</p>
                  </div>
                  <div className="flex gap-1 shrink-0">
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(tx)}><Pencil className="h-3.5 w-3.5" /></Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" onClick={() => handleDelete(tx)}><Trash2 className="h-3.5 w-3.5" /></Button>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>

      {/* Modal */}
      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent className="rounded-2xl max-w-md">
          <DialogHeader><DialogTitle>{editing ? 'Editar Receita' : 'Registrar Receita'}</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="text-sm font-medium mb-1.5 block">Valor (R$) *</label>
              <Input type="number" min="0.01" step="0.01" placeholder="0,00" value={form.amount} onChange={e => f('amount', e.target.value)} className="rounded-xl" />
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">Tipo de Receita *</label>
              <Select value={form.category} onValueChange={v => f('category', v)}>
                <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>{INCOME_CATEGORIES.map(c => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">Descrição</label>
              <Input placeholder="Ex: Salário março, Reembolso viagem..." value={form.description} onChange={e => f('description', e.target.value)} className="rounded-xl" />
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">Método *</label>
              <Select value={form.payment_method} onValueChange={v => f('payment_method', v)}>
                <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>{PAYMENT_METHODS.map(m => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">Data *</label>
              <CalendarPicker value={form.date} onChange={v => f('date', v)} placeholder="Selecione a data" />
            </div>
            {accounts.length > 0 && (
              <div>
                <label className="text-sm font-medium mb-1.5 block">Conta de Destino</label>
                <Select value={form.bank_account_id} onValueChange={v => f('bank_account_id', v)}>
                  <SelectTrigger className="rounded-xl"><SelectValue placeholder="Selecione uma conta (opcional)" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={null}>Nenhuma conta específica</SelectItem>
                    {accounts.map(a => <SelectItem key={a.id} value={a.id}>{a.account_name} — {a.institution}</SelectItem>)}
                  </SelectContent>
                </Select>
                <p className="text-[10px] text-muted-foreground mt-1">O saldo da conta será atualizado automaticamente</p>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDialog(false)} className="rounded-xl">Cancelar</Button>
            <Button onClick={handleSave} disabled={saving} className="rounded-xl bg-emerald-600 hover:bg-emerald-700">{saving ? 'Salvando...' : 'Salvar'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
