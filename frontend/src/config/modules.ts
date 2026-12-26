import type { LucideIcon } from "lucide-react";
import {
  Activity,
  Droplets,
  ShieldCheck,
  ShoppingBag,
  Store,
  Tractor,
  UserCheck,
} from "lucide-react";

import type { UserRoleName } from "@/types/auth";

export interface PlatformModule {
  id: string;
  path: string;
  title: string;
  shortTitle: string;
  role: string;
  allowedRoles?: readonly UserRoleName[];
  system: "Smart Farm" | "e-AgriMarket" | "Governance";
  phase: "P0 (MVP)" | "P1 (Next)";
  summary: string;
  plannedCapabilities: string[];
  icon: LucideIcon;
}

/** Single source of truth for planned AgriSense module routes & cards. */
export const PLATFORM_MODULES: PlatformModule[] = [
  {
    id: "farmer",
    path: "/farmer",
    title: "Farmer Dashboard",
    shortTitle: "Farmer",
    role: "Farmer",
    allowedRoles: ["farmer"],
    system: "Smart Farm",
    phase: "P0 (MVP)",
    summary: "Manage farms, plots, crop records, produce listings, and sales orders.",
    plannedCapabilities: [
      "Farm and plot registration (owned records only)",
      "Crop sowing & expected harvest tracking (P1)",
      "Draft produce listings generated from harvest records (P1)",
      "Quick summary of active devices and incoming orders",
    ],
    icon: Tractor,
  },
  {
    id: "smart-farm",
    path: "/smart-farm",
    title: "Smart Farm Monitoring",
    shortTitle: "Smart Farm",
    role: "Farmer",
    allowedRoles: ["farmer"],
    system: "Smart Farm",
    phase: "P0 (MVP)",
    summary: "Live soil moisture, temperature, humidity, and tank water-level readings.",
    plannedCapabilities: [
      "Device registration with unique credentials (SIM vs. ESP32)",
      "Clear SIMULATED badge for Python MQTT simulator readings",
      "Online/offline status via MQTT heartbeat & Last Will",
      "Historical sensor charts and threshold alerts (P1)",
    ],
    icon: Activity,
  },
  {
    id: "irrigation",
    path: "/irrigation",
    title: "Irrigation Management",
    shortTitle: "Irrigation",
    role: "Farmer",
    allowedRoles: ["farmer"],
    system: "Smart Farm",
    phase: "P0 (MVP)",
    summary: "Safety-guarded pump commands, acknowledgements, and emergency stop.",
    plannedCapabilities: [
      "Command ID, expiry window, and max run duration checks",
      "Tank low-water interlock preventing dry-running",
      "Shows ON only after device acknowledgement",
      "Manual override and emergency stop; automation disabled until hardware tests",
    ],
    icon: Droplets,
  },
  {
    id: "marketplace",
    path: "/marketplace",
    title: "e-AgriMarket",
    shortTitle: "Marketplace",
    role: "Public / All",
    system: "e-AgriMarket",
    phase: "P0 (MVP)",
    summary: "Browse farm produce, tools, equipment, and IoT items in INR (₹).",
    plannedCapabilities: [
      "Keyword search, category, INR price, unit, and location filters",
      "Transparent units (kg, quintal, tonne, bag with weight, litre, piece)",
      "Regulated inputs (seeds/fertilizers/pesticides) gated behind licence checks",
    ],
    icon: Store,
  },
  {
    id: "vendor",
    path: "/vendor",
    title: "Vendor Dashboard",
    shortTitle: "Vendor",
    role: "Agricultural Vendor",
    allowedRoles: ["vendor"],
    system: "e-AgriMarket",
    phase: "P0 (MVP)",
    summary: "Manage input listings, validated photos, stock levels, and orders.",
    plannedCapabilities: [
      "Create, edit, and deactivate product listings (own items only)",
      "Transactional inventory management (never below zero)",
      "Order workflow: PENDING → ACCEPTED → PACKED → SHIPPED → COMPLETED",
      "Licence document verification tracking (P1)",
    ],
    icon: ShoppingBag,
  },
  {
    id: "buyer",
    path: "/buyer",
    title: "Buyer Dashboard",
    shortTitle: "Buyer",
    role: "Buyer",
    allowedRoles: ["buyer"],
    system: "e-AgriMarket",
    phase: "P0 (MVP)",
    summary: "Manage cart, delivery addresses, multi-seller orders, and tracking.",
    plannedCapabilities: [
      "Server-verified INR prices and atomic multi-seller checkout",
      "Cash on Delivery / test-mode checkout in MVP (webhooks in P1)",
      "Order status tracking and verified-buyer-only reviews (P1)",
    ],
    icon: UserCheck,
  },
  {
    id: "admin",
    path: "/admin",
    title: "Admin Dashboard",
    shortTitle: "Admin",
    role: "Administrator",
    allowedRoles: ["admin"],
    system: "Governance",
    phase: "P1 (Next)",
    summary: "Seller verification, listing moderation, disputes, and audit logs.",
    plannedCapabilities: [
      "Approve/suspend seller accounts and regulated input licences",
      "Moderate listings and resolve buyer/seller complaints",
      "Immutable audit logs (reason required for private farm data access)",
    ],
    icon: ShieldCheck,
  },
];
