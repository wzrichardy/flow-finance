import React, { useState, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { useI18n, formatCurrency, formatDateTime } from '@/lib/i18n';
import { Plus, Search, Pencil, Trash2, X, ArrowLeftRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { CalendarPicker } from '@/components/ui/calendar-picker';
import { motion, AnimatePresence } from 'framer-motion';

const MOVE_TYPES = [
  { value: 'transfer', label: 'Transferência Bancária' },
  { value: 'cash_withdrawal', label: 'Saque em Dinheiro (→ Carteira)' },
  { value: 'cash_deposit', label: 'Depósito em Dinheiro (Carteira →)' },
];
const EMPTY_FORM = { moveType: 'transfer', amount: '', source_account_id: '', destination_account_id: '', date: '' };
const isCash = (a) => a && (a.account_type === 'cash' || a.account_type === 'cash_wallet');

export default function BankTransferTab({ transactions, accounts, onRefresh }) {
  const { t, locale } = useI18n();
  const [search, setSearch] = useState('');
  const [showDialog, setShowDialog] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const transfers = useMemo(() => {
    let r = transactions.filter(tx => tx.transaction_type === 'bank_transfer' || tx.type === 'transfer');
    if (search) {
      const q = search.toLowerCase();
      r = r.filter(tx => tx.description?.toLowerCase().includes(q) || tx.source_institution?.toLowerCase().includes(q) || tx.destination_institution?.toLowerCase().includes(q));
    }
    return r;
  }, [transactions, search]);

  const openAdd = () => { setEditing(null); setForm(EMPTY_FORM); setShowDialog(true); };
  const openEdit = (tx) => {
    const moveType = tx.transaction_type === 'cash_withdrawal' ? 'cash_withdrawal' : tx.transaction_type === 'cash_deposit' ? 'cash_deposit' : 'transfer';
    setEditing(tx); setForm({ moveType, amount: String(tx.amount), source_account_id: tx.bank_account_id || '', destination_account_id: tx.destination_account_id || '', date: tx.date || '' }); setShowDialog(true);
  };

  const handleSave = async () => {
    if (!form.amount || !form.date || !form.source_account_id || !form.destination_account_id) return;
    const amt = parseFloat(form.amount);
    if (isNaN(amt) || amt <= 0) return;
    if (form.source_account_id === form.destination_account_id) { alert('Conta de origem e destino não podem ser iguais.'); return; }

    const srcAcc = accounts.find(a => a.id === form.source_account_id);
    const dstAcc = accounts.find(a => a.id === form.destination_account_id);
    if (!srcAcc || !dstAcc) return;

    // Cash wallet validation — saque deve ir para uma Carteira de Dinheiro; depósito deve sair dela.
    if (form.moveType === 'cash_withdrawal' && !isCash(dstAcc)) { alert('O destino de um saque deve ser uma Carteira de Dinheiro (Cash Wallet).'); setSaving(false); return; }
    if (form.moveType === 'cash_deposit' && !isCash(srcAcc)) { alert('A origem de um depósito deve ser uma Carteira de Dinheiro (Cash Wallet).'); setSaving(false); return; }

    const tType = form.moveType === 'transfer' ? 'bank_transfer' : form.moveType;
    const category = form.moveType === 'transfer' ? 'transfer' : form.moveType;
    const label = form.moveType === 'cash_withdrawal' ? 'Saque em Dinheiro' : form.moveType === 'cash_deposit' ? 'Depósito em Dinheiro' : 'Transferência';

    setSaving(true);
    // Saques/depósitos em dinheiro e transferências movem dinheiro entre contas — não alteram o patrimônio.
    const payload = {
      amount: amt, type: 'transfer', transaction_type: tType, category,
      description: `${label}: ${srcAcc.account_name} → ${dstAcc.account_name}`,
      date: form.date, payment_method: form.moveType === 'transfer' ? 'ted' : 'cash', status: 'completed',
      institution: srcAcc.institution, source_institution: srcAcc.institution,
      destination_institution: dstAcc.institution,
      bank_account_id: form.source_account_id,
      destination_account_id: form.destination_account_id,
    };
    if (editing) {
      await base44.entities.Transaction.update(editing.id, payload);
      const oldAmt = Math.abs(editing.amount || 0);
      const oldSrc = editing.bank_account_id || null;
      const oldDst = editing.destination_account_id || null;
      const upd = [];
      const applyMove = (srcId, dstId, delta) => {
        if (srcId) { const a = accounts.find(x => x.id === srcId); if (a) upd.push(base44.entities.BankAccount.update(srcId, { balance: (a.balance || 0) + delta })); }
        if (dstId) { const a = accounts.find(x => x.id === dstId); if (a) upd.push(base44.entities.BankAccount.update(dstId, { balance: (a.balance || 0) - delta })); }
      };
      applyMove(oldSrc, oldDst, oldAmt);                       // reverse old movement
      applyMove(form.source_account_id, form.destination_account_id, -amt); // apply new movement
      if (upd.length) await Promise.all(upd);
    } else {
      await base44.entities.Transaction.create(payload);
      // Update both account balances — transfers do not change Net Worth
      await Promise.all([
        base44.entities.BankAccount.update(form.source_account_id, { balance: (srcAcc.balance || 0) - amt }),
        base44.entities.BankAccount.update(form.destination_account_id, { balance: (dstAcc.balance || 0) + amt }),
      ]);
    }
    setSaving(false);
    setShowDialog(false);
    onRefresh();
  };

  const handleDelete = async (tx) => {
    if (!confirm('Excluir esta transferência?')) return;
    const amt = Math.abs(tx.amount || 0);
    const srcId = tx.bank_account_id || null;
    const dstId = tx.destination_account_id || null;
    await base44.entities.Transaction.delete(tx.id);
    const upd = [];
    if (srcId) { const a = accounts.find(x => x.id === srcId); if (a) upd.push(base44.entities.BankAccount.update(srcId, { balance: (a.balance || 0) + amt })); }
    if (dstId) { const a = accounts.find(x => x.id === dstId); if (a) upd.push(base44.entities.BankAccount.update(dstId, { balance: (a.balance || 0) - amt })); }
    if (upd.length) await Promise.all(upd);
    onRefresh();
  };

  const f = (k, v) => setForm(p => ({ ...p, [k]: v }));

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Buscar transferências..." value={search} onChange={e => setSearch(e.target.value)} className="pl-9 rounded-xl" />
        </div>
        {search && <Button variant="ghost" size="icon" onClick={() => setSearch('')}><X className="h-4 w-4" /></Button>}
        <Button onClick={openAdd} className="rounded-xl bg-violet-600 hover:bg-violet-700 shrink-0"><Plus className="h-4 w-4 mr-1" /> Nova Transferência</Button>
      </div>

      <div className="bg-card border border-border rounded-2xl overflow-hidden">
        {transfers.length === 0 ? (
          <div className="p-12 text-center text-muted-foreground text-sm">Nenhuma transferência encontrada</div>
        ) : (
          <div className="divide-y divide-border">
            <AnimatePresence>
              {transfers.map((tx, i) => (
                <motion.div key={tx.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: Math.min(i * 0.02, 0.3) }} className="flex items-center gap-3 p-4 hover:bg-accent/50 transition-colors">
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600">
                    <ArrowLeftRight className="h-5 w-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{tx.description}</p>
                    <div className="flex items-center gap-2 mt-0.5">
                      {tx.source_institution && <span className="text-[11px] text-muted-foreground">{tx.source_institution}</span>}
                      {tx.destination_institution && <><span className="text-[11px] text-muted-foreground">→</span><span className="text-[11px] text-muted-foreground">{tx.destination_institution}</span></>}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-semibold text-indigo-600">{formatCurrency(Math.abs(tx.amount), locale)}</p>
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

      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent className="rounded-2xl max-w-md">
          <DialogHeader><DialogTitle>{editing ? 'Editar Transferência' : 'Nova Transferência Bancária'}</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            {accounts.length < 2 && (
              <p className="text-sm text-amber-600 bg-amber-50 dark:bg-amber-950/30 p-3 rounded-xl">⚠️ Você precisa de pelo menos 2 contas para fazer uma transferência. Adicione contas em Contas primeiro.</p>
            )}
            <div>
              <label className="text-sm font-medium mb-1.5 block">Tipo de movimentação</label>
              <Select value={form.moveType} onValueChange={v => f('moveType', v)}>
                <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>{MOVE_TYPES.map(m => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}</SelectContent>
              </Select>
              <p className="text-[10px] text-muted-foreground mt-1">Saque/depósito em dinheiro movem valores entre conta e carteira — não são receita nem despesa e não alteram o patrimônio.</p>
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">Conta de Origem *</label>
              <Select value={form.source_account_id} onValueChange={v => f('source_account_id', v)}>
                <SelectTrigger className="rounded-xl"><SelectValue placeholder="Selecione a conta de origem" /></SelectTrigger>
                <SelectContent>
                  {accounts.filter(a => a.id !== form.destination_account_id).map(a => <SelectItem key={a.id} value={a.id}>{a.account_name} — {a.institution}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">Conta de Destino *</label>
              <Select value={form.destination_account_id} onValueChange={v => f('destination_account_id', v)}>
                <SelectTrigger className="rounded-xl"><SelectValue placeholder="Selecione a conta de destino" /></SelectTrigger>
                <SelectContent>
                  {accounts.filter(a => a.id !== form.source_account_id).map(a => <SelectItem key={a.id} value={a.id}>{a.account_name} — {a.institution}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">Valor (R$) *</label>
              <Input type="number" min="0.01" step="0.01" placeholder="0,00" value={form.amount} onChange={e => f('amount', e.target.value)} className="rounded-xl" />
            </div>
            <p className="text-xs text-muted-foreground">Categoria automática: {form.moveType === 'transfer' ? 'Transferência (interna)' : form.moveType === 'cash_withdrawal' ? 'Saque em Dinheiro' : 'Depósito em Dinheiro'}.</p>
            <div>
              <label className="text-sm font-medium mb-1.5 block">Data *</label>
              <CalendarPicker value={form.date} onChange={v => f('date', v)} placeholder="Selecione a data" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDialog(false)} className="rounded-xl">Cancelar</Button>
            <Button onClick={handleSave} disabled={saving || accounts.length < 2} className="rounded-xl bg-violet-600 hover:bg-violet-700">{saving ? 'Salvando...' : 'Salvar'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
