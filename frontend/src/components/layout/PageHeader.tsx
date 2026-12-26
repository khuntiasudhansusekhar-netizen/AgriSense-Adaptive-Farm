import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, type LucideIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface PageHeaderProps {
  title: string;
  description?: ReactNode;
  icon?: LucideIcon;
  badges?: ReactNode;
  actions?: ReactNode;
  backLink?: {
    to: string;
    label: string;
  };
  className?: string;
}

/** Reusable mobile-first page header shared across AgriSense views. */
export function PageHeader({
  title,
  description,
  icon: Icon,
  badges,
  actions,
  backLink,
  className,
}: PageHeaderProps) {
  return (
    <div className={cn("space-y-3", className)}>
      {backLink && (
        <Button asChild variant="ghost" size="sm" className="-ml-2 w-fit">
          <Link to={backLink.to}>
            <ArrowLeft className="size-4" aria-hidden="true" />
            {backLink.label}
          </Link>
        </Button>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          {Icon && (
            <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Icon className="size-5" aria-hidden="true" />
            </div>
          )}
          <div className="min-w-0 space-y-1">
            <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              {title}
            </h1>
            {description && (
              <p className="text-sm text-muted-foreground">{description}</p>
            )}
            {badges && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {badges}
              </div>
            )}
          </div>
        </div>

        {actions && (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {actions}
          </div>
        )}
      </div>
    </div>
  );
}
