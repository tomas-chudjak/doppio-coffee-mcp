/**
 * Data for the MCP Apps widget (structuredContent).
 *
 * The model keeps getting the compact text output from server.ts; these shapes
 * are only for the shop UI, so values stay raw (numbers, arrays) and the widget
 * does all formatting.
 */

import type { Coffee } from "./types.js";

// Card colors per coffee (proposal from the design handoff, waiting for owner sign-off).
const ACCENT_COLORS: Record<string, string> = {
  "dolce vita": "#FFD400",
  "crema carino": "#70C3E0",
  armonia: "#D282D9",
  "bacio di sole": "#FDE04C",
};
const DEFAULT_ACCENT = "#FFFAEB";

export interface WidgetVariant {
  id: string;
  size: "small" | "medium" | "large";
  grams: number;
  price: number;
  available: boolean;
}

export interface WidgetCoffee {
  id: string;
  name: string;
  type: string;
  preparation: string[];
  origin: string;
  region: string | null;
  roast_level: string | null;
  flavor_notes: string[];
  image_url: string | null;
  product_url: string | null;
  accent_color: string;
  badge: string | null;
  variants: WidgetVariant[];
}

export interface WidgetCoffeeDetail extends WidgetCoffee {
  description: string;
  story: string | null;
  altitude: string | null;
  processing: string | null;
  acidity: number | null;
  body: string | null;
}

/** "DOPPIO Bacio di Sole 320g" -> "Bacio di Sole" (the weight is shown on the size buttons). */
export function displayName(name: string): string {
  return name
    .replace(/^DOPPIO\s+/i, "")
    .replace(/\s+\d+\s*(g|kg)$/i, "")
    .trim();
}

/** "Honduras, India, Brazília" / "Brazília a India" -> "Honduras, India & Brazília". */
function formatOrigin(origin: string): string {
  const parts = origin
    .split(/\s*,\s*|\s+a\s+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length < 2) return origin.trim();
  return `${parts.slice(0, -1).join(", ")} & ${parts[parts.length - 1]}`;
}

/** Shopify keeps notes as one comma separated string; the widget wants one chip per note. */
function splitNotes(notes: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const note of notes.flatMap((n) => n.split(","))) {
    const clean = note.trim().toLocaleLowerCase("sk");
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      result.push(clean);
    }
  }
  return result;
}

export function toWidgetCoffee(coffee: Coffee): WidgetCoffee {
  const name = displayName(coffee.name);
  return {
    id: coffee.id,
    name,
    type: coffee.coffee_type,
    preparation: coffee.preparation,
    origin: formatOrigin(coffee.origin),
    region: coffee.region ? formatOrigin(coffee.region) : null,
    roast_level: coffee.roast_level,
    flavor_notes: splitNotes(coffee.flavor_notes),
    image_url: coffee.image_url ?? null,
    product_url: coffee.product_url ?? null,
    accent_color: ACCENT_COLORS[name.toLocaleLowerCase("sk")] ?? DEFAULT_ACCENT,
    badge: null,
    variants: coffee.variants
      .map((v) => ({
        id: v.id,
        size: v.size,
        grams: v.weight,
        price: v.price,
        available: v.available,
      }))
      .sort((a, b) => a.grams - b.grams),
  };
}

export function toWidgetCoffeeDetail(coffee: Coffee): WidgetCoffeeDetail {
  return {
    ...toWidgetCoffee(coffee),
    description: coffee.description,
    story: coffee.story,
    altitude: coffee.altitude,
    processing: coffee.processing,
    acidity: coffee.acidity && coffee.acidity >= 1 ? Math.min(coffee.acidity, 5) : null,
    body: coffee.body,
  };
}
