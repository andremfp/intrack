import type { ReactNode } from "react";
import { IconInfoCircle } from "@tabler/icons-react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/utils/utils";

interface InfoTooltipProps {
  /**
   * Explanation text shown on hover/focus; also used as the accessible name.
   * Line breaks are kept, so "• " lines render as a bullet list.
   */
  children: string;
  className?: string;
  side?: "top" | "right" | "bottom" | "left";
}

/**
 * Small "i" icon that explains where a number comes from.
 * Keyboard focusable so the explanation is reachable without a mouse.
 */
export function InfoTooltip({
  children,
  className,
  side = "top",
}: InfoTooltipProps): ReactNode {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={children}
          // Stop clicks from toggling a parent (e.g. collapsible triggers).
          onClick={(e) => e.stopPropagation()}
          className={cn(
            "inline-flex shrink-0 items-center text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-full cursor-help",
            className
          )}
        >
          <IconInfoCircle className="h-4 w-4" aria-hidden />
        </button>
      </TooltipTrigger>
      <TooltipContent side={side} className="max-w-xs whitespace-pre-line text-xs leading-relaxed">
        {children}
      </TooltipContent>
    </Tooltip>
  );
}
