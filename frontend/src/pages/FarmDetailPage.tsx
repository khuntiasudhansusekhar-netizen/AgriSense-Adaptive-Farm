import { useState } from "react";
import { useParams } from "react-router-dom";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Lock,
  Plus,
  RefreshCw,
  Sprout,
  Tractor,
} from "lucide-react";

import { FarmFormCard } from "@/components/farms/FarmFormCard";
import { PlotFormCard } from "@/components/farms/PlotFormCard";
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
import {
  useArchiveFarmMutation,
  useArchivePlotMutation,
  useCreatePlotMutation,
  useFarmDetailQuery,
  useFarmPlotsQuery,
  useUpdateFarmMutation,
  useUpdatePlotMutation,
} from "@/services/farmService";
import type { ApiClientError } from "@/types/api";
import type {
  FarmCreateRequest,
  FarmUpdateRequest,
  PlotCreateRequest,
  PlotResponse,
  PlotUpdateRequest,
} from "@/types/farm";

export function FarmDetailPage() {
  const { farmId } = useParams<{ farmId: string }>();
  const { user } = useAuth();
  const userId = user?.id ?? "";

  const [includeArchivedPlots, setIncludeArchivedPlots] = useState(false);
  const [showPrivateCoords, setShowPrivateCoords] = useState(false);
  const [editingFarm, setEditingFarm] = useState(false);
  const [confirmArchiveFarm, setConfirmArchiveFarm] = useState(false);

  const [showCreatePlot, setShowCreatePlot] = useState(false);
  const [editingPlot, setEditingPlot] = useState<PlotResponse | null>(null);
  const [confirmArchivePlot, setConfirmArchivePlot] = useState<PlotResponse | null>(
    null,
  );
  const [feedback, setFeedback] = useState<{
    variant: "success" | "destructive";
    title: string;
    message: string;
    requestId?: string;
  } | null>(null);

  const farmQuery = useFarmDetailQuery(user?.id, farmId);
  const plotsQuery = useFarmPlotsQuery(
    farmQuery.isSuccess ? user?.id : undefined,
    farmId,
    includeArchivedPlots,
  );

  const updateFarmMutation = useUpdateFarmMutation(userId);
  const archiveFarmMutation = useArchiveFarmMutation(userId);
  const createPlotMutation = useCreatePlotMutation(userId, farmId ?? "");
  const updatePlotMutation = useUpdatePlotMutation(userId, farmId ?? "");
  const archivePlotMutation = useArchivePlotMutation(userId, farmId ?? "");

  const farm = farmQuery.data;
  const plots = plotsQuery.data ?? [];

  if (farmQuery.isLoading) {
    return (
      <div className="space-y-4" aria-label="Loading farm details">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (farmQuery.isError || !farm) {
    const isNotFound =
      farmQuery.error?.status === 404 ||
      farmQuery.error?.code === "RESOURCE_NOT_FOUND";
    return (
      <div className="space-y-5">
        <PageHeader
          title={isNotFound ? "Farm not found or unavailable." : "Unable to Load Farm"}
          icon={Tractor}
          backLink={{ to: "/farmer", label: "Back to Farmer Dashboard" }}
        />
        <Alert variant={isNotFound ? "warning" : "destructive"}>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1">
              <AlertTitle>
                {isNotFound
                  ? "Farm not found or unavailable."
                  : `Error (${farmQuery.error?.code ?? "UNKNOWN"})`}
              </AlertTitle>
              <AlertDescription>
                {isNotFound
                  ? "This farm does not exist or is not accessible from your account."
                  : farmQuery.error?.message || "Could not load farm details."}
                {!isNotFound && farmQuery.error?.requestId && (
                  <div className="mt-1 font-mono text-[11px] opacity-80">
                    Request ID: {farmQuery.error.requestId}
                  </div>
                )}
              </AlertDescription>
            </div>
            {!isNotFound && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => farmQuery.refetch()}
              >
                Retry
              </Button>
            )}
          </div>
        </Alert>
      </div>
    );
  }

  const locationText = [farm.district, farm.state].filter(Boolean).join(", ");
  const hasCoords = Boolean(farm.latitude !== null && farm.longitude !== null);

  async function handleUpdateFarm(payload: FarmCreateRequest & FarmUpdateRequest) {
    if (!farmId) return;
    setFeedback(null);
    updateFarmMutation.reset();
    try {
      const updated = await updateFarmMutation.mutateAsync({ farmId, payload });
      setEditingFarm(false);
      setFeedback({
        variant: "success",
        title: "Farm Updated",
        message: `"${updated.name}" has been updated.`,
      });
    } catch {
      // Displayed inside FarmFormCard
    }
  }

  async function handleArchiveFarm() {
    if (!farmId) return;
    setFeedback(null);
    try {
      const archived = await archiveFarmMutation.mutateAsync(farmId);
      setConfirmArchiveFarm(false);
      setShowCreatePlot(false);
      setEditingPlot(null);
      setFeedback({
        variant: "success",
        title: "Farm Archived",
        message: `"${archived.name}" and its active plots were soft-archived.`,
      });
    } catch (err) {
      const apiErr = err as ApiClientError;
      setConfirmArchiveFarm(false);
      setFeedback({
        variant: "destructive",
        title: apiErr?.code ? `Archive Failed (${apiErr.code})` : "Archive Failed",
        message: apiErr?.message || "Could not archive this farm.",
        requestId: apiErr?.requestId,
      });
    }
  }

  async function handleReactivateFarm() {
    if (!farmId) return;
    setFeedback(null);
    try {
      const reactivated = await updateFarmMutation.mutateAsync({
        farmId,
        payload: { is_active: true },
      });
      setFeedback({
        variant: "success",
        title: "Farm Reactivated",
        message: `"${reactivated.name}" is active again.`,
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

  async function handleCreatePlot(payload: PlotCreateRequest & PlotUpdateRequest) {
    setFeedback(null);
    createPlotMutation.reset();
    try {
      const created = await createPlotMutation.mutateAsync({
        name: payload.name,
        area_acres: payload.area_acres,
        soil_type: payload.soil_type,
        latitude: payload.latitude,
        longitude: payload.longitude,
      });
      setShowCreatePlot(false);
      setFeedback({
        variant: "success",
        title: "Plot Created",
        message: `"${created.name}" has been added to this farm.`,
      });
    } catch {
      // Displayed inside PlotFormCard (handles 409 DUPLICATE_PLOT_NAME / FARM_ARCHIVED)
    }
  }

  async function handleUpdatePlot(payload: PlotCreateRequest & PlotUpdateRequest) {
    if (!editingPlot) return;
    setFeedback(null);
    updatePlotMutation.reset();
    try {
      const updated = await updatePlotMutation.mutateAsync({
        plotId: editingPlot.id,
        payload,
      });
      setEditingPlot(null);
      setFeedback({
        variant: "success",
        title: "Plot Updated",
        message: `"${updated.name}" has been saved.`,
      });
    } catch {
      // Displayed inside PlotFormCard
    }
  }

  async function handleArchivePlot() {
    if (!confirmArchivePlot) return;
    setFeedback(null);
    try {
      const archived = await archivePlotMutation.mutateAsync(confirmArchivePlot.id);
      setConfirmArchivePlot(null);
      setFeedback({
        variant: "success",
        title: "Plot Archived",
        message: `"${archived.name}" has been soft-archived.`,
      });
    } catch (err) {
      const apiErr = err as ApiClientError;
      setConfirmArchivePlot(null);
      setFeedback({
        variant: "destructive",
        title: apiErr?.code ? `Archive Failed (${apiErr.code})` : "Archive Failed",
        message: apiErr?.message || "Could not archive this plot.",
        requestId: apiErr?.requestId,
      });
    }
  }

  async function handleReactivatePlot(plot: PlotResponse) {
    setFeedback(null);
    try {
      const updated = await updatePlotMutation.mutateAsync({
        plotId: plot.id,
        payload: { is_active: true },
      });
      setFeedback({
        variant: "success",
        title: "Plot Reactivated",
        message: `"${updated.name}" is active again.`,
      });
    } catch (err) {
      const apiErr = err as ApiClientError;
      setFeedback({
        variant: "destructive",
        title: apiErr?.code
          ? `Reactivate Failed (${apiErr.code})`
          : "Reactivate Failed",
        message: apiErr?.message || "Could not reactivate this plot.",
        requestId: apiErr?.requestId,
      });
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={farm.name}
        icon={Tractor}
        description={locationText || "Location not provided"}
        backLink={{ to: "/farmer", label: "Back to Farmer Dashboard" }}
        badges={
          <>
            <Badge variant={farm.is_active ? "success" : "outline"}>
              {farm.is_active ? "Active" : "Archived"}
            </Badge>
            <Badge variant="secondary">Owner View</Badge>
          </>
        }
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                updateFarmMutation.reset();
                setEditingFarm(true);
              }}
            >
              Edit Farm
            </Button>
            {farm.is_active ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={() => setConfirmArchiveFarm(true)}
              >
                Archive Farm
              </Button>
            ) : (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={updateFarmMutation.isPending}
                onClick={handleReactivateFarm}
              >
                Reactivate Farm
              </Button>
            )}
          </>
        }
      />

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

      {!farm.is_active && (
        <Alert variant="warning">
          <AlertTitle>Archived Farm</AlertTitle>
          <AlertDescription>
            This farm is currently archived. Adding or reactivating plots is blocked
            until the farm is reactivated.
          </AlertDescription>
        </Alert>
      )}

      {confirmArchiveFarm && (
        <Alert variant="warning">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <AlertTitle>Archive &ldquo;{farm.name}&rdquo;?</AlertTitle>
              <AlertDescription>
                This soft-archives the farm and all currently active plots. No records
                are permanently deleted.
              </AlertDescription>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setConfirmArchiveFarm(false)}
                disabled={archiveFarmMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={handleArchiveFarm}
                disabled={archiveFarmMutation.isPending}
              >
                {archiveFarmMutation.isPending ? "Archiving…" : "Confirm Archive"}
              </Button>
            </div>
          </div>
        </Alert>
      )}

      {editingFarm && (
        <FarmFormCard
          key={farm.id}
          mode="edit"
          initialFarm={farm}
          isPending={updateFarmMutation.isPending}
          serverError={updateFarmMutation.error}
          onSubmit={handleUpdateFarm}
          onCancel={() => {
            updateFarmMutation.reset();
            setEditingFarm(false);
          }}
        />
      )}

      {/* Farm Summary Card */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Farm Overview</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-lg border border-border bg-muted/40 p-3">
              <div className="text-xs font-medium text-muted-foreground">
                Total Area
              </div>
              <div className="mt-1 text-sm font-semibold">
                {farm.total_area_acres
                  ? `${farm.total_area_acres} acres`
                  : "Not provided"}
              </div>
            </div>
            <div className="rounded-lg border border-border bg-muted/40 p-3">
              <div className="text-xs font-medium text-muted-foreground">
                District
              </div>
              <div className="mt-1 text-sm font-semibold">
                {farm.district ?? "Not provided"}
              </div>
            </div>
            <div className="rounded-lg border border-border bg-muted/40 p-3">
              <div className="text-xs font-medium text-muted-foreground">
                State
              </div>
              <div className="mt-1 text-sm font-semibold">
                {farm.state ?? "Not provided"}
              </div>
            </div>
          </div>

          {/* Decision D4: Collapsed-by-default Private — Owner Only GPS block */}
          <div className="rounded-lg border border-border bg-muted/20">
            <button
              type="button"
              aria-expanded={showPrivateCoords}
              aria-controls="private-gps-panel"
              onClick={() => setShowPrivateCoords((prev) => !prev)}
              className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm font-semibold text-foreground hover:bg-muted/40"
            >
              <span className="flex items-center gap-2">
                <Lock className="size-4 text-primary" aria-hidden="true" />
                Private — Owner Only
              </span>
              {showPrivateCoords ? (
                <ChevronDown className="size-4 text-muted-foreground" aria-hidden="true" />
              ) : (
                <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
              )}
            </button>

            {showPrivateCoords && (
              <div
                id="private-gps-panel"
                className="border-t border-border px-4 py-3 text-sm"
              >
                <p className="mb-2 text-xs text-muted-foreground">
                  Exact GPS coordinates are never shown on public pages or shared links.
                </p>
                {hasCoords ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <span className="text-xs text-muted-foreground">Latitude: </span>
                      <span className="font-mono font-medium">{farm.latitude}</span>
                    </div>
                    <div>
                      <span className="text-xs text-muted-foreground">Longitude: </span>
                      <span className="font-mono font-medium">{farm.longitude}</span>
                    </div>
                  </div>
                ) : (
                  <div className="text-muted-foreground">Not provided</div>
                )}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Archive Plot Confirmation Banner */}
      {confirmArchivePlot && (
        <Alert variant="warning">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <AlertTitle>Archive plot &ldquo;{confirmArchivePlot.name}&rdquo;?</AlertTitle>
              <AlertDescription>
                This soft-archives the plot. Its name remains reserved inside this farm.
              </AlertDescription>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setConfirmArchivePlot(null)}
                disabled={archivePlotMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={handleArchivePlot}
                disabled={archivePlotMutation.isPending}
              >
                {archivePlotMutation.isPending ? "Archiving…" : "Confirm Archive Plot"}
              </Button>
            </div>
          </div>
        </Alert>
      )}

      {/* Plot Forms */}
      {showCreatePlot && (
        <PlotFormCard
          mode="create"
          isPending={createPlotMutation.isPending}
          serverError={createPlotMutation.error}
          onSubmit={handleCreatePlot}
          onCancel={() => {
            createPlotMutation.reset();
            setShowCreatePlot(false);
          }}
        />
      )}

      {editingPlot && (
        <PlotFormCard
          key={editingPlot.id}
          mode="edit"
          initialPlot={editingPlot}
          isPending={updatePlotMutation.isPending}
          serverError={updatePlotMutation.error}
          onSubmit={handleUpdatePlot}
          onCancel={() => {
            updatePlotMutation.reset();
            setEditingPlot(null);
          }}
        />
      )}

      {/* Plots Table */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">Plots</CardTitle>
            <CardDescription>
              Sub-plots registered under this farm.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-foreground">
              <input
                type="checkbox"
                checked={includeArchivedPlots}
                onChange={(e) => setIncludeArchivedPlots(e.target.checked)}
                className="size-4 accent-primary"
              />
              Show archived plots
            </label>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => plotsQuery.refetch()}
              disabled={plotsQuery.isFetching}
            >
              <RefreshCw
                className={`size-3.5 ${plotsQuery.isFetching ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              Refresh
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setEditingPlot(null);
                createPlotMutation.reset();
                setShowCreatePlot(true);
              }}
            >
              <Plus className="size-4" aria-hidden="true" />
              Add Plot
            </Button>
          </div>
        </CardHeader>

        <CardContent>
          {plotsQuery.isLoading ? (
            <div className="space-y-2" aria-label="Loading plots">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : plotsQuery.isError ? (
            <Alert variant="destructive">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  <div className="space-y-1">
                    <AlertTitle>
                      Unable to Load Plots ({plotsQuery.error.code})
                    </AlertTitle>
                    <AlertDescription>
                      {plotsQuery.error.message}
                      {plotsQuery.error.requestId && (
                        <div className="mt-1 font-mono text-[11px] opacity-80">
                          Request ID: {plotsQuery.error.requestId}
                        </div>
                      )}
                    </AlertDescription>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => plotsQuery.refetch()}
                >
                  Retry
                </Button>
              </div>
            </Alert>
          ) : plots.length === 0 ? (
            <EmptyState
              icon={Sprout}
              title="No plots added to this farm yet."
              description="Add plots to organize crops, soil details, and future sensor assignments."
              action={{
                label: "Add Plot",
                onClick: () => {
                  setEditingPlot(null);
                  createPlotMutation.reset();
                  setShowCreatePlot(true);
                },
              }}
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Plot Name</TableHead>
                  <TableHead>Area</TableHead>
                  <TableHead>Soil Type</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {plots.map((plot) => (
                  <TableRow key={plot.id}>
                    <TableCell className="font-medium">{plot.name}</TableCell>
                    <TableCell>
                      {plot.area_acres ? `${plot.area_acres} acres` : "Not provided"}
                    </TableCell>
                    <TableCell>{plot.soil_type ?? "Not provided"}</TableCell>
                    <TableCell>
                      <Badge variant={plot.is_active ? "success" : "outline"}>
                        {plot.is_active ? "Active" : "Archived"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap justify-end gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setShowCreatePlot(false);
                            updatePlotMutation.reset();
                            setEditingPlot(plot);
                          }}
                        >
                          Edit
                        </Button>
                        {plot.is_active ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                            onClick={() => setConfirmArchivePlot(plot)}
                          >
                            Archive
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={updatePlotMutation.isPending}
                            onClick={() => handleReactivatePlot(plot)}
                          >
                            Reactivate
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
