import React, { useState, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { useI18n, formatCurrency, formatDateTime } from '@/lib/i18n';
import { CATEGORY_COLORS } from '@/lib/constants';
import { Plus, Search, Pencil, Trash2, X, CreditCard } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { CalendarPicker } from '@/components/ui/calendar-picker';
import { motion, AnimatePresence } from 'framer-motion';
import { addMonths } from 'date-fns';

const CATEGORIES = ['food','restaurants','supermarket','transportation','fuel','health','pharmacy','shopping','entertainment','education','bills','housing','utilities','travel','subscriptions','other'];
const EMPTY_FORM = { amount: '', merchant: '', category: 'other', date: '', has_installments: false, installment_total: '', first_installment_date: '' };

export default function CreditTab({ transactions, onRefresh }) {
  const { t, locale } = useI18n();
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [showDialog, setShowDialog] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const credits = useMemo(() => {
    let r = transactions.filter(tx => tx.transaction_type === 'credit');
    if (catFilter !== 'all') r = r.filter(tx => tx.category === catFilter);
    if (search) {
      const q = search.toLowerCase();
      r = r.filter(tx => tx.description?.toLowerCase().includes(q) || tx.merchant?.toLowerCase().includes(q));
    }
    return r;
  }, [transactions, search, catFilter]);

  const openAdd = () => { setEditing(null); setForm(EMPTY_FORM); setShowDialog(true); };
  const openEdit = (tx) => {
    setEditing(tx);
    setForm({ amount: String(tx.amount), merchant: tx.merchant || '', category: tx.category || 'other', date: tx.date || '', has_installments: !!(tx.installment_total && tx.installment_total > 1), installment_total: tx.installment_total ? String(tx.installment_total) : '', first_installment_date: tx.date || '' });
    setShowDialog(true);
  };

  const handleSave = async () => {
    if (!form.amount || !form.date || !form.category) return;
    const amt = parseFloat(form.amount);
    if (isNaN(amt) || amt <= 0) return;
    setSaving(true);

    const groupId = `credit_${Date.now()}`;
    const totalInstallments = form.has_installments ? parseInt(form.installment_total) : 1;
    const installAmt = amt / (totalInstallments || 1);
    const baseDate = form.has_installments && form.first_installment_date ? form.first_installment_date : form.date;

    if (editing) {
      await base44.entities.Transaction.update(editing.id, { amount: amt, type: 'expense', transaction_type: 'credit', category: form.category, description: form.merchant || t(`category.${form.category}`), merchant: form.merchant, date: form.date, payment_method: 'credit_card', status: 'completed', installment_total: totalInstallments, installment_current: editing.installment_current || 1 });
    } else {
      const records = Array.from({ length: totalInstallments }, (_, i) => ({
        amount: parseFloat(installAmt.toFixed(2)),
        type: 'expense',
        transaction_type: 'credit',
        category: form.category,
        description: totalInstallments > 1 ? `${form.merchant || t(`category.${form.category}`)} (${i + 1}/${totalInstallments})` : (form.merchant || t(`category.${form.category}`)),
        merchant: form.merchant,
        date: addMonths(new Date(baseDate), i).toISOString(),
        payment_method: 'credit_card',
        status: i === 0 ? 'completed' : 'pending',
        installment_total: totalInstallments,
        installment_current: i + 1,
        installment_group_id: totalInstallments > 1 ? groupId : undefined,
      }));
      await base44.entities.Transaction.bulkCreate(records);
    }
    setSaving(false);
    setShowDialog(false);
    onRefresh();
  };

  const handleDelete = async (tx) => {
    if (!confirm('Excluir esta transação?')) return;
    await base44.entities.Transaction.delete(tx.id);
    onRefresh();
  };

  const f = (k, v) => setForm(p => ({ ...p, [k]: v }));

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Buscar compras..." value={search} onChange={e => setSearch(e.target.value)} className="pl-9 rounded-xl" />
        </div>
        <Select value={catFilter} onValueChange={setCatFilter}>
          <SelectTrigger className="w-44 rounded-xl"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas as categorias</SelectItem>
            {CATEGORIES.map(c => <SelectItem key={c} value={c}>{t(`category.${c}`)}</SelectItem>)}
          </SelectContent>
        </Select>
        {(search || catFilter !== 'all') && <Button variant="ghost" size="icon" onClick={() => { setSearch(''); setCatFilter('all'); }}><X className="h-4 w-4" /></Button>}
        <Button onClick={openAdd} className="rounded-xl bg-violet-600 hover:bg-violet-700 shrink-0"><Plus className="h-4 w-4 mr-1" /> Adicionar Compra</Button>
      </div>

      <div className="bg-card border border-border rounded-2xl overflow-hidden">
        {credits.length === 0 ? (
          <div className="p-12 text-center text-muted-foreground text-sm">Nenhuma compra no crédito encontrada</div>
        ) : (
          <div className="divide-y divide-border">
            <AnimatePresence>
              {credits.map((tx, i) => (
                <motion.div key={tx.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: Math.min(i * 0.02, 0.3) }} className="flex items-center gap-3 p-4 hover:bg-accent/50 transition-colors">
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 bg-blue-100 dark:bg-blue-900/30 text-blue-600">
                    <CreditCard className="h-5 w-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{tx.description}</p>
                    <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                      <Badge variant="outline" className="text-[10px] rounded-lg" style={{ borderColor: (CATEGORY_COLORS[tx.category] || '#6B7280') + '60', color: CATEGORY_COLORS[tx.category] || '#6B7280' }}>{t(`category.${tx.category}`)}</Badge>
                      {tx.installment_total > 1 && <Badge variant="secondary" className="text-[10px] rounded-lg">{tx.installment_current}/{tx.installment_total}x</Badge>}
                      <Badge variant="outline" className={`text-[10px] rounded-lg ${tx.status === 'pending' ? 'text-amber-600 border-amber-200' : 'text-emerald-600 border-emerald-200'}`}>{tx.status === 'pending' ? 'Pendente' : 'Concluída'}</Badge>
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

      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent className="rounded-2xl max-w-md">
          <DialogHeader><DialogTitle>{editing ? 'Editar Compra' : 'Nova Compra no Crédito'}</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="text-sm font-medium mb-1.5 block">Valor (R$) *</label>
              <Input type="number" min="0.01" step="0.01" placeholder="0,00" value={form.amount} onChange={e => f('amount', e.target.value)} className="rounded-xl" />
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">Estabelecimento</label>
              <Input placeholder="Nome do estabelecimento" value={form.merchant} onChange={e => f('merchant', e.target.value)} className="rounded-xl" />
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">Categoria *</label>
              <Select value={form.category} onValueChange={v => f('category', v)}>
                <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>{CATEGORIES.map(c => <SelectItem key={c} value={c}>{t(`category.${c}`)}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">Data da Compra *</label>
              <CalendarPicker value={form.date} onChange={v => f('date', v)} placeholder="Selecione a data" />
            </div>
            {!editing && (
              <>
                <div className="flex items-center gap-3">
                  <input type="checkbox" id="installments" checked={form.has_installments} onChange={e => f('has_installments', e.target.checked)} className="w-4 h-4 rounded" />
                  <label htmlFor="installments" className="text-sm font-medium cursor-pointer">Parcelado?</label>
                </div>
                {form.has_installments && (
                  <>
                    <div>
                      <label className="text-sm font-medium mb-1.5 block">Número de Parcelas *</label>
                      <Input type="number" min="2" max="48" placeholder="Ex: 12" value={form.installment_total} onChange={e => f('installment_total', e.target.value)} className="rounded-xl" />
                    </div>
                    <div>
                      <label className="text-sm font-medium mb-1.5 block">Data da 1ª Parcela *</label>
                      <CalendarPicker value={form.first_installment_date} onChange={v => f('first_installment_date', v)} placeholder="Selecione a data" />
                    </div>
                  </>
                )}
              </>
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
