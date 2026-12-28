import { useState, type FormEvent } from "react";
import { AlertCircle } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { FormField, getFormFieldDescribedBy } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import {
  validatePlotForm,
  type PlotFieldErrors,
} from "@/lib/farmValidation";
import type { ApiClientError } from "@/types/api";
import type {
  PlotCreateRequest,
  PlotResponse,
  PlotUpdateRequest,
} from "@/types/farm";

export interface PlotFormCardProps {
  mode: "create" | "edit";
  initialPlot?: PlotResponse;
  isPending: boolean;
  serverError: ApiClientError | null;
  onSubmit: (payload: PlotCreateRequest & PlotUpdateRequest) => Promise<void> | void;
  onCancel: () => void;
}

/** Reusable accessible create/edit plot form (parent farm_id is taken from URL). */
export function PlotFormCard({
  mode,
  initialPlot,
  isPending,
  serverError,
  onSubmit,
  onCancel,
}: PlotFormCardProps) {
  const [name, setName] = useState(initialPlot?.name ?? "");
  const [areaAcres, setAreaAcres] = useState(initialPlot?.area_acres ?? "");
  const [soilType, setSoilType] = useState(initialPlot?.soil_type ?? "");
  const [latitude, setLatitude] = useState(initialPlot?.latitude ?? "");
  const [longitude, setLongitude] = useState(initialPlot?.longitude ?? "");
  const [fieldErrors, setFieldErrors] = useState<PlotFieldErrors>({});

  const idPrefix = mode === "edit" ? "edit-plot" : "create-plot";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isPending) return;

    const { errors, payload } = validatePlotForm({
      name,
      areaAcres,
      soilType,
      latitude,
      longitude,
    });
    setFieldErrors(errors);
    if (!payload) return;

    await onSubmit(payload);
  }

  return (
    <Card className="border-primary/30">
      <CardHeader>
        <CardTitle>{mode === "edit" ? "Edit Plot" : "Add Plot"}</CardTitle>
        <CardDescription>
          Plot names must be unique within this farm (including archived plots).
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {serverError && (
          <Alert variant="destructive">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <div className="space-y-1">
                <AlertTitle>
                  Unable to Save Plot
                  {serverError.code ? ` (${serverError.code})` : ""}
                </AlertTitle>
                <AlertDescription>
                  {serverError.message}
                  {serverError.details && serverError.details.length > 0 && (
                    <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-xs">
                      {serverError.details.map((detail, idx) => (
                        <li key={`${idx}-${detail}`}>{detail}</li>
                      ))}
                    </ul>
                  )}
                  {serverError.requestId && (
                    <div className="mt-1 font-mono text-[11px] opacity-80">
                      Request ID: {serverError.requestId}
                    </div>
                  )}
                </AlertDescription>
              </div>
            </div>
          </Alert>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField
              htmlFor={`${idPrefix}-name`}
              label="Plot Name"
              error={fieldErrors.name}
            >
              <Input
                id={`${idPrefix}-name`}
                name="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., North Plot"
                aria-invalid={Boolean(fieldErrors.name)}
                aria-describedby={getFormFieldDescribedBy(`${idPrefix}-name`, {
                  error: fieldErrors.name,
                })}
                disabled={isPending}
              />
            </FormField>

            <FormField
              htmlFor={`${idPrefix}-area`}
              label="Plot Area (acres)"
              error={fieldErrors.areaAcres}
            >
              <Input
                id={`${idPrefix}-area`}
                name="area_acres"
                inputMode="decimal"
                value={areaAcres}
                onChange={(e) => setAreaAcres(e.target.value)}
                placeholder="e.g., 2.25"
                aria-invalid={Boolean(fieldErrors.areaAcres)}
                aria-describedby={getFormFieldDescribedBy(`${idPrefix}-area`, {
                  error: fieldErrors.areaAcres,
                })}
                disabled={isPending}
              />
            </FormField>

            <FormField
              htmlFor={`${idPrefix}-soil`}
              label="Soil Type"
              error={fieldErrors.soilType}
            >
              <Input
                id={`${idPrefix}-soil`}
                name="soil_type"
                value={soilType}
                onChange={(e) => setSoilType(e.target.value)}
                placeholder="e.g., Alluvial"
                aria-invalid={Boolean(fieldErrors.soilType)}
                aria-describedby={getFormFieldDescribedBy(`${idPrefix}-soil`, {
                  error: fieldErrors.soilType,
                })}
                disabled={isPending}
              />
            </FormField>
          </div>

          <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-3">
            <div className="text-xs font-medium text-muted-foreground">
              Optional Private Coordinates (Owner Only — enter both or leave blank)
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                htmlFor={`${idPrefix}-latitude`}
                label="Latitude (-90 to 90)"
                error={fieldErrors.latitude}
              >
                <Input
                  id={`${idPrefix}-latitude`}
                  name="latitude"
                  inputMode="decimal"
                  value={latitude}
                  onChange={(e) => setLatitude(e.target.value)}
                  placeholder="e.g., 20.462600"
                  aria-invalid={Boolean(fieldErrors.latitude)}
                  aria-describedby={getFormFieldDescribedBy(`${idPrefix}-latitude`, {
                    error: fieldErrors.latitude,
                  })}
                  disabled={isPending}
                />
              </FormField>

              <FormField
                htmlFor={`${idPrefix}-longitude`}
                label="Longitude (-180 to 180)"
                error={fieldErrors.longitude}
              >
                <Input
                  id={`${idPrefix}-longitude`}
                  name="longitude"
                  inputMode="decimal"
                  value={longitude}
                  onChange={(e) => setLongitude(e.target.value)}
                  placeholder="e.g., 85.883100"
                  aria-invalid={Boolean(fieldErrors.longitude)}
                  aria-describedby={getFormFieldDescribedBy(`${idPrefix}-longitude`, {
                    error: fieldErrors.longitude,
                  })}
                  disabled={isPending}
                />
              </FormField>
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending
                ? "Saving…"
                : mode === "edit"
                  ? "Save Plot Changes"
                  : "Save Plot"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
