import React from 'react';
import { motion } from 'framer-motion';

export default function StatCard({ label, value, icon: Icon, trend, trendLabel, color = 'violet', delay = 0 }) {
  const colorMap = {
    violet: 'from-violet-500 to-indigo-600',
    green: 'from-emerald-500 to-green-600',
    red: 'from-rose-500 to-red-600',
    blue: 'from-blue-500 to-cyan-600',
    orange: 'from-orange-500 to-amber-600',
    purple: 'from-purple-500 to-fuchsia-600',
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay }}
      className="bg-card border border-border rounded-2xl p-5 hover:shadow-lg transition-shadow"
    >
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{label}</p>
          <p className="text-2xl font-bold font-heading mt-1 tracking-tight">{value}</p>
          {trendLabel && (
            <div className="flex items-center gap-1 mt-2">
              <span className={`text-xs font-medium ${trend >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                {trend >= 0 ? '↑' : '↓'} {Math.abs(trend)}%
              </span>
              <span className="text-[10px] text-muted-foreground">{trendLabel}</span>
            </div>
          )}
        </div>
        {Icon && (
          <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${colorMap[color]} flex items-center justify-center shadow-lg`}>
            <Icon className="h-5 w-5 text-white" />
          </div>
        )}
      </div>
    </motion.div>
  );
}
