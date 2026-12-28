import { useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShoppingBag,
  Store,
  User,
} from "lucide-react";

import { PageHeader } from "@/components/layout/PageHeader";
import { EmptyState } from "@/components/status/EmptyState";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAuth } from "@/context/AuthContext";
import { useHealthQuery } from "@/services/healthService";
import type { ApiClientError } from "@/types/api";

interface VerificationStatusMeta {
  label: string;
  variant: NonNullable<BadgeProps["variant"]>;
  summary: string;
}

function getVerificationStatusMeta(
  status: string | null | undefined,
): VerificationStatusMeta {
  if (!status || !status.trim()) {
    return {
      label: "Not available",
      variant: "outline",
      summary: "Verification status is currently unavailable.",
    };
  }

  switch (status.trim().toUpperCase()) {
    case "VERIFIED":
      return {
        label: "VERIFIED",
        variant: "success",
        summary: "Your vendor account is verified.",
      };
    case "PENDING":
      return {
        label: "PENDING",
        variant: "warning",
        summary: "Verification is pending administrative review.",
      };
    case "REJECTED":
      return {
        label: "REJECTED",
        variant: "destructive",
        summary: "Verification was rejected by administration.",
      };
    case "SUSPENDED":
      return {
        label: "SUSPENDED",
        variant: "destructive",
        summary: "This vendor account is currently suspended.",
      };
    default:
      return {
        label: "Unknown",
        variant: "outline",
        summary:
          "Unrecognized verification status. This account is not assumed to be verified.",
      };
  }
}

interface PlannedCapability {
  name: string;
  reference: string;
  status: "Planned — Not yet connected";
}

// Verified against docs/AGRISENSE_PROJECT_GUIDE.md Section 15.
const PLANNED_VENDOR_CAPABILITIES: readonly PlannedCapability[] = [
  {
    name: "Product management",
    reference: "Stage 5 (Tasks 5.1–5.2)",
    status: "Planned — Not yet connected",
  },
  {
    name: "Inventory management",
    reference: "Stage 5 (Task 5.6)",
    status: "Planned — Not yet connected",
  },
  {
    name: "Order management",
    reference: "Stage 5 (Tasks 5.8–5.9)",
    status: "Planned — Not yet connected",
  },
  {
    name: "Customer reviews",
    reference: "Stage 5 (Task 5.11)",
    status: "Planned — Not yet connected",
  },
  {
    name: "Buyer messaging",
    reference: "Stage 5 (Task 5.12)",
    status: "Planned — Not yet connected",
  },
  {
    name: "Earnings summary",
    reference: "Stage 7 (Task 7.5)",
    status: "Planned — Not yet connected",
  },
  {
    name: "Licence verification",
    reference: "Stage 8 (Task 8.1)",
    status: "Planned — Not yet connected",
  },
];

export function VendorDashboardPage() {
  const { user, refreshProfile } = useAuth();
  const healthQuery = useHealthQuery();

  const [showPrivateCoords, setShowPrivateCoords] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshFeedback, setRefreshFeedback] = useState<{
    variant: "success" | "destructive";
    title: string;
    message: string;
    requestId?: string;
  } | null>(null);

  const vendorProfile = user?.vendor_profile ?? null;
  const verificationMeta = getVerificationStatusMeta(
    vendorProfile?.verification_status,
  );
  const regulatedFlag = healthQuery.data?.data?.regulated_inputs_enabled;
  const hasBooleanRegulatedFlag = typeof regulatedFlag === "boolean";
  const hasAnyCoord = Boolean(
    vendorProfile &&
      (vendorProfile.latitude !== null || vendorProfile.longitude !== null),
  );

  async function handleRefreshProfile() {
    setRefreshFeedback(null);
    setIsRefreshing(true);
    try {
      await refreshProfile();
      setRefreshFeedback({
        variant: "success",
        title: "Profile Refreshed",
        message: "Your vendor profile details were reloaded from the server.",
      });
    } catch (err) {
      const apiErr = err as ApiClientError | undefined;
      setRefreshFeedback({
        variant: "destructive",
        title: "Refresh Failed",
        message:
          "Unable to refresh your profile right now. Please try again later.",
        requestId:
          typeof apiErr?.requestId === "string" ? apiErr.requestId : undefined,
      });
    } finally {
      setIsRefreshing(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Vendor Dashboard"
        icon={ShoppingBag}
        description={
          user?.full_name
            ? `Welcome back, ${user.full_name}. Review your vendor business profile and platform readiness.`
            : "Review your vendor business profile and platform readiness."
        }
        badges={
          <>
            <Badge variant="secondary">Vendor</Badge>
            <Badge variant={verificationMeta.variant}>
              {verificationMeta.label}
            </Badge>
          </>
        }
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleRefreshProfile}
            disabled={isRefreshing}
          >
            <RefreshCw
              className={`size-3.5 ${isRefreshing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            {isRefreshing ? "Refreshing…" : "Refresh Profile"}
          </Button>
        }
      />

      {refreshFeedback && (
        <Alert variant={refreshFeedback.variant}>
          <div className="flex items-start gap-2.5">
            {refreshFeedback.variant === "success" ? (
              <CheckCircle2
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
            ) : (
              <AlertCircle
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
            )}
            <div className="space-y-1">
              <AlertTitle>{refreshFeedback.title}</AlertTitle>
              <AlertDescription>
                {refreshFeedback.message}
                {refreshFeedback.requestId && (
                  <div className="mt-1 font-mono text-[11px] opacity-80">
                    Request ID: {refreshFeedback.requestId}
                  </div>
                )}
              </AlertDescription>
            </div>
          </div>
        </Alert>
      )}

      {/* Business Profile Summary */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Business Profile Summary</CardTitle>
          <CardDescription>
            Loaded from your authenticated account profile. Profile editing is{" "}
            <span className="font-medium text-foreground">
              Planned — Not yet connected
            </span>
            .
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!vendorProfile ? (
            <EmptyState
              icon={ShoppingBag}
              title="Vendor profile not available"
              description="Your account has the vendor role, but no vendor business profile is linked yet. Try refreshing your profile or contact support."
              action={{
                label: isRefreshing ? "Refreshing…" : "Refresh Profile",
                onClick: handleRefreshProfile,
                variant: "outline",
              }}
            />
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div className="rounded-lg border border-border bg-muted/40 p-3">
                  <div className="text-xs font-medium text-muted-foreground">
                    Business Name
                  </div>
                  <div className="mt-1 text-sm font-semibold text-foreground">
                    {vendorProfile.business_name?.trim() || "Not provided"}
                  </div>
                </div>

                <div className="rounded-lg border border-border bg-muted/40 p-3">
                  <div className="text-xs font-medium text-muted-foreground">
                    Verification Status
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <Badge variant={verificationMeta.variant}>
                      {verificationMeta.label}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {verificationMeta.summary}
                  </p>
                </div>

                <div className="rounded-lg border border-border bg-muted/40 p-3">
                  <div className="text-xs font-medium text-muted-foreground">
                    GST Number
                  </div>
                  <div className="mt-1 text-sm font-semibold text-foreground">
                    {vendorProfile.gst_number?.trim() || "Not provided"}
                  </div>
                </div>

                <div className="rounded-lg border border-border bg-muted/40 p-3">
                  <div className="text-xs font-medium text-muted-foreground">
                    District
                  </div>
                  <div className="mt-1 text-sm font-semibold text-foreground">
                    {vendorProfile.district?.trim() || "Not provided"}
                  </div>
                </div>

                <div className="rounded-lg border border-border bg-muted/40 p-3">
                  <div className="text-xs font-medium text-muted-foreground">
                    State
                  </div>
                  <div className="mt-1 text-sm font-semibold text-foreground">
                    {vendorProfile.state?.trim() || "Not provided"}
                  </div>
                </div>
              </div>

              {/* Decision D2: Collapsed-by-default Private — Owner Only coordinates */}
              <div className="rounded-lg border border-border bg-muted/20">
                <button
                  type="button"
                  aria-expanded={showPrivateCoords}
                  aria-controls="private-vendor-gps-panel"
                  onClick={() => setShowPrivateCoords((prev) => !prev)}
                  className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm font-semibold text-foreground hover:bg-muted/40"
                >
                  <span className="flex items-center gap-2">
                    <Lock className="size-4 text-primary" aria-hidden="true" />
                    Private — Owner Only
                  </span>
                  {showPrivateCoords ? (
                    <ChevronDown
                      className="size-4 text-muted-foreground"
                      aria-hidden="true"
                    />
                  ) : (
                    <ChevronRight
                      className="size-4 text-muted-foreground"
                      aria-hidden="true"
                    />
                  )}
                </button>

                {showPrivateCoords && (
                  <div
                    id="private-vendor-gps-panel"
                    className="border-t border-border px-4 py-3 text-sm"
                  >
                    <p className="mb-2 text-xs text-muted-foreground">
                      Exact business GPS coordinates are private and are never
                      shown on public marketplace pages or shared links.
                    </p>
                    {hasAnyCoord ? (
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <span className="text-xs text-muted-foreground">
                            Latitude:{" "}
                          </span>
                          <span className="font-mono font-medium">
                            {vendorProfile.latitude ?? "Not provided"}
                          </span>
                        </div>
                        <div>
                          <span className="text-xs text-muted-foreground">
                            Longitude:{" "}
                          </span>
                          <span className="font-mono font-medium">
                            {vendorProfile.longitude ?? "Not provided"}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="text-muted-foreground">Not provided</div>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Regulated Inputs Safety Notice */}
      <Alert variant="warning">
        <div className="flex items-start gap-2.5">
          <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <div className="space-y-2">
            <AlertTitle>Regulated Inputs Safety Notice</AlertTitle>
            <AlertDescription className="space-y-2">
              <p>
                Seeds, fertilizers, and pesticides are not enabled for live sale
                until required licence verification and administrative approval
                workflows are implemented.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium">
                  Regulated inputs flag:
                </span>
                {healthQuery.isLoading ? (
                  <>
                    <Skeleton className="inline-block h-5 w-28 align-middle" />
                    <span className="sr-only">Checking status…</span>
                  </>
                ) : healthQuery.isError || !hasBooleanRegulatedFlag ? (
                  <Badge variant="outline">Status unavailable</Badge>
                ) : (
                  <Badge variant={regulatedFlag ? "warning" : "secondary"}>
                    {regulatedFlag ? "Enabled" : "Disabled (Gated)"}
                  </Badge>
                )}
              </div>
            </AlertDescription>
          </div>
        </div>
      </Alert>

      {/* Planned Vendor Capabilities (Decision D3: zero demo data or fake metrics) */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Planned Vendor Capabilities</CardTitle>
          <CardDescription>
            Live marketplace, inventory, order, and verification workflows are
            not connected yet. No demo records or estimated metrics are shown.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Capability</TableHead>
                <TableHead>Planned Stage</TableHead>
                <TableHead>Current Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {PLANNED_VENDOR_CAPABILITIES.map((capability) => (
                <TableRow key={capability.name}>
                  <TableCell className="font-medium">
                    {capability.name}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {capability.reference}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">{capability.status}</Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Quick Navigation */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Quick Navigation</CardTitle>
          <CardDescription>
            Jump to available AgriSense pages.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Button asChild variant="default" size="sm">
            <Link to="/marketplace">
              <Store className="size-4" aria-hidden="true" />
              Browse Marketplace
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link to="/profile">
              <User className="size-4" aria-hidden="true" />
              View My Profile
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
