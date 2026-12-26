import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AlertCircle, CheckCircle2, Eye, EyeOff, LogIn } from "lucide-react";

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
  resolveDefaultRouteForRoles,
  sanitizeRedirectPath,
  validateLoginForm,
  type LoginFieldErrors,
} from "@/lib/authValidation";
import type { ApiClientError } from "@/types/api";

interface LoginLocationState {
  from?: unknown;
  registered?: boolean;
  prefillIdentifier?: string;
}

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const navState = (location.state as LoginLocationState | null) ?? null;

  const [identifier, setIdentifier] = useState(navState?.prefillIdentifier ?? "");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<LoginFieldErrors>({});
  const [submitError, setSubmitError] = useState<{
    message: string;
    code?: string;
    details?: string[];
    requestId?: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);

    const validation = validateLoginForm({ identifier, password });
    setFieldErrors(validation.errors);
    if (Object.keys(validation.errors).length > 0) {
      return;
    }

    setSubmitting(true);
    try {
      const profile = await login(validation.identifier, validation.password);
      setPassword("");
      const safeTarget = sanitizeRedirectPath(navState?.from);
      const destination = safeTarget ?? resolveDefaultRouteForRoles(profile.roles);
      navigate(destination, { replace: true });
    } catch (err) {
      const apiErr = err as ApiClientError;
      setSubmitError({
        message: apiErr?.message || "Sign in failed. Please check your credentials.",
        code: apiErr?.code,
        details: apiErr?.details,
        requestId: apiErr?.requestId,
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-md py-4">
      <Card>
        <CardHeader className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Badge variant="secondary">AgriSense Account</Badge>
            <Badge variant="outline">In-Memory Session</Badge>
          </div>
          <CardTitle className="text-2xl">Sign In</CardTitle>
          <CardDescription>
            Sign in with your registered email address or Indian mobile number.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {navState?.registered && !submitError && (
            <Alert variant="success">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <div>
                  <AlertTitle>Account Created</AlertTitle>
                  <AlertDescription>
                    Your account has been registered. Please sign in to continue.
                  </AlertDescription>
                </div>
              </div>
            </Alert>
          )}

          {submitError && (
            <Alert variant="destructive">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <div className="space-y-1">
                  <AlertTitle>
                    Unable to Sign In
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
              <Label htmlFor="login-identifier">Email or Phone Number</Label>
              <Input
                id="login-identifier"
                name="identifier"
                type="text"
                autoComplete="username"
                placeholder="ramesh@example.in or +919876543210"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                aria-invalid={Boolean(fieldErrors.identifier)}
                aria-describedby={
                  fieldErrors.identifier ? "login-identifier-error" : undefined
                }
                disabled={submitting}
              />
              {fieldErrors.identifier && (
                <p id="login-identifier-error" className="text-xs text-destructive">
                  {fieldErrors.identifier}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="login-password">Password</Label>
              <div className="relative">
                <Input
                  id="login-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.password)}
                  aria-describedby={
                    fieldErrors.password ? "login-password-error" : undefined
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
                <p id="login-password-error" className="text-xs text-destructive">
                  {fieldErrors.password}
                </p>
              )}
            </div>

            <Button type="submit" className="w-full" disabled={submitting}>
              <LogIn className="size-4" aria-hidden="true" />
              {submitting ? "Signing in…" : "Sign In"}
            </Button>
          </form>

          <p className="rounded-lg border border-border bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
            For security, tokens are kept in memory only. Reloading the browser tab
            requires signing in again.
          </p>
        </CardContent>

        <CardFooter className="justify-center border-t border-border pt-4 text-sm text-muted-foreground">
          New to AgriSense?&nbsp;
          <Link to="/register" className="font-semibold text-primary hover:underline">
            Create an account
          </Link>
        </CardFooter>
      </Card>
    </div>
  );
}
