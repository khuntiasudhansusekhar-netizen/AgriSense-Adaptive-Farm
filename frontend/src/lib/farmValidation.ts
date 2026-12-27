import type {
  FarmCreateRequest,
  FarmUpdateRequest,
  PlotCreateRequest,
  PlotUpdateRequest,
} from "@/types/farm";

const AREA_RE = /^\d{1,8}(\.\d{1,2})?$/;
const LAT_RE = /^-?\d{1,2}(\.\d{1,6})?$/;
const LNG_RE = /^-?\d{1,3}(\.\d{1,6})?$/;

export interface FarmFormValues {
  name: string;
  totalAreaAcres: string;
  district: string;
  state: string;
  latitude: string;
  longitude: string;
}

export type FarmFieldErrors = Partial<
  Record<
    "name" | "totalAreaAcres" | "district" | "state" | "latitude" | "longitude",
    string
  >
>;

export interface PlotFormValues {
  name: string;
  areaAcres: string;
  soilType: string;
  latitude: string;
  longitude: string;
}

export type PlotFieldErrors = Partial<
  Record<"name" | "areaAcres" | "soilType" | "latitude" | "longitude", string>
>;

function validateOptionalArea(raw: string, label: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!AREA_RE.test(trimmed)) {
    return `${label} must be a positive number with up to 2 decimal places.`;
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num <= 0) {
    return `${label} must be greater than 0.`;
  }
  return null;
}

function validateOptionalCoordinatePair(
  rawLat: string,
  rawLng: string,
): { latitude?: string; longitude?: string } {
  const errors: { latitude?: string; longitude?: string } = {};
  const lat = rawLat.trim();
  const lng = rawLng.trim();

  if (lat && !lng) {
    errors.longitude = "Provide longitude when latitude is specified.";
  } else if (lng && !lat) {
    errors.latitude = "Provide latitude when longitude is specified.";
  }

  if (lat) {
    if (!LAT_RE.test(lat)) {
      errors.latitude = "Latitude must have up to 6 decimal places.";
    } else {
      const num = Number(lat);
      if (!Number.isFinite(num) || num < -90 || num > 90) {
        errors.latitude = "Latitude must be between -90 and 90.";
      }
    }
  }

  if (lng) {
    if (!LNG_RE.test(lng)) {
      errors.longitude = "Longitude must have up to 6 decimal places.";
    } else {
      const num = Number(lng);
      if (!Number.isFinite(num) || num < -180 || num > 180) {
        errors.longitude = "Longitude must be between -180 and 180.";
      }
    }
  }

  return errors;
}

export function validateFarmForm(values: FarmFormValues): {
  errors: FarmFieldErrors;
  payload: (FarmCreateRequest & FarmUpdateRequest) | null;
} {
  const errors: FarmFieldErrors = {};

  const name = values.name.trim();
  if (name.length < 2 || name.length > 120) {
    errors.name = "Farm name must be between 2 and 120 characters.";
  }

  const areaErr = validateOptionalArea(values.totalAreaAcres, "Total area");
  if (areaErr) errors.totalAreaAcres = areaErr;

  const district = values.district.trim();
  if (district.length > 80) {
    errors.district = "District must be 80 characters or fewer.";
  }

  const state = values.state.trim();
  if (state.length > 80) {
    errors.state = "State must be 80 characters or fewer.";
  }

  const coordErrors = validateOptionalCoordinatePair(
    values.latitude,
    values.longitude,
  );
  if (coordErrors.latitude) errors.latitude = coordErrors.latitude;
  if (coordErrors.longitude) errors.longitude = coordErrors.longitude;

  if (Object.keys(errors).length > 0) {
    return { errors, payload: null };
  }

  return {
    errors: {},
    payload: {
      name,
      total_area_acres: values.totalAreaAcres.trim() || null,
      district: district || null,
      state: state || null,
      latitude: values.latitude.trim() || null,
      longitude: values.longitude.trim() || null,
    },
  };
}

export function validatePlotForm(values: PlotFormValues): {
  errors: PlotFieldErrors;
  payload: (PlotCreateRequest & PlotUpdateRequest) | null;
} {
  const errors: PlotFieldErrors = {};

  const name = values.name.trim();
  if (name.length < 2 || name.length > 100) {
    errors.name = "Plot name must be between 2 and 100 characters.";
  }

  const areaErr = validateOptionalArea(values.areaAcres, "Plot area");
  if (areaErr) errors.areaAcres = areaErr;

  const soilType = values.soilType.trim();
  if (soilType.length > 60) {
    errors.soilType = "Soil type must be 60 characters or fewer.";
  }

  const coordErrors = validateOptionalCoordinatePair(
    values.latitude,
    values.longitude,
  );
  if (coordErrors.latitude) errors.latitude = coordErrors.latitude;
  if (coordErrors.longitude) errors.longitude = coordErrors.longitude;

  if (Object.keys(errors).length > 0) {
    return { errors, payload: null };
  }

  return {
    errors: {},
    payload: {
      name,
      area_acres: values.areaAcres.trim() || null,
      soil_type: soilType || null,
      latitude: values.latitude.trim() || null,
      longitude: values.longitude.trim() || null,
    },
  };
}

/**
 * Sum non-null `total_area_acres` values strictly for the currently loaded page.
 * Returns null if no farms on the current page specify an area.
 */
export function sumDisplayedFarmArea(
  items: ReadonlyArray<{ total_area_acres: string | null }>,
): string | null {
  let hasAny = false;
  let totalHundredths = 0;

  for (const item of items) {
    if (!item.total_area_acres) continue;
    const parsed = Number(item.total_area_acres);
    if (!Number.isFinite(parsed) || parsed <= 0) continue;
    hasAny = true;
    totalHundredths += Math.round(parsed * 100);
  }

  if (!hasAny) return null;
  return (totalHundredths / 100).toFixed(2);
}
