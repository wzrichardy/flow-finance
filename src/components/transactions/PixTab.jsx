import React, { useState, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { useI18n, formatCurrency, formatDateTime } from '@/lib/i18n';
import { CATEGORY_COLORS } from '@/lib/constants';
import { Plus, Search, Pencil, Trash2, X, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { CalendarPicker } from '@/components/ui/calendar-picker';
import { motion, AnimatePresence } from 'framer-motion';
import { addMonths } from 'date-fns';

const CATEGORIES_SENT = ['pix_sent','food','restaurants','shopping','bills','transfer','other'];
const CATEGORIES_RECEIVED = ['pix_received','salary','refund','other'];
const EMPTY_FORM = { pix_type: 'standard', direction: 'sent', amount: '', recipient: '', category: 'pix_sent', date: '', scheduled_date: '', installment_total: '', first_installment_date: '', bank_account_id: '' };

export default function PixTab({ transactions, accounts = [], onRefresh }) {
  const { t, locale } = useI18n();
  const [search, setSearch] = useState('');
  const [showDialog, setShowDialog] = useState(false);
  const [showTypeSelect, setShowTypeSelect] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const pixTransactions = useMemo(() => {
    let r = transactions.filter(tx => tx.transaction_type === 'pix' || tx.payment_method === 'pix');
    if (search) {
      const q = search.toLowerCase();
      r = r.filter(tx => tx.description?.toLowerCase().includes(q) || tx.merchant?.toLowerCase().includes(q));
    }
    return r;
  }, [transactions, search]);

  const openTypeSelect = () => { setEditing(null); setShowTypeSelect(true); };
  const selectPixType = (type) => { setForm({ ...EMPTY_FORM, pix_type: type, direction: type === 'standard' ? 'sent' : 'sent' }); setShowTypeSelect(false); setShowDialog(true); };
  const openEdit = (tx) => {
    const dir = tx.type === 'income' ? 'received' : 'sent';
    setEditing(tx);
    setForm({ pix_type: tx.pix_type || 'standard', direction: dir, amount: String(tx.amount), recipient: tx.merchant || '', category: tx.category || 'pix_sent', date: tx.date || '', scheduled_date: tx.scheduled_date || '', installment_total: tx.installment_total ? String(tx.installment_total) : '', first_installment_date: tx.date || '', bank_account_id: tx.bank_account_id || '' });
    setShowDialog(true);
  };

  const handleSave = async () => {
    if (!form.amount || !form.category) return;
    const amt = parseFloat(form.amount);
    if (isNaN(amt) || amt <= 0) return;
    setSaving(true);

    // Section 8: PIX Received = income, PIX Sent = expense
    const isReceived = form.direction === 'received';
    const txType = isReceived ? 'income' : 'expense';
    const defaultCategory = isReceived ? 'pix_received' : 'pix_sent';
    const wasReceived = editing ? editing.type === 'income' : isReceived;
    const oldAmt = editing ? Math.abs(editing.amount || 0) : 0;
    const oldAccId = editing ? editing.bank_account_id || null : null;
    const newAccId = form.bank_account_id || null;
    const oldSigned = wasReceived ? oldAmt : -oldAmt;
    const newSigned = form.pix_type === 'scheduled' ? 0 : (isReceived ? amt : -amt);

    if (editing) {
      await base44.entities.Transaction.update(editing.id, { amount: amt, type: txType, transaction_type: 'pix', pix_type: form.pix_type, category: form.category || defaultCategory, description: form.recipient || (isReceived ? 'PIX Recebido' : 'PIX'), merchant: form.recipient, date: form.date || new Date().toISOString(), scheduled_date: form.scheduled_date || null, payment_method: 'pix', status: form.pix_type === 'scheduled' ? 'scheduled' : 'completed', bank_account_id: newAccId || undefined });
      // Reverse old effect + apply new effect on the linked account (single movement, no duplicates).
      const upd = [];
      if (oldAccId === newAccId) {
        if (oldAccId) { const a = accounts.find(x => x.id === oldAccId); if (a) upd.push(base44.entities.BankAccount.update(oldAccId, { balance: (a.balance || 0) - oldSigned + newSigned })); }
      } else {
        if (oldAccId) { const a = accounts.find(x => x.id === oldAccId); if (a) upd.push(base44.entities.BankAccount.update(oldAccId, { balance: (a.balance || 0) - oldSigned })); }
        if (newAccId) { const a = accounts.find(x => x.id === newAccId); if (a) upd.push(base44.entities.BankAccount.update(newAccId, { balance: (a.balance || 0) + newSigned })); }
      }
      if (upd.length) await Promise.all(upd);
    } else if (form.pix_type === 'installment') {
      const total = parseInt(form.installment_total) || 1;
      const baseDate = form.first_installment_date || new Date().toISOString();
      const groupId = `pix_inst_${Date.now()}`;
      const records = Array.from({ length: total }, (_, i) => ({
        amount: parseFloat((amt / total).toFixed(2)),
        type: txType, transaction_type: 'pix', pix_type: 'installment',
        category: form.category || defaultCategory,
        description: `${form.recipient || 'PIX'} (${i + 1}/${total})`,
        merchant: form.recipient, date: addMonths(new Date(baseDate), i).toISOString(),
        payment_method: 'pix', status: i === 0 ? 'completed' : 'scheduled',
        installment_total: total, installment_current: i + 1, installment_group_id: groupId,
        bank_account_id: form.bank_account_id || undefined,
      }));
      await base44.entities.Transaction.bulkCreate(records);
      // Update balance for first installment
      if (form.bank_account_id) {
        const acc = accounts.find(a => a.id === form.bank_account_id);
        if (acc) {
          const firstAmt = parseFloat((amt / total).toFixed(2));
          const balanceDelta = isReceived ? firstAmt : -firstAmt;
          await base44.entities.BankAccount.update(form.bank_account_id, { balance: (acc.balance || 0) + balanceDelta });
        }
      }
    } else {
      await base44.entities.Transaction.create({ amount: amt, type: txType, transaction_type: 'pix', pix_type: form.pix_type, category: form.category || defaultCategory, description: form.recipient || (isReceived ? 'PIX Recebido' : 'PIX'), merchant: form.recipient, date: form.date || new Date().toISOString(), scheduled_date: form.pix_type === 'scheduled' ? form.scheduled_date : null, payment_method: 'pix', status: form.pix_type === 'scheduled' ? 'scheduled' : 'completed', bank_account_id: form.bank_account_id || undefined });
      // Section 8: Update account balance immediately
      if (form.bank_account_id && form.pix_type !== 'scheduled') {
        const acc = accounts.find(a => a.id === form.bank_account_id);
        if (acc) {
          const balanceDelta = isReceived ? amt : -amt;
          await base44.entities.BankAccount.update(form.bank_account_id, { balance: (acc.balance || 0) + balanceDelta });
        }
      }
    }
    setSaving(false);
    setShowDialog(false);
    onRefresh();
  };

  const handleDelete = async (tx) => {
    if (!confirm('Excluir este PIX?')) return;
    const isReceived = tx.type === 'income';
    const amt = Math.abs(tx.amount || 0);
    await base44.entities.Transaction.delete(tx.id);
    if (tx.bank_account_id && tx.status !== 'scheduled') {
      const acc = accounts.find(a => a.id === tx.bank_account_id);
      if (acc) await base44.entities.BankAccount.update(tx.bank_account_id, { balance: (acc.balance || 0) + (isReceived ? -amt : amt) });
    }
    onRefresh();
  };

  const f = (k, v) => setForm(p => ({ ...p, [k]: v }));

  const pixTypeLabel = { standard: 'PIX Padrão', scheduled: 'PIX Agendado', installment: 'PIX Parcelado' };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Buscar PIX..." value={search} onChange={e => setSearch(e.target.value)} className="pl-9 rounded-xl" />
        </div>
        {search && <Button variant="ghost" size="icon" onClick={() => setSearch('')}><X className="h-4 w-4" /></Button>}
        <Button onClick={openTypeSelect} className="rounded-xl bg-violet-600 hover:bg-violet-700 shrink-0"><Plus className="h-4 w-4 mr-1" /> Adicionar PIX</Button>
      </div>

      <div className="bg-card border border-border rounded-2xl overflow-hidden">
        {pixTransactions.length === 0 ? (
          <div className="p-12 text-center text-muted-foreground text-sm">Nenhuma transação PIX encontrada</div>
        ) : (
          <div className="divide-y divide-border">
            <AnimatePresence>
              {pixTransactions.map((tx, i) => (
                <motion.div key={tx.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: Math.min(i * 0.02, 0.3) }} className="flex items-center gap-3 p-4 hover:bg-accent/50 transition-colors">
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600">
                    <Zap className="h-5 w-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{tx.description}</p>
                    <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                      <Badge variant="outline" className="text-[10px] rounded-lg text-emerald-600 border-emerald-200">PIX</Badge>
                      {tx.pix_type && tx.pix_type !== 'standard' && <Badge variant="secondary" className="text-[10px] rounded-lg">{pixTypeLabel[tx.pix_type]}</Badge>}
                      {tx.installment_total > 1 && <Badge variant="outline" className="text-[10px] rounded-lg">{tx.installment_current}/{tx.installment_total}x</Badge>}
                      <Badge variant="outline" className={`text-[10px] rounded-lg ${tx.status === 'scheduled' ? 'text-amber-600 border-amber-200' : 'text-emerald-600 border-emerald-200'}`}>{tx.status === 'scheduled' ? 'Agendado' : 'Concluído'}</Badge>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className={`text-sm font-semibold ${tx.type === 'income' ? 'text-emerald-600' : 'text-rose-600'}`}>{tx.type === 'income' ? '+' : '-'}{formatCurrency(Math.abs(tx.amount), locale)}</p>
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

      {/* Type selection dialog */}
      <Dialog open={showTypeSelect} onOpenChange={setShowTypeSelect}>
        <DialogContent className="rounded-2xl max-w-sm">
          <DialogHeader><DialogTitle>Tipo de PIX</DialogTitle></DialogHeader>
          <div className="space-y-3 py-2">
            {['standard','scheduled','installment'].map(type => (
              <button key={type} onClick={() => selectPixType(type)} className="w-full flex items-center gap-3 p-4 rounded-xl border border-border hover:bg-accent transition-colors text-left">
                <Zap className="h-5 w-5 text-emerald-500 shrink-0" />
                <div>
                  <p className="font-medium text-sm">{pixTypeLabel[type]}</p>
                  <p className="text-xs text-muted-foreground">{{ standard: 'Transferência imediata', scheduled: 'Agendar para uma data futura', installment: 'Dividir em parcelas mensais' }[type]}</p>
                </div>
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* Form dialog */}
      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent className="rounded-2xl max-w-md">
          <DialogHeader><DialogTitle>{editing ? 'Editar PIX' : pixTypeLabel[form.pix_type]}</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            {/* Section 8: PIX direction — sent decreases, received increases balance */}
            <div>
              <label className="text-sm font-medium mb-1.5 block">Direção *</label>
              <div className="grid grid-cols-2 gap-2">
                {[['sent','↑ PIX Enviado','text-rose-600'],['received','↓ PIX Recebido','text-emerald-600']].map(([v, l, cls]) => (
                  <button key={v} type="button" onClick={() => { f('direction', v); f('category', v === 'sent' ? 'pix_sent' : 'pix_received'); }}
                    className={`py-2.5 rounded-xl border text-sm font-medium transition-colors ${form.direction === v ? 'border-violet-500 bg-violet-50 dark:bg-violet-950/30' : 'border-border hover:bg-accent'}`}>
                    <span className={cls}>{l}</span>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">Valor (R$) *</label>
              <Input type="number" min="0.01" step="0.01" placeholder="0,00" value={form.amount} onChange={e => f('amount', e.target.value)} className="rounded-xl" />
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">{form.direction === 'received' ? 'Remetente' : 'Destinatário'}</label>
              <Input placeholder={form.direction === 'received' ? 'Nome do remetente' : 'Nome do destinatário'} value={form.recipient} onChange={e => f('recipient', e.target.value)} className="rounded-xl" />
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">Categoria *</label>
              <Select value={form.category} onValueChange={v => f('category', v)}>
                <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>{(form.direction === 'received' ? CATEGORIES_RECEIVED : CATEGORIES_SENT).map(c => <SelectItem key={c} value={c}>{t(`category.${c}`)}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            {form.pix_type !== 'installment' && (
              <div>
                <label className="text-sm font-medium mb-1.5 block">{form.pix_type === 'scheduled' ? 'Data de Criação' : 'Data'} *</label>
                <CalendarPicker value={form.date} onChange={v => f('date', v)} placeholder="Selecione a data" />
              </div>
            )}
            {form.pix_type === 'scheduled' && (
              <div>
                <label className="text-sm font-medium mb-1.5 block">Data Agendada *</label>
                <CalendarPicker value={form.scheduled_date} onChange={v => f('scheduled_date', v)} placeholder="Selecione a data" />
              </div>
            )}
            {form.pix_type === 'installment' && !editing && (
              <>
                <div>
                  <label className="text-sm font-medium mb-1.5 block">Número de Parcelas *</label>
                  <Input type="number" min="2" max="24" placeholder="Ex: 3" value={form.installment_total} onChange={e => f('installment_total', e.target.value)} className="rounded-xl" />
                </div>
                <div>
                  <label className="text-sm font-medium mb-1.5 block">Data da 1ª Parcela *</label>
                  <CalendarPicker value={form.first_installment_date} onChange={v => f('first_installment_date', v)} placeholder="Selecione a data" />
                </div>
              </>
            )}
            {accounts.length > 0 && (
              <div>
                <label className="text-sm font-medium mb-1.5 block">Conta {form.direction === 'received' ? 'de Destino' : 'de Origem'}</label>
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
