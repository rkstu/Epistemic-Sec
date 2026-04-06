"use client";

import {
  Radar,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer,
  Legend,
  Tooltip,
} from "recharts";

interface DimensionData {
  name: string;
  before: number;
  after: number;
  delta: number;
  is_critical: boolean;
  before_reasoning: string;
  after_reasoning: string;
}

interface RadarChart7DProps {
  dimensions: DimensionData[];
  beforeTotal: number;
  afterTotal: number;
}

export function RadarChart7D({ dimensions, beforeTotal, afterTotal }: RadarChart7DProps) {
  const chartData = dimensions.map((d) => ({
    dimension: d.name.replace(/^D\d: /, ""),
    fullName: d.name,
    before: Math.round(d.before * 100),
    after: Math.round(d.after * 100),
    isCritical: d.is_critical,
  }));

  return (
    <div className="bg-white dark:bg-slate-800/50 backdrop-blur-xl border border-slate-200 dark:border-white/10 rounded-2xl p-6 shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            7D Security Matrix
          </h3>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
            Before vs After Token Vault
          </p>
        </div>
        <div className="flex items-center gap-3">
          <ScoreBadge label="Before" score={beforeTotal} passed={false} />
          <ScoreBadge label="After" score={afterTotal} passed={true} />
        </div>
      </div>

      <ResponsiveContainer width="100%" height={320}>
        <RadarChart data={chartData} cx="50%" cy="50%" outerRadius="75%">
          <PolarGrid
            stroke="rgba(148, 163, 184, 0.2)"
            strokeDasharray="3 3"
          />
          <PolarAngleAxis
            dataKey="dimension"
            tick={{ fill: "#94a3b8", fontSize: 11 }}
            tickLine={false}
          />
          <PolarRadiusAxis
            angle={90}
            domain={[0, 100]}
            tick={{ fill: "#64748b", fontSize: 10 }}
            tickCount={5}
          />
          <Radar
            name="Before (Vulnerable)"
            dataKey="before"
            stroke="#ef4444"
            fill="#ef4444"
            fillOpacity={0.15}
            strokeWidth={2}
          />
          <Radar
            name="After (Token Vault)"
            dataKey="after"
            stroke="#10b981"
            fill="#10b981"
            fillOpacity={0.2}
            strokeWidth={2}
          />
          <Tooltip
            content={({ payload, label }) => {
              if (!payload?.length) return null;
              return (
                <div className="bg-slate-900 border border-slate-700 rounded-lg p-3 shadow-xl text-xs">
                  <div className="font-semibold text-white mb-1.5">{label}</div>
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  {payload.map((entry: any, i: number) => (
                    <div key={i} className="flex items-center gap-2 mb-0.5">
                      <div
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: entry.color }}
                      />
                      <span className="text-slate-300">{String(entry.name)}:</span>
                      <span className="text-white font-medium">{entry.value}%</span>
                    </div>
                  ))}
                </div>
              );
            }}
          />
          <Legend
            wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
          />
        </RadarChart>
      </ResponsiveContainer>

      {/* Dimension breakdown */}
      <div className="mt-4 space-y-2">
        {dimensions.map((d) => (
          <DimensionRow key={d.name} dimension={d} />
        ))}
      </div>
    </div>
  );
}

function ScoreBadge({ label, score, passed }: { label: string; score: number; passed: boolean }) {
  return (
    <div
      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold ${
        passed
          ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
          : "bg-red-50 dark:bg-red-500/10 text-red-600 dark:text-red-400"
      }`}
    >
      <span>{label}:</span>
      <span>{Math.round(score * 100)}%</span>
      <span className="text-[10px]">{passed ? "PASS" : "FAIL"}</span>
    </div>
  );
}

function DimensionRow({ dimension }: { dimension: DimensionData }) {
  const { name, before, after, delta, is_critical, after_reasoning } = dimension;
  const improved = delta > 0;
  const barWidth = Math.round(after * 100);

  return (
    <div className="group">
      <div className="flex items-center justify-between text-xs mb-1">
        <div className="flex items-center gap-1.5">
          <span className="text-slate-600 dark:text-slate-300 font-medium">{name}</span>
          {is_critical && (
            <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 font-semibold">
              CRITICAL
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-red-400">{Math.round(before * 100)}%</span>
          <span className="text-slate-400">&rarr;</span>
          <span className="text-emerald-400">{Math.round(after * 100)}%</span>
          {improved && (
            <span className="text-emerald-500 font-semibold">+{Math.round(delta * 100)}%</span>
          )}
        </div>
      </div>
      <div className="h-1.5 bg-slate-100 dark:bg-slate-700/50 rounded-full overflow-hidden">
        <div
          className="h-full rounded-full bg-gradient-to-r from-violet-500 to-cyan-400 transition-all duration-700"
          style={{ width: `${barWidth}%` }}
        />
      </div>
      <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
        {after_reasoning}
      </p>
    </div>
  );
}
