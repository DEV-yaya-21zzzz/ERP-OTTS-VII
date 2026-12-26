import type { ReactNode } from "react";
import { ResponsiveContainer } from "recharts";

export interface ChartContainerProps {
  children: ReactNode;
  height?: number;
  className?: string;
}

/**
 * Responsive Recharts wrapper sized cleanly for dashboard analytics cards.
 */
export function ChartContainer({
  children,
  height = 260,
  className = "",
}: ChartContainerProps) {
  return (
    <div dir="ltr" className={`w-full ${className}`} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        {children}
      </ResponsiveContainer>
    </div>
  );
}

interface TooltipPayloadItem {
  name?: string;
  value?: number | string;
  color?: string;
  dataKey?: string;
}

export interface ChartTooltipProps {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string;
  valueFormatter?: (value: number, name?: string) => string;
}

/**
 * Semantic RTL-friendly popover tooltip for Recharts graphs.
 */
export function ChartTooltip({
  active,
  payload,
  label,
  valueFormatter,
}: ChartTooltipProps) {
  if (!active || !payload?.length) return null;

  return (
    <div
      dir="rtl"
      className="min-w-[160px] rounded-[var(--radius-control)] border border-border bg-popover px-3.5 py-2.5 text-xs text-popover-foreground shadow-md"
    >
      {label ? (
        <p className="mb-1.5 border-b border-border pb-1 font-semibold text-foreground">
          {label}
        </p>
      ) : null}
      <div className="space-y-1.5">
        {payload.map((entry, idx) => {
          const numeric = Number(entry.value) || 0;
          const display = valueFormatter
            ? valueFormatter(numeric, entry.name)
            : String(entry.value ?? "");
          return (
            <div
              key={entry.dataKey ?? idx}
              className="flex items-center justify-between gap-4"
            >
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <span
                  className="inline-block size-2 rounded-full"
                  style={{ backgroundColor: entry.color || "var(--chart-primary)" }}
                />
                {entry.name}
              </span>
              <span className="num-tabular font-semibold text-foreground">
                {display}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
