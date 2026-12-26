import type {
  PreferredLanguage,
  RegisterRequest,
  SelfRegisterRole,
  UserRoleName,
} from "@/types/auth";

/** Roles permitted during public self-registration (never includes "admin"). */
export const ALLOWED_SELF_REGISTER_ROLES: readonly SelfRegisterRole[] = [
  "farmer",
  "vendor",
  "buyer",
] as const;

export const PREFERRED_LANGUAGE_OPTIONS: ReadonlyArray<{
  value: PreferredLanguage;
  label: string;
}> = [
  { value: "en", label: "English" },
  { value: "hi", label: "Hindi (हिन्दी)" },
  { value: "or", label: "Odia (ଓଡ଼ିଆ)" },
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?[0-9]{10,15}$/;

export function normalizePhone(value: string): string {
  return value.trim().replace(/[\s-]+/g, "");
}

export interface RegisterFormValues {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  roles: SelfRegisterRole[];
  preferredLang: PreferredLanguage;
  vendorBusinessName: string;
}

export type RegisterFieldErrors = Partial<
  Record<
    | "fullName"
    | "email"
    | "phone"
    | "contact"
    | "password"
    | "roles"
    | "vendorBusinessName",
    string
  >
>;

export function validateRegisterForm(values: RegisterFormValues): {
  errors: RegisterFieldErrors;
  payload: RegisterRequest | null;
} {
  const errors: RegisterFieldErrors = {};

  const fullName = values.fullName.trim();
  if (fullName.length < 2 || fullName.length > 120) {
    errors.fullName = "Full name must be between 2 and 120 characters.";
  }

  const trimmedEmail = values.email.trim().toLowerCase();
  const compactPhone = normalizePhone(values.phone);

  if (trimmedEmail && (trimmedEmail.length > 255 || !EMAIL_RE.test(trimmedEmail))) {
    errors.email = "Enter a valid email address.";
  }

  if (compactPhone && !PHONE_RE.test(compactPhone)) {
    errors.phone = "Phone number must contain 10 to 15 digits (optional leading +).";
  }

  if (!trimmedEmail && !compactPhone) {
    errors.contact = "Provide at least an email address or a phone number.";
  }

  const password = values.password.trim();
  if (password.length < 8 || password.length > 128) {
    errors.password =
      "Password must be between 8 and 128 characters (leading/trailing spaces ignored).";
  }

  const validRoles = Array.from(new Set(values.roles)).filter((role) =>
    ALLOWED_SELF_REGISTER_ROLES.includes(role),
  );
  if (validRoles.length === 0) {
    errors.roles = "Select at least one account role (Farmer, Vendor, or Buyer).";
  }

  const vendorBusinessName = values.vendorBusinessName.trim();
  if (validRoles.includes("vendor")) {
    if (vendorBusinessName.length < 2 || vendorBusinessName.length > 150) {
      errors.vendorBusinessName =
        "Business name (2 to 150 characters) is required for Vendor accounts.";
    }
  }

  if (Object.keys(errors).length > 0) {
    return { errors, payload: null };
  }

  return {
    errors: {},
    payload: {
      full_name: fullName,
      email: trimmedEmail || null,
      phone: compactPhone || null,
      password,
      roles: validRoles,
      preferred_lang: values.preferredLang,
      vendor_business_name: validRoles.includes("vendor")
        ? vendorBusinessName
        : null,
    },
  };
}

export interface LoginFormValues {
  identifier: string;
  password: string;
}

export type LoginFieldErrors = Partial<Record<"identifier" | "password", string>>;

export function validateLoginForm(values: LoginFormValues): {
  errors: LoginFieldErrors;
  identifier: string;
  password: string;
} {
  const errors: LoginFieldErrors = {};
  const trimmed = values.identifier.trim();

  if (trimmed.length < 3 || trimmed.length > 255) {
    errors.identifier = "Enter a valid email address or phone number.";
  } else if (!trimmed.includes("@")) {
    const compact = normalizePhone(trimmed);
    if (!PHONE_RE.test(compact)) {
      errors.identifier = "Enter a valid email address or 10–15 digit phone number.";
    }
  } else if (!EMAIL_RE.test(trimmed.toLowerCase())) {
    errors.identifier = "Enter a valid email address.";
  }

  const password = values.password.trim();
  if (password.length < 1 || password.length > 128) {
    errors.password = "Enter your password (up to 128 characters).";
  }

  const normalizedIdentifier = trimmed.includes("@")
    ? trimmed.toLowerCase()
    : normalizePhone(trimmed);

  return { errors, identifier: normalizedIdentifier, password };
}

/**
 * Guard against open redirects after login.
 * Accepts ONLY safe same-origin relative paths (starts with single "/", no backslashes).
 */
export function sanitizeRedirectPath(candidate: unknown): string | null {
  if (typeof candidate !== "string") return null;
  const trimmed = candidate.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    trimmed.includes("://") ||
    trimmed === "/login" ||
    trimmed === "/register"
  ) {
    return null;
  }
  return trimmed;
}

/** Choose a sensible landing page after login based on live DB roles. */
export function resolveDefaultRouteForRoles(roles: readonly UserRoleName[]): string {
  if (roles.length === 1) {
    switch (roles[0]) {
      case "farmer":
        return "/farmer";
      case "vendor":
        return "/vendor";
      case "buyer":
        return "/buyer";
      case "admin":
        return "/admin";
    }
  }
  return "/profile";
}
