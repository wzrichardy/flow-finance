import React, { useEffect, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';

export default function ItemFormDialog({ open, onOpenChange, editingItem, lists, activeList, saving, onSave }) {
  const [form, setForm] = useState({ name: '', estimated_price: '', note: '', wishlist_id: '', is_purchased: false, actual_paid: '' });

  useEffect(() => {
    if (!open) return;
    if (editingItem) {
      setForm({
        name: editingItem.name || '',
        estimated_price: String(editingItem.estimated_price ?? ''),
        note: editingItem.note || '',
        wishlist_id: editingItem.wishlist_id || '',
        is_purchased: !!editingItem.is_purchased,
        actual_paid: String(editingItem.actual_paid ?? ''),
      });
    } else {
      setForm({ name: '', estimated_price: '', note: '', wishlist_id: activeList || '', is_purchased: false, actual_paid: '' });
    }
  }, [open, editingItem, activeList]);

  const f = (k, v) => setForm(p => ({ ...p, [k]: v }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl max-w-md">
        <DialogHeader>
          <DialogTitle>{editingItem ? 'Editar item' : 'Novo item'}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div>
            <Label className="mb-1.5 block">Nome *</Label>
            <Input value={form.name} onChange={e => f('name', e.target.value)} className="rounded-xl" autoFocus />
          </div>
          <div>
            <Label className="mb-1.5 block">Lista</Label>
            <Select value={form.wishlist_id} onValueChange={v => f('wishlist_id', v)}>
              <SelectTrigger className="rounded-xl"><SelectValue placeholder="Selecione a lista" /></SelectTrigger>
              <SelectContent>
                {(lists || []).map(l => <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="mb-1.5 block">Preço estimado (R$)</Label>
            <Input type="number" step="0.01" value={form.estimated_price} onChange={e => f('estimated_price', e.target.value)} className="rounded-xl" />
          </div>
          <div>
            <Label className="mb-1.5 block">Observação</Label>
            <Input value={form.note} onChange={e => f('note', e.target.value)} className="rounded-xl" />
          </div>
          <div className="flex items-center justify-between rounded-xl border border-border p-3">
            <div>
              <p className="text-sm font-medium">Comprado</p>
              <p className="text-xs text-muted-foreground">Marcar como já adquirido</p>
            </div>
            <Switch checked={form.is_purchased} onCheckedChange={v => f('is_purchased', v)} />
          </div>
          {form.is_purchased && (
            <div>
              <Label className="mb-1.5 block">Valor realmente pago (R$)</Label>
              <Input type="number" step="0.01" value={form.actual_paid} onChange={e => f('actual_paid', e.target.value)} className="rounded-xl" />
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} className="rounded-xl">Cancelar</Button>
          <Button onClick={() => onSave(form)} disabled={saving} className="rounded-xl bg-violet-600 hover:bg-violet-700">
            {saving ? 'Salvando...' : 'Salvar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
