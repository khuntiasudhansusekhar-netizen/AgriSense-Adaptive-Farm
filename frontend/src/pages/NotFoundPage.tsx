import { Link } from "react-router-dom";
import { ArrowLeft, Compass } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-lg py-8">
      <Card className="text-center">
        <CardHeader className="items-center">
          <div className="flex size-12 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
            <Compass className="size-6" aria-hidden="true" />
          </div>
          <CardTitle className="mt-2 text-xl">404 — Page Not Found</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            The route you opened does not exist in the AgriSense frontend shell.
          </p>
          <Button asChild>
            <Link to="/">
              <ArrowLeft className="size-4" aria-hidden="true" />
              Return to Overview
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
