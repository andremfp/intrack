"use client";

import { IconInfoCircle } from "@tabler/icons-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

/** A breakdown of one row; its percentage is taken over the card total. */
export interface MetricCardSubItem {
  key: string;
  label: string;
  count: number;
  /** Explains how the sub-item is counted; shown on hover. */
  tooltip?: string;
}

interface MetricCardProps<T extends { count: number }> {
  title: string;
  data: T[];
  getKey: (item: T) => string;
  getLabel: (key: string) => string;
  /** Small muted text shown next to a row label. */
  getHint?: (key: string) => string | undefined;
  /**
   * Indented rows shown under a row. They are a subset of that row, so they
   * are not added to the card total.
   */
  getSubItems?: (key: string) => MetricCardSubItem[];
}

export function MetricCard<T extends { count: number }>({
  title,
  data,
  getKey,
  getLabel,
  getHint,
  getSubItems,
}: MetricCardProps<T>) {
  const validData = data.filter((item) => item.count > 0);
  const total = validData.reduce((sum, item) => sum + item.count, 0);

  if (validData.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base sm:text-lg font-semibold">
            {title}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-center justify-center text-center">
            <p className="text-sm text-muted-foreground">
              Sem dados disponíveis
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  const toPercentage = (count: number) =>
    total > 0 ? ((count / total) * 100).toFixed(1) : 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base sm:text-lg font-semibold">
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-2.5">
          {validData.map((item) => {
            const key = getKey(item);
            const percentage = toPercentage(item.count);
            const hint = getHint?.(key);
            const subItems = (getSubItems?.(key) ?? []).filter(
              (sub) => sub.count > 0
            );
            return (
              <div key={key} className="space-y-1.5">
                <div className="flex justify-between items-center">
                  <span className="text-sm font-medium">
                    {getLabel(key)}
                    {hint && (
                      <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                        {hint}
                      </span>
                    )}
                  </span>
                  <span className="text-sm font-semibold">{item.count}</span>
                </div>
                <div className="relative h-2 bg-muted rounded-full overflow-hidden">
                  <div
                    className="h-full bg-primary rounded-full transition-all"
                    style={{ width: `${percentage}%` }}
                  />
                </div>
                <span className="text-xs text-muted-foreground">
                  {percentage}%
                </span>
                {subItems.map((sub) => {
                  const subPercentage = toPercentage(sub.count);
                  return (
                    <div
                      key={sub.key}
                      className="ml-4 space-y-1 border-l pl-3"
                    >
                      <div className="flex justify-between items-center">
                        <span className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
                          {sub.label}
                          {sub.tooltip && (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <button
                                  type="button"
                                  aria-label="Mais informação"
                                  className="text-muted-foreground hover:text-foreground cursor-help"
                                >
                                  <IconInfoCircle className="size-3.5" />
                                </button>
                              </TooltipTrigger>
                              <TooltipContent
                                side="top"
                                className="max-w-[260px]"
                              >
                                {sub.tooltip}
                              </TooltipContent>
                            </Tooltip>
                          )}
                        </span>
                        <span className="text-xs font-semibold">
                          {sub.count}
                        </span>
                      </div>
                      <div className="relative h-1 bg-muted rounded-full overflow-hidden">
                        <div
                          className="h-full bg-primary/60 rounded-full transition-all"
                          style={{ width: `${subPercentage}%` }}
                        />
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {subPercentage}%
                      </span>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
