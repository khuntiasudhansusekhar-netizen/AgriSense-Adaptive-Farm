import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertCircle, Eye, EyeOff, UserPlus } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/context/AuthContext";
import {
  ALLOWED_SELF_REGISTER_ROLES,
  PREFERRED_LANGUAGE_OPTIONS,
  validateRegisterForm,
  type RegisterFieldErrors,
} from "@/lib/authValidation";
import type { ApiClientError } from "@/types/api";
import type { PreferredLanguage, SelfRegisterRole } from "@/types/auth";

const ROLE_META: Record<
  SelfRegisterRole,
  { label: string; description: string }
> = {
  farmer: {
    label: "Farmer",
    description: "Manage farms, sensors, irrigation, and sell produce.",
  },
  vendor: {
    label: "Agricultural Vendor",
    description: "Sell tools, equipment, and permitted farm inputs.",
  },
  buyer: {
    label: "Buyer",
    description: "Browse e-AgriMarket, order products, and track deliveries.",
  },
};

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [roles, setRoles] = useState<SelfRegisterRole[]>(["farmer"]);
  const [preferredLang, setPreferredLang] = useState<PreferredLanguage>("en");
  const [vendorBusinessName, setVendorBusinessName] = useState("");

  const [fieldErrors, setFieldErrors] = useState<RegisterFieldErrors>({});
  const [submitError, setSubmitError] = useState<{
    message: string;
    code?: string;
    details?: string[];
    requestId?: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isVendorSelected = roles.includes("vendor");

  function toggleRole(role: SelfRegisterRole) {
    setRoles((prev) =>
      prev.includes(role) ? prev.filter((item) => item !== role) : [...prev, role],
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);

    const { errors, payload } = validateRegisterForm({
      fullName,
      email,
      phone,
      password,
      roles,
      preferredLang,
      vendorBusinessName,
    });
    setFieldErrors(errors);
    if (!payload) {
      return;
    }

    setSubmitting(true);
    try {
      const created = await register(payload);
      setPassword("");
      navigate("/login", {
        replace: true,
        state: {
          registered: true,
          prefillIdentifier: created.email ?? created.phone ?? "",
        },
      });
    } catch (err) {
      const apiErr = err as ApiClientError;
      setSubmitError({
        message: apiErr?.message || "Registration failed. Please review your details.",
        code: apiErr?.code,
        details: apiErr?.details,
        requestId: apiErr?.requestId,
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-xl py-4">
      <Card>
        <CardHeader className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge variant="secondary">AgriSense Account</Badge>
            <Badge variant="outline">Farmer • Vendor • Buyer</Badge>
          </div>
          <CardTitle className="text-2xl">Create Account</CardTitle>
          <CardDescription>
            Choose one or more roles. You can use a single account to both farm and buy
            inputs. Administrator accounts cannot be self-registered.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {submitError && (
            <Alert variant="destructive">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <div className="space-y-1">
                  <AlertTitle>
                    Registration Failed
                    {submitError.code ? ` (${submitError.code})` : ""}
                  </AlertTitle>
                  <AlertDescription>
                    {submitError.message}
                    {submitError.details && submitError.details.length > 0 && (
                      <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-xs">
                        {submitError.details.map((detail, idx) => (
                          <li key={`${idx}-${detail}`}>{detail}</li>
                        ))}
                      </ul>
                    )}
                    {submitError.requestId && (
                      <div className="mt-1 font-mono text-[11px] opacity-80">
                        Request ID: {submitError.requestId}
                      </div>
                    )}
                  </AlertDescription>
                </div>
              </div>
            </Alert>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="reg-full-name">Full Name</Label>
              <Input
                id="reg-full-name"
                name="full_name"
                type="text"
                autoComplete="name"
                placeholder="e.g., Ramesh Kumar"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                aria-invalid={Boolean(fieldErrors.fullName)}
                aria-describedby={
                  fieldErrors.fullName ? "reg-full-name-error" : undefined
                }
                disabled={submitting}
              />
              {fieldErrors.fullName && (
                <p id="reg-full-name-error" className="text-xs text-destructive">
                  {fieldErrors.fullName}
                </p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="reg-email">Email Address</Label>
                <Input
                  id="reg-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="ramesh@example.in"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.email || fieldErrors.contact)}
                  aria-describedby={
                    [
                      fieldErrors.email ? "reg-email-error" : null,
                      fieldErrors.contact ? "reg-contact-error" : null,
                    ]
                      .filter(Boolean)
                      .join(" ") || undefined
                  }
                  disabled={submitting}
                />
                {fieldErrors.email && (
                  <p id="reg-email-error" className="text-xs text-destructive">
                    {fieldErrors.email}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="reg-phone">Phone Number</Label>
                <Input
                  id="reg-phone"
                  name="phone"
                  type="tel"
                  autoComplete="tel"
                  placeholder="+91 98765-43210"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.phone || fieldErrors.contact)}
                  aria-describedby={
                    [
                      fieldErrors.phone ? "reg-phone-error" : null,
                      fieldErrors.contact ? "reg-contact-error" : null,
                    ]
                      .filter(Boolean)
                      .join(" ") || undefined
                  }
                  disabled={submitting}
                />
                {fieldErrors.phone && (
                  <p id="reg-phone-error" className="text-xs text-destructive">
                    {fieldErrors.phone}
                  </p>
                )}
              </div>
            </div>
            {fieldErrors.contact && (
              <p id="reg-contact-error" className="-mt-2 text-xs text-destructive">
                {fieldErrors.contact}
              </p>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="reg-password">Password (8–128 characters)</Label>
              <div className="relative">
                <Input
                  id="reg-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Choose a strong password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.password)}
                  aria-describedby={
                    fieldErrors.password ? "reg-password-error" : undefined
                  }
                  disabled={submitting}
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? (
                    <EyeOff className="size-4" aria-hidden="true" />
                  ) : (
                    <Eye className="size-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              {fieldErrors.password && (
                <p id="reg-password-error" className="text-xs text-destructive">
                  {fieldErrors.password}
                </p>
              )}
            </div>

            <fieldset
              className="space-y-2"
              disabled={submitting}
              aria-describedby={fieldErrors.roles ? "reg-roles-error" : undefined}
            >
              <legend className="text-sm font-medium text-foreground">
                Account Roles (select one or more)
              </legend>
              <div className="grid gap-2 sm:grid-cols-3">
                {ALLOWED_SELF_REGISTER_ROLES.map((role) => {
                  const checked = roles.includes(role);
                  const meta = ROLE_META[role];
                  return (
                    <label
                      key={role}
                      className={`flex cursor-pointer flex-col gap-1 rounded-lg border p-3 text-left transition-colors ${
                        checked
                          ? "border-primary bg-primary/5"
                          : "border-border bg-card hover:bg-muted/50"
                      }`}
                    >
                      <span className="flex items-center gap-2 text-sm font-semibold">
                        <input
                          type="checkbox"
                          name="roles"
                          value={role}
                          checked={checked}
                          onChange={() => toggleRole(role)}
                          className="size-4 accent-primary"
                        />
                        {meta.label}
                      </span>
                      <span className="text-[11px] leading-snug text-muted-foreground">
                        {meta.description}
                      </span>
                    </label>
                  );
                })}
              </div>
              {fieldErrors.roles && (
                <p id="reg-roles-error" className="text-xs text-destructive">
                  {fieldErrors.roles}
                </p>
              )}
            </fieldset>

            {isVendorSelected && (
              <div className="space-y-1.5">
                <Label htmlFor="reg-vendor-business">Vendor Business Name</Label>
                <Input
                  id="reg-vendor-business"
                  name="vendor_business_name"
                  type="text"
                  placeholder="e.g., Kisan Agri Supplies"
                  value={vendorBusinessName}
                  onChange={(e) => setVendorBusinessName(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.vendorBusinessName)}
                  aria-describedby={
                    fieldErrors.vendorBusinessName
                      ? "reg-vendor-business-error"
                      : undefined
                  }
                  disabled={submitting}
                />
                {fieldErrors.vendorBusinessName && (
                  <p
                    id="reg-vendor-business-error"
                    className="text-xs text-destructive"
                  >
                    {fieldErrors.vendorBusinessName}
                  </p>
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="reg-language">Preferred Language</Label>
              <select
                id="reg-language"
                name="preferred_lang"
                value={preferredLang}
                onChange={(e) =>
                  setPreferredLang(e.target.value as PreferredLanguage)
                }
                disabled={submitting}
                className="flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {PREFERRED_LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <Button type="submit" className="w-full" disabled={submitting}>
              <UserPlus className="size-4" aria-hidden="true" />
              {submitting ? "Creating account…" : "Create Account"}
            </Button>
          </form>
        </CardContent>

        <CardFooter className="justify-center border-t border-border pt-4 text-sm text-muted-foreground">
          Already have an account?&nbsp;
          <Link to="/login" className="font-semibold text-primary hover:underline">
            Sign in
          </Link>
        </CardFooter>
      </Card>
    </div>
  );
}
