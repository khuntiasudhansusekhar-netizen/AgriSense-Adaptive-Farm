import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Droplets,
  Plus,
  RefreshCw,
  Store,
  Tractor,
} from "lucide-react";

import { FarmFormCard } from "@/components/farms/FarmFormCard";
import { PageHeader } from "@/components/layout/PageHeader";
import { EmptyState } from "@/components/status/EmptyState";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAuth } from "@/context/AuthContext";
import { sumDisplayedFarmArea } from "@/lib/farmValidation";
import {
  useArchiveFarmMutation,
  useCreateFarmMutation,
  useFarmsQuery,
  useUpdateFarmMutation,
} from "@/services/farmService";
import type { ApiClientError } from "@/types/api";
import type {
  FarmCreateRequest,
  FarmResponse,
  FarmUpdateRequest,
} from "@/types/farm";

const PAGE_SIZE = 20;

const PLANNED_LINKS = [
  {
    to: "/smart-farm",
    title: "Smart Farm Monitoring",
    description: "Sensor telemetry and device status.",
    icon: Activity,
  },
  {
    to: "/irrigation",
    title: "Irrigation Management",
    description: "Safety-guarded pump controls and acknowledgements.",
    icon: Droplets,
  },
  {
    to: "/marketplace",
    title: "e-AgriMarket",
    description: "Agricultural produce, tools, and supplies in INR (₹).",
    icon: Store,
  },
] as const;

export function FarmerDashboardPage() {
  const { user } = useAuth();
  const userId = user?.id;

  const [page, setPage] = useState(1);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingFarm, setEditingFarm] = useState<FarmResponse | null>(null);
  const [confirmArchiveFarm, setConfirmArchiveFarm] = useState<FarmResponse | null>(null);
  const [feedback, setFeedback] = useState<{
    variant: "success" | "destructive";
    title: string;
    message: string;
    requestId?: string;
  } | null>(null);

  const farmsQuery = useFarmsQuery(userId, page, PAGE_SIZE, includeArchived);
  const createMutation = useCreateFarmMutation(userId ?? "");
  const updateMutation = useUpdateFarmMutation(userId ?? "");
  const archiveMutation = useArchiveFarmMutation(userId ?? "");

  const farms = farmsQuery.data?.items ?? [];
  const total = farmsQuery.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const displayedArea = sumDisplayedFarmArea(farms);

  async function handleCreateSubmit(payload: FarmCreateRequest & FarmUpdateRequest) {
    setFeedback(null);
    createMutation.reset();
    try {
      const created = await createMutation.mutateAsync({
        name: payload.name,
        total_area_acres: payload.total_area_acres,
        district: payload.district,
        state: payload.state,
        latitude: payload.latitude,
        longitude: payload.longitude,
      });
      setShowCreateForm(false);
      setPage(1);
      setFeedback({
        variant: "success",
        title: "Farm Created",
        message: `"${created.name}" has been added to your account.`,
      });
    } catch {
      // Error surfaced directly in FarmFormCard via createMutation.error
    }
  }

  async function handleEditSubmit(payload: FarmCreateRequest & FarmUpdateRequest) {
    if (!editingFarm) return;
    setFeedback(null);
    updateMutation.reset();
    try {
      const updated = await updateMutation.mutateAsync({
        farmId: editingFarm.id,
        payload,
      });
      setEditingFarm(null);
      setFeedback({
        variant: "success",
        title: "Farm Updated",
        message: `"${updated.name}" has been saved.`,
      });
    } catch {
      // Error surfaced directly in FarmFormCard via updateMutation.error
    }
  }

  async function handleConfirmArchive() {
    if (!confirmArchiveFarm) return;
    setFeedback(null);
    try {
      const archived = await archiveMutation.mutateAsync(confirmArchiveFarm.id);
      setConfirmArchiveFarm(null);
      if (!includeArchived && farms.length === 1 && page > 1) {
        setPage((prev) => Math.max(1, prev - 1));
      }
      setFeedback({
        variant: "success",
        title: "Farm Archived",
        message: `"${archived.name}" and its active plots were soft-archived.`,
      });
    } catch (err) {
      const apiErr = err as ApiClientError;
      setConfirmArchiveFarm(null);
      setFeedback({
        variant: "destructive",
        title: apiErr?.code ? `Archive Failed (${apiErr.code})` : "Archive Failed",
        message: apiErr?.message || "Could not archive this farm.",
        requestId: apiErr?.requestId,
      });
    }
  }

  async function handleReactivateFarm(farm: FarmResponse) {
    setFeedback(null);
    try {
      const reactivated = await updateMutation.mutateAsync({
        farmId: farm.id,
        payload: { is_active: true },
      });
      setFeedback({
        variant: "success",
        title: "Farm Reactivated",
        message: `"${reactivated.name}" is active again. Archived plots remain inactive until reactivated individually.`,
      });
    } catch (err) {
      const apiErr = err as ApiClientError;
      setFeedback({
        variant: "destructive",
        title: apiErr?.code
          ? `Reactivate Failed (${apiErr.code})`
          : "Reactivate Failed",
        message: apiErr?.message || "Could not reactivate this farm.",
        requestId: apiErr?.requestId,
      });
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Farmer Dashboard"
        icon={Tractor}
        description={
          <>
            Welcome, <strong>{user?.full_name ?? "Farmer"}</strong>. Manage your real
            registered farms and plots below.
          </>
        }
        badges={
          <>
            <Badge variant="default">Farmer</Badge>
            <Badge variant="secondary">Live API Data</Badge>
          </>
        }
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => farmsQuery.refetch()}
              disabled={farmsQuery.isFetching}
            >
              <RefreshCw
                className={`size-4 ${farmsQuery.isFetching ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              Refresh
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setEditingFarm(null);
                createMutation.reset();
                setShowCreateForm(true);
              }}
            >
              <Plus className="size-4" aria-hidden="true" />
              Add Farm
            </Button>
          </>
        }
      />

      {/* Real API Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>
              {includeArchived ? "Farms (incl. archived)" : "Active Farms"}
            </CardDescription>
            <CardTitle className="text-2xl">
              {farmsQuery.isLoading ? (
                <Skeleton className="h-7 w-12" />
              ) : (
                total
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Total returned by <code>GET /api/v1/farms</code>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Area (this page)</CardDescription>
            <CardTitle className="text-2xl">
              {farmsQuery.isLoading ? (
                <Skeleton className="h-7 w-24" />
              ) : displayedArea ? (
                `${displayedArea} acres`
              ) : (
                "Not provided"
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Sum of displayed page only (excludes other pages)
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Filter Mode</CardDescription>
            <CardTitle className="text-lg">
              {includeArchived ? "Active & Archived" : "Active Only"}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-foreground">
              <input
                type="checkbox"
                checked={includeArchived}
                onChange={(e) => {
                  setIncludeArchived(e.target.checked);
                  setPage(1);
                }}
                className="size-4 accent-primary"
              />
              Show archived
            </label>
          </CardContent>
        </Card>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <Alert variant={feedback.variant}>
          <div className="flex items-start gap-2.5">
            {feedback.variant === "success" ? (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            ) : (
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            )}
            <div className="space-y-1">
              <AlertTitle>{feedback.title}</AlertTitle>
              <AlertDescription>
                {feedback.message}
                {feedback.requestId && (
                  <div className="mt-1 font-mono text-[11px] opacity-80">
                    Request ID: {feedback.requestId}
                  </div>
                )}
              </AlertDescription>
            </div>
          </div>
        </Alert>
      )}

      {/* Archive Confirmation Banner */}
      {confirmArchiveFarm && (
        <Alert variant="warning">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <AlertTitle>Archive &ldquo;{confirmArchiveFarm.name}&rdquo;?</AlertTitle>
              <AlertDescription>
                This soft-archives the farm and all currently active child plots. No
                records are permanently deleted.
              </AlertDescription>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setConfirmArchiveFarm(null)}
                disabled={archiveMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={handleConfirmArchive}
                disabled={archiveMutation.isPending}
              >
                {archiveMutation.isPending ? "Archiving…" : "Confirm Archive"}
              </Button>
            </div>
          </div>
        </Alert>
      )}

      {/* Create / Edit Farm Form */}
      {showCreateForm && (
        <FarmFormCard
          mode="create"
          isPending={createMutation.isPending}
          serverError={createMutation.error}
          onSubmit={handleCreateSubmit}
          onCancel={() => {
            createMutation.reset();
            setShowCreateForm(false);
          }}
        />
      )}

      {editingFarm && (
        <FarmFormCard
          key={editingFarm.id}
          mode="edit"
          initialFarm={editingFarm}
          isPending={updateMutation.isPending}
          serverError={updateMutation.error}
          onSubmit={handleEditSubmit}
          onCancel={() => {
            updateMutation.reset();
            setEditingFarm(null);
          }}
        />
      )}

      {/* Farms List */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">My Farms</CardTitle>
          <CardDescription>
            Exact GPS coordinates are hidden here and only shown inside the owner-only
            section of each farm detail page.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {farmsQuery.isLoading ? (
            <div className="space-y-2" aria-label="Loading farms">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-3/4" />
            </div>
          ) : farmsQuery.isError ? (
            <Alert variant="destructive">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  <div className="space-y-1">
                    <AlertTitle>
                      Unable to Load Farms ({farmsQuery.error.code})
                    </AlertTitle>
                    <AlertDescription>
                      {farmsQuery.error.message}
                      {farmsQuery.error.requestId && (
                        <div className="mt-1 font-mono text-[11px] opacity-80">
                          Request ID: {farmsQuery.error.requestId}
                        </div>
                      )}
                    </AlertDescription>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => farmsQuery.refetch()}
                >
                  Retry
                </Button>
              </div>
            </Alert>
          ) : farms.length === 0 ? (
            <EmptyState
              icon={Tractor}
              title="You have not added any farms yet."
              description={
                includeArchived
                  ? "No active or archived farms are registered under your account."
                  : "Register your first farm to start organizing plots and future smart monitoring."
              }
              action={{
                label: "Add Farm",
                onClick: () => {
                  setEditingFarm(null);
                  createMutation.reset();
                  setShowCreateForm(true);
                },
              }}
            />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Farm Name</TableHead>
                    <TableHead>Area</TableHead>
                    <TableHead>District / State</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {farms.map((farm) => {
                    const locationText = [farm.district, farm.state]
                      .filter(Boolean)
                      .join(", ");
                    return (
                      <TableRow key={farm.id}>
                        <TableCell className="font-medium">
                          <Link
                            to={`/farmer/farms/${farm.id}`}
                            className="text-primary hover:underline"
                          >
                            {farm.name}
                          </Link>
                        </TableCell>
                        <TableCell>
                          {farm.total_area_acres
                            ? `${farm.total_area_acres} acres`
                            : "Not provided"}
                        </TableCell>
                        <TableCell>{locationText || "Not provided"}</TableCell>
                        <TableCell>
                          <Badge variant={farm.is_active ? "success" : "outline"}>
                            {farm.is_active ? "Active" : "Archived"}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap justify-end gap-1.5">
                            <Button asChild variant="outline" size="sm">
                              <Link to={`/farmer/farms/${farm.id}`}>
                                View
                                <ArrowRight className="size-3.5" aria-hidden="true" />
                              </Link>
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setShowCreateForm(false);
                                updateMutation.reset();
                                setEditingFarm(farm);
                              }}
                            >
                              Edit
                            </Button>
                            {farm.is_active ? (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                                onClick={() => setConfirmArchiveFarm(farm)}
                              >
                                Archive
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                disabled={updateMutation.isPending}
                                onClick={() => handleReactivateFarm(farm)}
                              >
                                Reactivate
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>

              <div className="flex flex-col gap-2 border-t border-border pt-3 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
                <span>
                  Page {page} of {totalPages} ({total}{" "}
                  {total === 1 ? "farm" : "farms"} total)
                </span>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page <= 1 || farmsQuery.isFetching}
                    onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                  >
                    Previous
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages || farmsQuery.isFetching}
                    onClick={() =>
                      setPage((prev) => Math.min(totalPages, prev + 1))
                    }
                  >
                    Next
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Honest Planned Module Links — Zero Demo/Fake Stats */}
      <section className="space-y-3" aria-labelledby="planned-farmer-modules">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="planned-farmer-modules"
            className="text-base font-semibold text-foreground"
          >
            Connected Platform Modules
          </h2>
          <Badge variant="warning">Planned — Not yet connected</Badge>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          {PLANNED_LINKS.map((item) => {
            const Icon = item.icon;
            return (
              <Card key={item.to}>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <Icon className="size-4 text-primary" aria-hidden="true" />
                    <Badge variant="outline">Planned — Not yet connected</Badge>
                  </div>
                  <CardTitle className="pt-2 text-sm">{item.title}</CardTitle>
                  <CardDescription className="text-xs">
                    {item.description}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Button asChild variant="outline" size="sm" className="w-full">
                    <Link to={item.to}>
                      Open module
                      <ArrowRight className="size-3.5" aria-hidden="true" />
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>
    </div>
  );
}
