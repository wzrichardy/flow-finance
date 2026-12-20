import React, { useState } from 'react';

const PRESET_COLORS = [
  '#8B5CF6', '#6366F1', '#3B82F6', '#06B6D4',
  '#10B981', '#22C55E', '#F59E0B', '#F97316',
  '#EF4444', '#EC4899', '#64748B', '#1E293B',
];

export default function ColorPicker({ value, onChange }) {
  const [hexInput, setHexInput] = useState(value || '#8B5CF6');
  const [showCustom, setShowCustom] = useState(false);

  const handleHexChange = (v) => {
    setHexInput(v);
    if (/^#[0-9A-Fa-f]{6}$/.test(v)) onChange(v);
  };

  const handlePreset = (color) => {
    setHexInput(color);
    onChange(color);
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-6 gap-2">
        {PRESET_COLORS.map(color => (
          <button
            key={color}
            type="button"
            onClick={() => handlePreset(color)}
            className={`w-9 h-9 rounded-xl transition-transform hover:scale-110 ${value === color ? 'ring-2 ring-offset-2 ring-violet-500' : ''}`}
            style={{ backgroundColor: color }}
            title={color}
          />
        ))}
      </div>

      <button
        type="button"
        onClick={() => setShowCustom(p => !p)}
        className="text-xs text-muted-foreground hover:text-foreground transition-colors"
      >
        {showCustom ? '▲ Ocultar cor personalizada' : '▼ Cor personalizada (HEX)'}
      </button>

      {showCustom && (
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl border border-border shrink-0" style={{ backgroundColor: hexInput }} />
          <input
            type="text"
            value={hexInput}
            onChange={e => handleHexChange(e.target.value)}
            placeholder="#8B5CF6"
            maxLength={7}
            className="flex-1 h-9 rounded-xl border border-input bg-transparent px-3 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
          />
          <input
            type="color"
            value={hexInput.length === 7 ? hexInput : '#8B5CF6'}
            onChange={e => handleHexChange(e.target.value)}
            className="w-9 h-9 rounded-xl border border-input cursor-pointer p-0.5 bg-transparent"
            title="Selecionar cor"
          />
        </div>
      )}
    </div>
  );
}
