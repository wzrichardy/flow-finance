import React from 'react';
import { Pencil, Trash2 } from 'lucide-react';

export default function FolderPill({ folder, active, onSelect, onEdit, onDelete }) {
  return (
    <div className={`flex items-center rounded-xl whitespace-nowrap shrink-0 ${active ? 'bg-violet-600 text-white' : 'bg-card border border-border text-muted-foreground'}`}>
      <button onClick={onSelect} className="pl-4 pr-1 py-2 text-sm font-medium">{folder.name}</button>
      <button onClick={onEdit} className={`px-1.5 py-2 ${active ? 'text-white/80 hover:text-white' : 'text-muted-foreground/70 hover:text-foreground'}`} title="Renomear lista" aria-label={`Renomear ${folder.name}`}>
        <Pencil className="h-3 w-3" />
      </button>
      <button onClick={onDelete} className={`px-2 py-2 rounded-r-xl ${active ? 'text-white/80 hover:text-white' : 'text-muted-foreground/70 hover:text-rose-500'}`} title="Excluir lista" aria-label={`Excluir ${folder.name}`}>
        <Trash2 className="h-3 w-3" />
      </button>
    </div>
  );
}
