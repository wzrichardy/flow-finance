import React from 'react';
import { motion } from 'framer-motion';
import { Sparkles, TrendingUp, Gauge } from 'lucide-react';

/**
 * Explainable recommendation card.
 * rec = { id, title, reason, supportingData, expectedImpact, confidence }
 */
export default function RecommendationCard({ rec, onAsk, index = 0 }) {
  if (!rec) return null;
  const conf = Math.round((rec.confidence || 0) * 100);
  const confColor = conf >= 85 ? 'text-emerald-600' : conf >= 70 ? 'text-amber-600' : 'text-muted-foreground';

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.06 }}
      className="bg-card border border-border rounded-2xl p-4"
    >
      <div className="flex items-start gap-2 mb-2">
        <div className="w-8 h-8 rounded-xl bg-violet-100 dark:bg-violet-950/40 flex items-center justify-center shrink-0">
          <Sparkles className="h-4 w-4 text-violet-600" />
        </div>
        <p className="text-sm font-semibold flex-1">{rec.title}</p>
      </div>

      <div className="space-y-2 text-xs">
        <p className="text-foreground/90">
          <span className="font-medium text-muted-foreground">Por quê: </span>{rec.reason}
        </p>
        <p className="text-foreground/90">
          <span className="font-medium text-muted-foreground">Impacto esperado: </span>{rec.expectedImpact}
        </p>
        {rec.risks && (
          <p className="text-foreground/90">
            <span className="font-medium text-muted-foreground">Possíveis riscos: </span>{rec.risks}
          </p>
        )}
        <div className="flex items-center justify-between pt-1 border-t border-border">
          <span className={`flex items-center gap-1 ${confColor}`}>
            <Gauge className="h-3 w-3" /> Confiança {conf}%
          </span>
          {onAsk && (
            <button
              onClick={() => onAsk(rec)}
              className="flex items-center gap-1 text-violet-600 hover:text-violet-700 font-medium"
            >
              <TrendingUp className="h-3 w-3" /> Detalhar
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
}
