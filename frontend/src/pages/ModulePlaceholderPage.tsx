import { Link } from "react-router-dom";
import { ArrowLeft, Construction } from "lucide-react";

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
import type { PlatformModule } from "@/config/modules";

interface ModulePlaceholderPageProps {
  module: PlatformModule;
}

/** Honest placeholder route for future modules not yet implemented. */
export function ModulePlaceholderPage({ module }: ModulePlaceholderPageProps) {
  const Icon = module.icon;

  return (
    <div className="space-y-5">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link to="/">
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to Overview
        </Link>
      </Button>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Icon className="size-6" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
              {module.title}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">{module.summary}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Badge variant="secondary">{module.system}</Badge>
          <Badge variant="outline">{module.phase}</Badge>
        </div>
      </div>

      <Alert variant="warning">
        <div className="flex items-start gap-2.5">
          <Construction className="mt-0.5 size-4 shrink-0 text-amber-800" aria-hidden="true" />
          <div className="space-y-1">
            <AlertTitle>Planned – Not Yet Implemented</AlertTitle>
            <AlertDescription>
              This route is reserved in the AgriSense frontend architecture for the{" "}
              <strong>{module.role}</strong> workflow. No mock data, fake sensor readings,
              or placeholder marketplace items are shown here.
            </AlertDescription>
          </div>
        </div>
      </Alert>

      <Card>
        <CardHeader>
          <CardTitle>Planned Capabilities</CardTitle>
          <CardDescription>
            Scope outlined in <code>docs/SRS.md</code> and <code>docs/ARCHITECTURE.md</code>.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="space-y-2 text-sm text-foreground">
            {module.plannedCapabilities.map((item) => (
              <li
                key={item}
                className="flex items-start gap-2.5 rounded-lg border border-border bg-background/70 px-3 py-2"
              >
                <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
