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
  validateFarmForm,
  type FarmFieldErrors,
} from "@/lib/farmValidation";
import type { ApiClientError } from "@/types/api";
import type {
  FarmCreateRequest,
  FarmResponse,
  FarmUpdateRequest,
} from "@/types/farm";

export interface FarmFormCardProps {
  mode: "create" | "edit";
  initialFarm?: FarmResponse;
  isPending: boolean;
  serverError: ApiClientError | null;
  onSubmit: (payload: FarmCreateRequest & FarmUpdateRequest) => Promise<void> | void;
  onCancel: () => void;
}

/** Reusable accessible create/edit farm form (owner_id is always server-derived). */
export function FarmFormCard({
  mode,
  initialFarm,
  isPending,
  serverError,
  onSubmit,
  onCancel,
}: FarmFormCardProps) {
  const [name, setName] = useState(initialFarm?.name ?? "");
  const [totalAreaAcres, setTotalAreaAcres] = useState(
    initialFarm?.total_area_acres ?? "",
  );
  const [district, setDistrict] = useState(initialFarm?.district ?? "");
  const [state, setState] = useState(initialFarm?.state ?? "");
  const [latitude, setLatitude] = useState(initialFarm?.latitude ?? "");
  const [longitude, setLongitude] = useState(initialFarm?.longitude ?? "");
  const [fieldErrors, setFieldErrors] = useState<FarmFieldErrors>({});

  const idPrefix = mode === "edit" ? "edit-farm" : "create-farm";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isPending) return;

    const { errors, payload } = validateFarmForm({
      name,
      totalAreaAcres,
      district,
      state,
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
        <CardTitle>{mode === "edit" ? "Edit Farm" : "Create Farm"}</CardTitle>
        <CardDescription>
          {mode === "edit"
            ? "Update your farm details. Coordinates are kept private to your account."
            : "Register a farm under your account. Exact coordinates remain private."}
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {serverError && (
          <Alert variant="destructive">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <div className="space-y-1">
                <AlertTitle>
                  Unable to Save Farm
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
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              htmlFor={`${idPrefix}-name`}
              label="Farm Name"
              error={fieldErrors.name}
            >
              <Input
                id={`${idPrefix}-name`}
                name="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., East Paddy Field"
                aria-invalid={Boolean(fieldErrors.name)}
                aria-describedby={getFormFieldDescribedBy(`${idPrefix}-name`, {
                  error: fieldErrors.name,
                })}
                disabled={isPending}
              />
            </FormField>

            <FormField
              htmlFor={`${idPrefix}-area`}
              label="Total Area (acres)"
              error={fieldErrors.totalAreaAcres}
            >
              <Input
                id={`${idPrefix}-area`}
                name="total_area_acres"
                inputMode="decimal"
                value={totalAreaAcres}
                onChange={(e) => setTotalAreaAcres(e.target.value)}
                placeholder="e.g., 4.50"
                aria-invalid={Boolean(fieldErrors.totalAreaAcres)}
                aria-describedby={getFormFieldDescribedBy(`${idPrefix}-area`, {
                  error: fieldErrors.totalAreaAcres,
                })}
                disabled={isPending}
              />
            </FormField>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              htmlFor={`${idPrefix}-district`}
              label="District"
              error={fieldErrors.district}
            >
              <Input
                id={`${idPrefix}-district`}
                name="district"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                placeholder="e.g., Cuttack"
                aria-invalid={Boolean(fieldErrors.district)}
                aria-describedby={getFormFieldDescribedBy(`${idPrefix}-district`, {
                  error: fieldErrors.district,
                })}
                disabled={isPending}
              />
            </FormField>

            <FormField
              htmlFor={`${idPrefix}-state`}
              label="State"
              error={fieldErrors.state}
            >
              <Input
                id={`${idPrefix}-state`}
                name="state"
                value={state}
                onChange={(e) => setState(e.target.value)}
                placeholder="e.g., Odisha"
                aria-invalid={Boolean(fieldErrors.state)}
                aria-describedby={getFormFieldDescribedBy(`${idPrefix}-state`, {
                  error: fieldErrors.state,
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
                  placeholder="e.g., 20.462521"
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
                  placeholder="e.g., 85.882989"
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
                  ? "Save Changes"
                  : "Save Farm"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
