import type { ReactNode } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { Lock, ShieldAlert } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/context/AuthContext";
import type { UserRoleName } from "@/types/auth";

export interface ProtectedRouteProps {
  allowedRoles?: readonly UserRoleName[];
  children: ReactNode;
}

/**
 * UX-level route guard.
 *
 * Security reminder: backend PostgreSQL RBAC & ownership checks remain authoritative.
 * This component only prevents showing wrong-role UI and redirects anonymous users to /login.
 */
export function ProtectedRoute({ allowedRoles, children }: ProtectedRouteProps) {
  const { status, isAuthenticated, user, hasAnyRole } = useAuth();
  const location = useLocation();

  if (status === "loading") {
    return (
      <Card>
        <CardHeader>
          <Skeleton className="h-6 w-48" />
        </CardHeader>
        <CardContent className="space-y-2">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-2/3" />
        </CardContent>
      </Card>
    );
  }

  if (!isAuthenticated || !user) {
    const requestedPath = `${location.pathname}${location.search}`;
    return <Navigate to="/login" replace state={{ from: requestedPath }} />;
  }

  if (allowedRoles && allowedRoles.length > 0 && !hasAnyRole(allowedRoles)) {
    return (
      <Card className="border-destructive/30">
        <CardHeader className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="destructive">
              <ShieldAlert className="size-3" aria-hidden="true" />
              403 — Access Denied
            </Badge>
          </div>
          <CardTitle className="flex items-center gap-2 text-xl">
            <Lock className="size-5 text-destructive" aria-hidden="true" />
            You do not have permission to open this page
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Alert variant="destructive">
            <AlertTitle>Role Required</AlertTitle>
            <AlertDescription>
              This section requires one of the following roles:{" "}
              <strong>{allowedRoles.join(", ")}</strong>. Your active roles:{" "}
              <strong>
                {user.roles.length > 0 ? user.roles.join(", ") : "none"}
              </strong>
              .
            </AlertDescription>
          </Alert>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link to="/profile">Go to My Profile</Link>
            </Button>
            <Button asChild>
              <Link to="/">Back to Overview</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return <>{children}</>;
}
