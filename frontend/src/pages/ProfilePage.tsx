import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, LogOut, ShieldCheck, UserCircle2 } from "lucide-react";

import { PageHeader } from "@/components/layout/PageHeader";
import { EmptyState } from "@/components/status/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PLATFORM_MODULES } from "@/config/modules";
import { useAuth } from "@/context/AuthContext";

export function ProfilePage() {
  const { user, logout, hasAnyRole } = useAuth();
  const navigate = useNavigate();

  if (!user) return null;

  const accessibleModules = PLATFORM_MODULES.filter(
    (mod) => !mod.allowedRoles || hasAnyRole(mod.allowedRoles),
  );
  const hasRoleProfile = Boolean(
    user.farmer_profile || user.vendor_profile || user.buyer_profile,
  );

  async function handleLogout() {
    await logout();
    navigate("/login", { replace: true });
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <PageHeader
            title={user.full_name}
            icon={UserCircle2}
            description={
              <>
                Authoritative account profile loaded from{" "}
                <code className="font-mono text-xs">GET /api/v1/users/me</code>.
              </>
            }
            badges={
              <>
                {user.roles.map((role) => (
                  <Badge key={role} variant="default" className="capitalize">
                    <ShieldCheck className="size-3" aria-hidden="true" />
                    {role}
                  </Badge>
                ))}
                <Badge variant={user.is_active ? "success" : "destructive"}>
                  {user.is_active ? "Active" : "Inactive"}
                </Badge>
              </>
            }
            actions={
              <Button variant="outline" onClick={handleLogout} size="sm">
                <LogOut className="size-4" aria-hidden="true" />
                Sign Out
              </Button>
            }
          />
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

      {hasRoleProfile ? (
        <div className="grid gap-4 md:grid-cols-3">
          {user.farmer_profile && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Farmer Profile</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 text-sm text-muted-foreground">
                <div>District: {user.farmer_profile.district ?? "Not set"}</div>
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
      ) : (
        <EmptyState
          icon={UserCircle2}
          title="No role profile summary available"
          description="Your account currently has no farmer, vendor, or buyer profile record."
          action={{ label: "Browse Marketplace", to: "/marketplace", variant: "outline" }}
        />
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Available Modules for Your Roles</CardTitle>
          <CardDescription>
            Navigation reflects your live database roles; backend checks remain authoritative.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Module</TableHead>
                <TableHead>System</TableHead>
                <TableHead>Phase</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {accessibleModules.map((mod) => (
                <TableRow key={mod.id}>
                  <TableCell className="font-medium">{mod.title}</TableCell>
                  <TableCell>
                    <Badge variant="secondary">{mod.system}</Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">{mod.phase}</Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button asChild variant="outline" size="sm">
                      <Link to={mod.path}>
                        Open
                        <ArrowRight className="size-3.5" aria-hidden="true" />
                      </Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
