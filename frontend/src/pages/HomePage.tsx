import { Link } from "react-router-dom";
import { ArrowRight, Leaf, ShieldCheck, Store } from "lucide-react";

import { BackendStatusCard } from "@/components/status/BackendStatusCard";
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
import { PLATFORM_MODULES } from "@/config/modules";

export function HomePage() {
  return (
    <div className="space-y-6">
      {/* Hero Section */}
      <section className="rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/10 via-card to-accent/40 p-5 shadow-xs sm:p-7">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="default">
            <Leaf className="size-3" aria-hidden="true" />
            Smart Farm + e-AgriMarket
          </Badge>
          <Badge variant="warning">Development Foundation • No Live Field Hardware</Badge>
        </div>

        <h1 className="mt-4 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          AgriSense Adaptive Farm
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-base">
          One integrated platform for Indian farmers combining safety-guarded IoT
          irrigation monitoring with a transparent INR (₹) agricultural marketplace.
          This foundation verifies live frontend-to-backend connectivity before database,
          authentication, IoT simulator, and marketplace modules are built.
        </p>

        <div className="mt-5 flex flex-wrap gap-2.5">
          <Button asChild>
            <Link to="/smart-farm">
              Explore Smart Farm
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </Button>
          <Button asChild variant="outline" className="bg-card">
            <Link to="/marketplace">
              <Store className="size-4" aria-hidden="true" />
              Explore Marketplace
            </Link>
          </Button>
        </div>
      </section>

      {/* Honest Development Notice */}
      <Alert variant="warning">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-amber-800" aria-hidden="true" />
          <div className="space-y-1">
            <AlertTitle>No Simulated Sensor Data or Mock Orders Shown Here</AlertTitle>
            <AlertDescription>
              This Task 2.5 shell displays <strong>only real status</strong> from the
              FastAPI health endpoint. Sensor readings, pump controls, products, and
              authentication will be added in upcoming approved tasks.
            </AlertDescription>
          </div>
        </div>
      </Alert>

      {/* Live Backend Status */}
      <BackendStatusCard />

      {/* Planned Modules Grid */}
      <section className="space-y-3" aria-labelledby="modules-heading">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="modules-heading" className="text-lg font-bold tracking-tight">
              Platform Modules
            </h2>
            <p className="text-sm text-muted-foreground">
              Modular route placeholders ready for upcoming stages.
            </p>
          </div>
          <Badge variant="outline" className="w-fit">
            7 Planned Routes
          </Badge>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {PLATFORM_MODULES.map((mod) => {
            const Icon = mod.icon;
            return (
              <Card
                key={mod.id}
                className="flex flex-col transition-shadow hover:shadow-md"
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-secondary-foreground">
                      <Icon className="size-5" aria-hidden="true" />
                    </div>
                    <Badge variant="warning">Planned</Badge>
                  </div>
                  <CardTitle className="mt-3">{mod.title}</CardTitle>
                  <CardDescription>{mod.summary}</CardDescription>
                </CardHeader>

                <CardContent className="mt-auto flex flex-col gap-3">
                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant="secondary">{mod.system}</Badge>
                    <Badge variant="outline">{mod.role}</Badge>
                    <Badge variant="outline">{mod.phase}</Badge>
                  </div>
                  <Button asChild variant="outline" size="sm" className="w-full justify-between">
                    <Link to={mod.path}>
                      <span>Open module shell</span>
                      <ArrowRight className="size-3.5" aria-hidden="true" />
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>
    </div>
  );
}
