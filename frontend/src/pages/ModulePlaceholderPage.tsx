import { Construction } from "lucide-react";

import { PageHeader } from "@/components/layout/PageHeader";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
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
  return (
    <div className="space-y-5">
      <PageHeader
        title={module.title}
        description={module.summary}
        icon={module.icon}
        backLink={{ to: "/", label: "Back to Overview" }}
        badges={
          <>
            <Badge variant="secondary">{module.system}</Badge>
            <Badge variant="outline">{module.phase}</Badge>
          </>
        }
      />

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
