import React, { useState, useRef, useEffect } from 'react';
import { Calendar } from '@/components/ui/calendar';
import { Button } from '@/components/ui/button';
import { CalendarIcon } from 'lucide-react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { cn } from '@/lib/utils';

export function CalendarPicker({ value, onChange, placeholder = 'Selecione uma data', className }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const selected = value ? new Date(value) : undefined;

  return (
    <div className={cn('relative', className)} ref={ref}>
      <Button
        type="button"
        variant="outline"
        className={cn('w-full justify-start text-left font-normal rounded-xl', !value && 'text-muted-foreground')}
        onClick={() => setOpen(o => !o)}
      >
        <CalendarIcon className="mr-2 h-4 w-4" />
        {selected ? format(selected, 'dd/MM/yyyy', { locale: ptBR }) : placeholder}
      </Button>
      {open && (
        <div className="absolute top-full left-0 mt-1 z-50 bg-popover border border-border rounded-2xl shadow-lg">
          <Calendar
            mode="single"
            selected={selected}
            onSelect={(date) => { onChange(date ? date.toISOString() : ''); setOpen(false); }}
            locale={ptBR}
            initialFocus
          />
        </div>
      )}
    </div>
  );
}
