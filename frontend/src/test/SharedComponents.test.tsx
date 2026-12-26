import { fireEvent, render, screen } from "@testing-library/react";
import { Sprout, Tractor } from "lucide-react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { PageHeader } from "@/components/layout/PageHeader";
import { EmptyState } from "@/components/status/EmptyState";
import { Badge } from "@/components/ui/badge";
import { FormField, getFormFieldDescribedBy } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";

describe("Shared Design Parts (Task 4.1)", () => {
  it("renders a responsive Table with headers, rows, and caption", () => {
    render(
      <Table>
        <TableCaption>Sample farm plots</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>Plot Name</TableHead>
            <TableHead>Area</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell>North Plot</TableCell>
            <TableCell>2.5 acres</TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );

    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getByText("Plot Name")).toBeInTheDocument();
    expect(screen.getByText("North Plot")).toBeInTheDocument();
    expect(screen.getByText("2.5 acres")).toBeInTheDocument();
    expect(screen.getByText("Sample farm plots")).toBeInTheDocument();
  });

  it("associates FormField label, helper text, and alert error with control", () => {
    const describedBy = getFormFieldDescribedBy("farm-name", {
      helperText: "Use a clear local name.",
      error: "Farm name is required.",
    });

    render(
      <FormField
        htmlFor="farm-name"
        label="Farm Name"
        helperText="Use a clear local name."
        error="Farm name is required."
        required
      >
        <Input
          id="farm-name"
          aria-invalid={true}
          aria-describedby={describedBy}
        />
      </FormField>,
    );

    const input = screen.getByLabelText(/Farm Name/i);
    expect(input).toHaveAttribute("id", "farm-name");
    expect(input).toHaveAttribute(
      "aria-describedby",
      "farm-name-error farm-name-helper",
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Farm name is required.");
    expect(screen.getByText("Use a clear local name.")).toHaveAttribute(
      "id",
      "farm-name-helper",
    );
  });

  it("supports accessible Select option changes", () => {
    const onChange = vi.fn();
    render(
      <FormField htmlFor="soil-type" label="Soil Type">
        <Select id="soil-type" defaultValue="loamy" onChange={onChange}>
          <option value="loamy">Loamy</option>
          <option value="clay">Clay</option>
        </Select>
      </FormField>,
    );

    const select = screen.getByLabelText("Soil Type") as HTMLSelectElement;
    expect(select.value).toBe("loamy");
    fireEvent.change(select, { target: { value: "clay" } });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(select.value).toBe("clay");
  });

  it("supports accessible Textarea input changes", () => {
    const onChange = vi.fn();
    render(
      <FormField htmlFor="plot-notes" label="Notes">
        <Textarea
          id="plot-notes"
          placeholder="Add irrigation notes"
          onChange={onChange}
        />
      </FormField>,
    );

    const textarea = screen.getByLabelText("Notes") as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: "Drip line installed." } });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(textarea.value).toBe("Drip line installed.");
  });

  it("renders PageHeader with title, description, badges, backLink, and actions", () => {
    render(
      <MemoryRouter>
        <PageHeader
          title="My Farms"
          description="Manage your registered farms and plots."
          icon={Tractor}
          backLink={{ to: "/", label: "Back to Overview" }}
          badges={<Badge variant="secondary">Smart Farm</Badge>}
          actions={<button type="button">Add Farm</button>}
        />
      </MemoryRouter>,
    );

    expect(screen.getByRole("heading", { name: "My Farms" })).toBeInTheDocument();
    expect(screen.getByText("Manage your registered farms and plots.")).toBeInTheDocument();
    expect(screen.getByText("Smart Farm")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Back to Overview/i })).toHaveAttribute(
      "href",
      "/",
    );
    expect(screen.getByRole("button", { name: "Add Farm" })).toBeInTheDocument();
  });

  it("renders EmptyState with both button CTA and link CTA", () => {
    const onAction = vi.fn();
    const { rerender } = render(
      <MemoryRouter>
        <EmptyState
          icon={Sprout}
          title="No farms yet"
          description="Add your first farm to start tracking plots."
          action={{ label: "Create Farm", onClick: onAction }}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText("No farms yet")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Create Farm" }));
    expect(onAction).toHaveBeenCalledTimes(1);

    rerender(
      <MemoryRouter>
        <EmptyState
          title="Browse products"
          description="Explore available items in the marketplace."
          action={{ label: "Go to Marketplace", to: "/marketplace" }}
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: "Go to Marketplace" })).toHaveAttribute(
      "href",
      "/marketplace",
    );
  });
});
