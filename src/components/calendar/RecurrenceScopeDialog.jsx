import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { isSeriesEvent, hasFinancialLink } from '@/lib/calendarRecurrence';

export default function RecurrenceScopeDialog({ open, event, onConfirm, onCancel }) {
  const series = event ? isSeriesEvent(event) : false;
  const [scope, setScope] = useState('this');

  useEffect(() => { setScope('this'); }, [event, open]);

  const linked = event ? hasFinancialLink(event) : false;

  const confirm = () => onConfirm(series ? scope : 'this');

  return (
    <Dialog open={open} onOpenChange={o => !o && onCancel()}>
      <DialogContent className="rounded-2xl max-w-md">
        <DialogHeader>
          <DialogTitle>Excluir evento</DialogTitle>
          <DialogDescription>
            {series
              ? 'Este evento faz parte de uma série recorrente. Qual parte excluir?'
              : `Excluir "${event?.title || ''}"? ${linked ? 'O registro financeiro vinculado não será afetado.' : 'Esta ação não cria nem altera transações financeiras.'}`}
          </DialogDescription>
        </DialogHeader>
        {series && (
          <RadioGroup value={scope} onValueChange={setScope} className="gap-2 py-1">
            <label className="flex items-center gap-2 text-sm"><RadioGroupItem value="this" /> Somente esta ocorrência</label>
            <label className="flex items-center gap-2 text-sm"><RadioGroupItem value="future" /> Esta e as próximas</label>
            <label className="flex items-center gap-2 text-sm"><RadioGroupItem value="series" /> Toda a série</label>
          </RadioGroup>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onCancel} className="rounded-xl">Cancelar</Button>
          <Button variant="destructive" onClick={confirm} className="rounded-xl">Excluir</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
