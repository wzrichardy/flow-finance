import React, { useEffect, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { EVENT_TYPE_CONFIG, RECURRENCE_OPTIONS, CALENDAR_CATEGORIES, isSeriesEvent } from '@/lib/calendarRecurrence';

const EMPTY = {
  event_type: 'manual', title: '', date: new Date().toISOString().slice(0, 10),
  time: '', amount: '', category: '', description: '', institution: '',
  is_recurring: false, recurrence_rule: 'monthly',
};

export default function EventFormDialog({ open, onOpenChange, editingEvent, bankAccounts, saving, onSave, defaultDate }) {
  const [form, setForm] = useState(EMPTY);
  const [scope, setScope] = useState('this');
  const series = editingEvent ? isSeriesEvent(editingEvent) : false;

  useEffect(() => {
    if (!open) return;
    if (editingEvent) {
      setForm({
        event_type: editingEvent.event_type || 'manual',
        title: editingEvent.title || '',
        date: editingEvent.date || '',
        time: editingEvent.time || '',
        amount: String(editingEvent.amount ?? ''),
        category: editingEvent.category || '',
        description: editingEvent.description || '',
        institution: editingEvent.institution || '',
        is_recurring: !!editingEvent.is_recurring,
        recurrence_rule: editingEvent.recurrence_rule || 'monthly',
      });
      setScope('this');
    } else {
      setForm({ ...EMPTY, date: defaultDate || new Date().toISOString().slice(0, 10) });
      setScope('this');
    }
  }, [open, editingEvent]);

  const f = (k, v) => setForm(p => ({ ...p, [k]: v }));

  const submit = () => {
    const cfg = EVENT_TYPE_CONFIG[form.event_type] || EVENT_TYPE_CONFIG.manual;
    const payload = { ...form, amount: Number(form.amount) || 0, color: cfg.color };
    onSave(payload, scope);
  };

  const dateLocked = series && scope !== 'this';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editingEvent ? 'Editar evento' : 'Novo evento'}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          {series && (
            <div className="rounded-xl bg-violet-50 dark:bg-violet-950/30 border border-violet-200 dark:border-violet-900 p-3 space-y-2">
              <p className="text-xs font-semibold">Este evento faz parte de uma série recorrente. O que editar?</p>
              <RadioGroup value={scope} onValueChange={setScope} className="gap-2">
                <label className="flex items-center gap-2 text-sm"><RadioGroupItem value="this" /> Somente esta ocorrência</label>
                <label className="flex items-center gap-2 text-sm"><RadioGroupItem value="future" /> Esta e as próximas</label>
                <label className="flex items-center gap-2 text-sm"><RadioGroupItem value="series" /> Toda a série</label>
              </RadioGroup>
            </div>
          )}

          <div>
            <Label className="mb-1.5 block">Tipo</Label>
            <Select value={form.event_type} onValueChange={v => f('event_type', v)}>
              <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
              <SelectContent>
                {Object.entries(EVENT_TYPE_CONFIG).map(([v, c]) => <SelectItem key={v} value={v}>{c.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="mb-1.5 block">Título *</Label>
            <Input value={form.title} onChange={e => f('title', e.target.value)} className="rounded-xl" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="mb-1.5 block">Data *</Label>
              <Input type="date" value={form.date} onChange={e => f('date', e.target.value)} disabled={dateLocked} className="rounded-xl" />
              {dateLocked && <p className="text-[10px] text-muted-foreground mt-1">Datas só mudam ao editar uma única ocorrência.</p>}
            </div>
            <div>
              <Label className="mb-1.5 block">Hora</Label>
              <Input type="time" value={form.time} onChange={e => f('time', e.target.value)} className="rounded-xl" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="mb-1.5 block">Valor</Label>
              <Input type="number" step="0.01" value={form.amount} onChange={e => f('amount', e.target.value)} className="rounded-xl" />
            </div>
            <div>
              <Label className="mb-1.5 block">Categoria</Label>
              <Select value={form.category} onValueChange={v => f('category', v)}>
                <SelectTrigger className="rounded-xl"><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>
                  {CALENDAR_CATEGORIES.map(c => <SelectItem key={c.value || 'none'} value={c.value}>{c.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <Label className="mb-1.5 block">Conta / Instituição</Label>
            <Input list="cal-accounts" value={form.institution} onChange={e => f('institution', e.target.value)} className="rounded-xl" placeholder="Ex: Nubank" />
            <datalist id="cal-accounts">
              {(bankAccounts || []).map(a => <option key={a.id} value={a.account_name} />)}
            </datalist>
          </div>
          <div>
            <Label className="mb-1.5 block">Observação</Label>
            <Input value={form.description} onChange={e => f('description', e.target.value)} className="rounded-xl" placeholder="Detalhes..." />
          </div>

          {!editingEvent && (
            <>
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input type="checkbox" checked={form.is_recurring} onChange={e => f('is_recurring', e.target.checked)} className="w-4 h-4 rounded" />
                Evento recorrente
              </label>
              {form.is_recurring && (
                <div>
                  <Label className="mb-1.5 block">Repetição</Label>
                  <Select value={form.recurrence_rule} onValueChange={v => f('recurrence_rule', v)}>
                    <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {RECURRENCE_OPTIONS.map(o => (
                        <SelectItem key={o.value} value={o.value} disabled={o.value === 'custom'}>{o.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground mt-1">Serão criadas até 12 ocorrências futuras. Você poderá editar/excluir por ocorrência, por esta-e-próximas ou por toda a série.</p>
                </div>
              )}
            </>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} className="rounded-xl">Cancelar</Button>
          <Button onClick={submit} disabled={saving} className="rounded-xl bg-violet-600 hover:bg-violet-700">
            {saving ? 'Salvando...' : 'Salvar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
