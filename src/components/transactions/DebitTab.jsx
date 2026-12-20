import React, { useState, useMemo, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useI18n, formatCurrency, formatDateTime } from '@/lib/i18n';
import { CATEGORY_COLORS } from '@/lib/constants';
import { suggestCategory, learnCategory } from '@/lib/smartCategory';
import { Plus, Search, Pencil, Trash2, X, ArrowUpRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { CalendarPicker } from '@/components/ui/calendar-picker';
import { motion, AnimatePresence } from 'framer-motion';

const CATEGORIES = ['food','restaurants','supermarket','transportation','fuel','health','pharmacy','shopping','entertainment','education','bills','housing','utilities','travel','subscriptions','other'];
const RECURRENCES = ['daily','weekly','biweekly','monthly','quarterly','semiannual','annual','custom'];
const EMPTY_FORM = { amount: '', merchant: '', category: 'other', date: '', is_automatic_debit: false, recurrence: 'none', recurrence_dates: [], bank_account_id: '' };

export default function DebitTab({ transactions, accounts = [], onRefresh }) {
  const { t, locale } = useI18n();
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [showDialog, setShowDialog] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [suggestion, setSuggestion] = useState(null);

  useEffect(() => {
    let active = true;
    if (form.merchant && form.merchant.trim().length >= 2) {
      suggestCategory(form.merchant).then(s => { if (active) setSuggestion(s); });
    } else setSuggestion(null);
    return () => { active = false; };
  }, [form.merchant]);

  const debits = useMemo(() => {
    let r = transactions.filter(tx => tx.transaction_type === 'debit' || (!tx.transaction_type && tx.type === 'expense'));
    if (catFilter !== 'all') r = r.filter(tx => tx.category === catFilter);
    if (search) {
      const q = search.toLowerCase();
      r = r.filter(tx => tx.description?.toLowerCase().includes(q) || tx.merchant?.toLowerCase().includes(q));
    }
    return r;
  }, [transactions, search, catFilter]);

  const openAdd = () => { setEditing(null); setForm(EMPTY_FORM); setShowDialog(true); };
  const openEdit = (tx) => { setEditing(tx); setForm({ amount: String(tx.amount), merchant: tx.merchant || '', category: tx.category || 'other', date: tx.date || '', is_automatic_debit: tx.is_automatic_debit || false, recurrence: tx.recurrence || 'none', recurrence_dates: tx.recurrence_dates || [], bank_account_id: tx.bank_account_id || '' }); setShowDialog(true); };

  const handleSave = async () => {
    if (!form.amount || !form.date || !form.category) return;
    const amt = parseFloat(form.amount);
    if (isNaN(amt) || amt <= 0) return;
    setSaving(true);
    const payload = { amount: amt, type: 'expense', transaction_type: 'debit', category: form.category, description: form.merchant || t(`category.${form.category}`), merchant: form.merchant, date: form.date, is_automatic_debit: form.is_automatic_debit, recurrence: form.is_automatic_debit ? form.recurrence : 'none', status: 'completed', payment_method: form.is_automatic_debit ? 'automatic_debit' : 'debit_card', bank_account_id: form.bank_account_id || undefined };
    if (editing) {
      await base44.entities.Transaction.update(editing.id, payload);
      // Reverse old effect on old account, apply new effect on new account (handles account change).
      const oldAmt = editing.type === 'expense' ? Math.abs(editing.amount || 0) : 0;
      const oldAccId = editing.bank_account_id || null;
      const newAccId = form.bank_account_id || null;
      const upd = [];
      if (oldAccId === newAccId) {
        if (oldAccId) { const a = accounts.find(x => x.id === oldAccId); if (a) upd.push(base44.entities.BankAccount.update(oldAccId, { balance: (a.balance || 0) + oldAmt - amt })); }
      } else {
        if (oldAccId) { const a = accounts.find(x => x.id === oldAccId); if (a) upd.push(base44.entities.BankAccount.update(oldAccId, { balance: (a.balance || 0) + oldAmt })); }
        if (newAccId) { const a = accounts.find(x => x.id === newAccId); if (a) upd.push(base44.entities.BankAccount.update(newAccId, { balance: (a.balance || 0) - amt })); }
      }
      if (upd.length) await Promise.all(upd);
    } else {
      await base44.entities.Transaction.create(payload);
      // Decrease account balance (Section 6)
      if (form.bank_account_id) {
        const acc = accounts.find(a => a.id === form.bank_account_id);
        if (acc) {
          await base44.entities.BankAccount.update(form.bank_account_id, { balance: (acc.balance || 0) - amt });
        }
      }
    }
    if (form.merchant) learnCategory(form.merchant, form.category);
    setSaving(false);
    setShowDialog(false);
    onRefresh();
  };

  const handleDelete = async (tx) => {
    if (!confirm('Excluir esta transação?')) return;
    try {
      await base44.entities.Transaction.delete(tx.id);
      if (tx.bank_account_id) {
        const acc = accounts.find(a => a.id === tx.bank_account_id);
        if (acc) await base44.entities.BankAccount.update(tx.bank_account_id, { balance: (acc.balance || 0) + Math.abs(tx.amount || 0) });
      }
    } catch (e) {}
    onRefresh();
  };

  const f = (k, v) => setForm(p => ({ ...p, [k]: v }));

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Buscar débitos..." value={search} onChange={e => setSearch(e.target.value)} className="pl-9 rounded-xl" />
        </div>
        <Select value={catFilter} onValueChange={setCatFilter}>
          <SelectTrigger className="w-44 rounded-xl"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas as categorias</SelectItem>
            {CATEGORIES.map(c => <SelectItem key={c} value={c}>{t(`category.${c}`)}</SelectItem>)}
          </SelectContent>
        </Select>
        {(search || catFilter !== 'all') && <Button variant="ghost" size="icon" onClick={() => { setSearch(''); setCatFilter('all'); }}><X className="h-4 w-4" /></Button>}
        <Button onClick={openAdd} className="rounded-xl bg-violet-600 hover:bg-violet-700 shrink-0"><Plus className="h-4 w-4 mr-1" /> Adicionar Débito</Button>
      </div>

      {/* List */}
      <div className="bg-card border border-border rounded-2xl overflow-hidden">
        {debits.length === 0 ? (
          <div className="p-12 text-center text-muted-foreground text-sm">Nenhum débito encontrado</div>
        ) : (
          <div className="divide-y divide-border">
            <AnimatePresence>
              {debits.map((tx, i) => (
                <motion.div key={tx.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: Math.min(i * 0.02, 0.3) }} className="flex items-center gap-3 p-4 hover:bg-accent/50 transition-colors">
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 bg-rose-100 dark:bg-rose-900/30 text-rose-600">
                    <ArrowUpRight className="h-5 w-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{tx.description}</p>
                    <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                      <Badge variant="outline" className="text-[10px] rounded-lg" style={{ borderColor: (CATEGORY_COLORS[tx.category] || '#6B7280') + '60', color: CATEGORY_COLORS[tx.category] || '#6B7280' }}>{t(`category.${tx.category}`)}</Badge>
                      {tx.is_automatic_debit && <Badge variant="secondary" className="text-[10px] rounded-lg">Débito Automático</Badge>}
                      {tx.recurrence && tx.recurrence !== 'none' && <Badge variant="outline" className="text-[10px] rounded-lg text-violet-600 border-violet-200">{tx.recurrence}</Badge>}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-semibold text-rose-600">-{formatCurrency(Math.abs(tx.amount), locale)}</p>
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
          <DialogHeader><DialogTitle>{editing ? 'Editar Débito' : 'Novo Débito'}</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="text-sm font-medium mb-1.5 block">Valor (R$) *</label>
              <Input type="number" min="0.01" step="0.01" placeholder="0,00" value={form.amount} onChange={e => f('amount', e.target.value)} className="rounded-xl" />
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">Estabelecimento / Beneficiário</label>
              <Input placeholder="Nome do estabelecimento" value={form.merchant} onChange={e => f('merchant', e.target.value)} className="rounded-xl" />
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">Categoria *</label>
              <Select value={form.category} onValueChange={v => f('category', v)}>
                <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>{CATEGORIES.map(c => <SelectItem key={c} value={c}>{t(`category.${c}`)}</SelectItem>)}</SelectContent>
              </Select>
              {suggestion && suggestion.category !== form.category && (
                <button type="button" onClick={() => { f('category', suggestion.category); setSuggestion(null); }} className="text-[11px] mt-1.5 inline-flex items-center gap-1 text-violet-600 bg-violet-50 dark:bg-violet-950/30 px-2 py-1 rounded-lg">
                  ✨ Sugestão: {t(`category.${suggestion.category}`)} ({Math.round((suggestion.confidence || 0) * 100)}%)
                </button>
              )}
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">Data *</label>
              <CalendarPicker value={form.date} onChange={v => f('date', v)} placeholder="Selecione a data" />
            </div>
            <div className="flex items-center gap-3">
              <input type="checkbox" id="autodebit" checked={form.is_automatic_debit} onChange={e => f('is_automatic_debit', e.target.checked)} className="w-4 h-4 rounded" />
              <label htmlFor="autodebit" className="text-sm font-medium cursor-pointer">Débito Automático?</label>
            </div>
            {form.is_automatic_debit && (
              <div>
                <label className="text-sm font-medium mb-1.5 block">Recorrência</label>
                <Select value={form.recurrence} onValueChange={v => f('recurrence', v)}>
                  <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {RECURRENCES.map(r => <SelectItem key={r} value={r}>{{ daily:'Diária', weekly:'Semanal', biweekly:'Quinzenal', monthly:'Mensal', quarterly:'Trimestral', semiannual:'Semestral', annual:'Anual', custom:'Personalizada' }[r]}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            )}
            {accounts.length > 0 && (
              <div>
                <label className="text-sm font-medium mb-1.5 block">Conta Debitada</label>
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
            <Button onClick={handleSave} disabled={saving} className="rounded-xl bg-violet-600 hover:bg-violet-700">{saving ? 'Salvando...' : 'Salvar'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
