import { useState, type ReactNode } from "react";
import { NavLink, Link } from "react-router-dom";
import { Home, Menu, Sprout, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PLATFORM_MODULES } from "@/config/modules";
import { cn } from "@/lib/utils";

interface AppShellProps {
  children: ReactNode;
}

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    "flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
    isActive
      ? "bg-primary text-primary-foreground shadow-xs"
      : "text-foreground/80 hover:bg-secondary hover:text-foreground",
  );

function NavItems({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav aria-label="Primary navigation" className="flex flex-col gap-1">
      <NavLink to="/" end className={navLinkClass} onClick={onNavigate}>
        <Home className="size-4 shrink-0" aria-hidden="true" />
        <span>Overview</span>
      </NavLink>

      <div className="mt-4 px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        Planned Modules
      </div>
      {PLATFORM_MODULES.map((mod) => {
        const Icon = mod.icon;
        return (
          <NavLink
            key={mod.id}
            to={mod.path}
            className={navLinkClass}
            onClick={onNavigate}
          >
            <Icon className="size-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{mod.shortTitle}</span>
          </NavLink>
        );
      })}
    </nav>
  );
}

/** Mobile-first application shell with hamburger drawer and desktop sidebar. */
export function AppShell({ children }: AppShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="lg:hidden shrink-0"
              aria-label={drawerOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen((prev) => !prev)}
            >
              {drawerOpen ? <X className="size-5" /> : <Menu className="size-5" />}
            </Button>

            <Link to="/" className="flex min-w-0 items-center gap-2.5">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
                <Sprout className="size-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-bold leading-tight text-foreground sm:text-base">
                  AgriSense
                </div>
                <div className="truncate text-[11px] font-medium text-muted-foreground">
                  Adaptive Farm
                </div>
              </div>
            </Link>
          </div>

          <Badge variant="warning" className="shrink-0 whitespace-nowrap">
            Foundation v0.1
          </Badge>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true">
          <button
            type="button"
            aria-label="Close navigation overlay"
            className="fixed inset-0 bg-black/40"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col border-r border-border bg-card p-4 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
                  <Sprout className="size-4" aria-hidden="true" />
                </div>
                <span className="text-sm font-bold">AgriSense Menu</span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Close navigation menu"
                onClick={() => setDrawerOpen(false)}
              >
                <X className="size-4" />
              </Button>
            </div>
            <div className="flex-1 overflow-y-auto">
              <NavItems onNavigate={() => setDrawerOpen(false)} />
            </div>
          </aside>
        </div>
      )}

      {/* Body with Desktop Sidebar */}
      <div className="mx-auto flex w-full max-w-7xl flex-1 gap-6 px-4 py-6 sm:px-6">
        <aside className="hidden w-60 shrink-0 lg:block">
          <div className="sticky top-22 rounded-xl border border-border bg-card p-3 shadow-xs">
            <NavItems />
          </div>
        </aside>

        <main className="min-w-0 flex-1">{children}</main>
      </div>

      {/* Footer */}
      <footer className="mt-auto border-t border-border bg-card">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>AgriSense Adaptive Farm — Smart Farm &amp; e-AgriMarket (Foundation)</span>
          <span>Task 2.5 Frontend Shell • INR (₹) • Simulator-First Safety Mode</span>
        </div>
      </footer>
    </div>
  );
}
