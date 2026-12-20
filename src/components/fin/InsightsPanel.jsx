import React from 'react';
import { motion } from 'framer-motion';
import { Lightbulb } from 'lucide-react';

/**
 * Proactive insights panel — surfaces real, computed insights from Fin.
 * Each insight = { id, severity, icon, title, message }
 */
export default function InsightsPanel({ insights = [] }) {
  if (!insights.length) return null;

  const styles = {
    high:   'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/50 text-rose-700 dark:text-rose-300',
    medium: 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/50 text-amber-700 dark:text-amber-300',
    info:   'bg-violet-50 dark:bg-violet-950/30 border-violet-200 dark:border-violet-800/50 text-violet-700 dark:text-violet-300',
  };

  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
        <Lightbulb className="h-3.5 w-3.5 text-violet-500" /> Insights do Fin
      </p>
      <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
        {insights.map((ins, i) => (
          <motion.div
            key={ins.id}
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.05 }}
            className={`shrink-0 w-64 rounded-2xl border p-3 ${styles[ins.severity] || styles.info}`}
          >
            <div className="flex items-center gap-1.5 mb-1">
              <span className="text-base">{ins.icon}</span>
              <p className="text-xs font-semibold leading-tight">{ins.title}</p>
            </div>
            <p className="text-[11px] leading-snug opacity-90">{ins.message}</p>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
