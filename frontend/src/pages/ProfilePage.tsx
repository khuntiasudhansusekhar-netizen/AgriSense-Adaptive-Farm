import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, LogOut, ShieldCheck, UserCircle2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PLATFORM_MODULES } from "@/config/modules";
import { useAuth } from "@/context/AuthContext";

export function ProfilePage() {
  const { user, logout, hasAnyRole } = useAuth();
  const navigate = useNavigate();

  if (!user) return null;

  const accessibleModules = PLATFORM_MODULES.filter(
    (mod) => !mod.allowedRoles || hasAnyRole(mod.allowedRoles),
  );

  async function handleLogout() {
    await logout();
    navigate("/login", { replace: true });
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <UserCircle2 className="size-5 text-primary" aria-hidden="true" />
              <CardTitle className="text-2xl">{user.full_name}</CardTitle>
            </div>
            <CardDescription>
              Authoritative account profile loaded from{" "}
              <code className="font-mono text-xs">GET /api/v1/users/me</code>.
            </CardDescription>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {user.roles.map((role) => (
                <Badge key={role} variant="default" className="capitalize">
                  <ShieldCheck className="size-3" aria-hidden="true" />
                  {role}
                </Badge>
              ))}
              <Badge variant={user.is_active ? "success" : "destructive"}>
                {user.is_active ? "Active" : "Inactive"}
              </Badge>
            </div>
          </div>

          <Button variant="outline" onClick={handleLogout} className="w-fit">
            <LogOut className="size-4" aria-hidden="true" />
            Sign Out
          </Button>
        </CardHeader>

        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-lg border border-border bg-muted/40 p-3">
            <div className="text-xs font-medium text-muted-foreground">Email</div>
            <div className="mt-1 break-all text-sm font-semibold">
              {user.email ?? "Not provided"}
            </div>
            <Badge
              variant={user.email_verified ? "success" : "outline"}
              className="mt-2"
            >
              {user.email_verified ? "Verified" : "Unverified"}
            </Badge>
          </div>

          <div className="rounded-lg border border-border bg-muted/40 p-3">
            <div className="text-xs font-medium text-muted-foreground">Phone</div>
            <div className="mt-1 text-sm font-semibold">
              {user.phone ?? "Not provided"}
            </div>
            <Badge
              variant={user.phone_verified ? "success" : "outline"}
              className="mt-2"
            >
              {user.phone_verified ? "Verified" : "Unverified"}
            </Badge>
          </div>

          <div className="rounded-lg border border-border bg-muted/40 p-3">
            <div className="text-xs font-medium text-muted-foreground">
              Preferred Language
            </div>
            <div className="mt-1 text-sm font-semibold uppercase">
              {user.preferred_lang}
            </div>
          </div>
        </CardContent>
      </Card>

      {(user.farmer_profile || user.vendor_profile || user.buyer_profile) && (
        <div className="grid gap-4 md:grid-cols-3">
          {user.farmer_profile && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Farmer Profile</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 text-sm text-muted-foreground">
                <div>
                  District: {user.farmer_profile.district ?? "Not set"}
                </div>
                <div>State: {user.farmer_profile.state ?? "Not set"}</div>
                <div>
                  Experience:{" "}
                  {user.farmer_profile.farming_experience_yrs ?? "Not set"} yrs
                </div>
              </CardContent>
            </Card>
          )}

          {user.vendor_profile && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Vendor Profile</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 text-sm text-muted-foreground">
                <div className="font-semibold text-foreground">
                  {user.vendor_profile.business_name}
                </div>
                <div>
                  Status:{" "}
                  <Badge variant="warning" className="ml-1">
                    {user.vendor_profile.verification_status}
                  </Badge>
                </div>
                <div>GST: {user.vendor_profile.gst_number ?? "Not set"}</div>
              </CardContent>
            </Card>
          )}

          {user.buyer_profile && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Buyer Profile</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 text-sm text-muted-foreground">
                <div>Type: {user.buyer_profile.buyer_type}</div>
                <div>
                  Organization:{" "}
                  {user.buyer_profile.organization_name ?? "Individual"}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Available Modules for Your Roles</CardTitle>
          <CardDescription>
            Navigation reflects your live database roles; backend checks remain authoritative.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {accessibleModules.map((mod) => (
            <Button key={mod.id} asChild variant="outline" size="sm">
              <Link to={mod.path}>
                {mod.title}
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </Button>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
