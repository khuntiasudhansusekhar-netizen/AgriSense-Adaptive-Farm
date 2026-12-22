import {
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Server,
  ShieldAlert,
  WifiOff,
} from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatISTDateTime } from "@/lib/format";
import { API_BASE_URL } from "@/services/apiClient";
import { useHealthQuery } from "@/services/healthService";

interface SafetyFlagRowProps {
  label: string;
  active: boolean;
  activeLabel: string;
  inactiveLabel: string;
  activeVariant: "warning" | "destructive" | "success";
  inactiveVariant: "secondary" | "success" | "warning";
}

function SafetyFlagRow({
  label,
  active,
  activeLabel,
  inactiveLabel,
  activeVariant,
  inactiveVariant,
}: SafetyFlagRowProps) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background/70 px-3 py-2.5">
      <span className="text-xs font-medium text-foreground sm:text-sm">{label}</span>
      <Badge variant={active ? activeVariant : inactiveVariant} className="shrink-0">
        {active ? activeLabel : inactiveLabel}
      </Badge>
    </div>
  );
}

/** Displays real-time connection and safety flags from GET /api/v1/health. */
export function BackendStatusCard() {
  const { data: result, error, isLoading, isFetching, refetch } = useHealthQuery();

  return (
    <Card aria-label="Backend connection status">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2">
            <Server className="size-4 text-primary" aria-hidden="true" />
            <span>Backend Connection &amp; Safety Status</span>
          </CardTitle>
          <CardDescription className="break-all">
            Endpoint: <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{API_BASE_URL}/health</code>
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isLoading ? (
            <Badge variant="secondary">Checking…</Badge>
          ) : error ? (
            <Badge variant="destructive">
              <WifiOff className="size-3" aria-hidden="true" />
              Backend Offline
            </Badge>
          ) : (
            <Badge variant="success">
              <CheckCircle2 className="size-3" aria-hidden="true" />
              Connected
            </Badge>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void refetch()}
            disabled={isFetching}
          >
            <RefreshCw
              className={`size-3.5 ${isFetching ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            {isFetching ? "Refreshing…" : "Refresh"}
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {isLoading && (
          <div className="space-y-3" aria-busy="true" aria-label="Loading backend status">
            <p className="text-xs text-muted-foreground">Checking FastAPI backend connection…</p>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
            <Skeleton className="h-10 w-full" />
          </div>
        )}

        {!isLoading && error && (
          <Alert variant="destructive" className="space-y-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <div className="min-w-0 flex-1 space-y-1">
                <AlertTitle>Unable to reach backend ({error.code})</AlertTitle>
                <AlertDescription>{error.message}</AlertDescription>
                {error.requestId && (
                  <p className="break-all text-xs opacity-85">
                    Request ID: <code>{error.requestId}</code>
                  </p>
                )}
              </div>
            </div>
            <div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="bg-card"
                onClick={() => void refetch()}
              >
                <RefreshCw className="size-3.5" aria-hidden="true" />
                Retry Connection
              </Button>
            </div>
          </Alert>
        )}

        {!isLoading && !error && result && (
          <>
            <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-lg border border-border bg-secondary/40 p-3">
                <dt className="text-xs font-medium text-muted-foreground">Service</dt>
                <dd className="mt-0.5 truncate text-sm font-semibold text-foreground">
                  {result.data.service}
                </dd>
              </div>
              <div className="rounded-lg border border-border bg-secondary/40 p-3">
                <dt className="text-xs font-medium text-muted-foreground">Version</dt>
                <dd className="mt-0.5 text-sm font-semibold text-foreground">
                  v{result.data.version}
                </dd>
              </div>
              <div className="rounded-lg border border-border bg-secondary/40 p-3">
                <dt className="text-xs font-medium text-muted-foreground">Environment</dt>
                <dd className="mt-0.5 text-sm font-semibold capitalize text-foreground">
                  {result.data.environment}
                </dd>
              </div>
              <div className="rounded-lg border border-border bg-secondary/40 p-3">
                <dt className="text-xs font-medium text-muted-foreground">Currency</dt>
                <dd className="mt-0.5 text-sm font-semibold text-foreground">
                  {result.data.default_currency} (₹)
                </dd>
              </div>
            </dl>

            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <ShieldAlert className="size-3.5 text-amber-700" aria-hidden="true" />
                <span>Safety &amp; Operating Flags</span>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <SafetyFlagRow
                  label="IoT Simulator Mode"
                  active={result.data.iot_simulator_mode}
                  activeLabel="SIMULATED (ON)"
                  inactiveLabel="HARDWARE MODE"
                  activeVariant="warning"
                  inactiveVariant="success"
                />
                <SafetyFlagRow
                  label="Physical Pump Automation"
                  active={result.data.physical_pump_automation_enabled}
                  activeLabel="ENABLED"
                  inactiveLabel="DISABLED"
                  activeVariant="destructive"
                  inactiveVariant="success"
                />
                <SafetyFlagRow
                  label="Automatic Irrigation"
                  active={result.data.auto_irrigation_enabled}
                  activeLabel="ENABLED"
                  inactiveLabel="DISABLED"
                  activeVariant="warning"
                  inactiveVariant="secondary"
                />
                <SafetyFlagRow
                  label="Regulated Inputs (Seeds/Fertilizers)"
                  active={result.data.regulated_inputs_enabled}
                  activeLabel="ENABLED"
                  inactiveLabel="GATED (DISABLED)"
                  activeVariant="warning"
                  inactiveVariant="secondary"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1 border-t border-border pt-3 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
              <span>Last checked: {formatISTDateTime(result.data.timestamp_utc)}</span>
              {result.requestId && (
                <span className="break-all">
                  Request ID: <code className="rounded bg-muted px-1 py-0.5">{result.requestId}</code>
                </span>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
