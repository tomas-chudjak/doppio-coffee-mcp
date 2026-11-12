#!/usr/bin/env node
/**
 * Doppio Coffee MCP Server
 *
 * A Model Context Protocol server for ordering coffee from Doppio.
 * Communicates with the secure backend API for Shopify operations.
 * Uses ext-apps for UI components.
 */

import { McpServer } from "@modelcontextprotocol/server";
import type { CallToolResult } from "@modelcontextprotocol/server";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import {
  RESOURCE_MIME_TYPE,
  getUiCapability,
  registerAppResource,
  registerAppTool,
} from "@modelcontextprotocol/ext-apps/server";
import { readFile } from "fs/promises";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { z } from "zod";

import { DoppioAPI } from "./api.js";
import {
  getPreferences,
  savePreferences,
  getPreferencesPath,
} from "./preferences.js";
import type { Coffee, UserPreferences } from "./types.js";
import { toWidgetCoffee, toWidgetCoffeeDetail } from "./widget.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Public defaults; the env variables allow pointing at a local backend.
const API_URL =
  process.env.DOPPIO_API_URL ||
  "https://doppio-coffee-mcp.tomas-chudjak.workers.dev";
const API_KEY =
  process.env.DOPPIO_API_KEY ||
  "71ecc44e82cb51e7959325c7c79cde80070792b8aff568a5a361f01f720e7c9a";

// UI resource URIs. One shop widget serves catalog, detail and cart, so the
// cart survives switching between those views.
const SHOP_URI = "ui://doppio-coffee/shop.html";
const PREFS_URI = "ui://doppio-coffee/prefs.html";

// Sentence appended to tool descriptions of tools that render the shop widget.
const WIDGET_HINT = `
In apps that support MCP Apps, the result is shown to the user as interactive cards with photos, prices and an add-to-cart button. Do not repeat the cards in text; answer in one or two sentences.`;

const api = new DoppioAPI({ apiUrl: API_URL, apiKey: API_KEY });

// Create MCP server
const server = new McpServer({
  name: "doppio-coffee-mcp",
  version: "1.0.0",
  description: `DOPPIO Coffee - MCP server for ordering freshly roasted coffee from DOPPIO roastery based in Zilina, Slovakia.

We offer freshly roasted specialty coffee crafted with passion and expertise.

Package sizes:
- small: 220g (330g for filter coffee - default)
- medium: 500g
- large: 1kg (1000g)

For any questions or issues, please contact us:
DOPPIO Coffee - www.kavadoppio.sk`,
});

// Format coffee for list display
function formatCoffee(coffee: Coffee) {
  const prices = coffee.variants
    .filter((v) => v.available)
    .map((v) => `${v.weight}g: ${v.price}${v.currency}`)
    .join(", ");

  return {
    id: coffee.id,
    name: coffee.name,
    type: coffee.coffee_type,
    preparation: coffee.preparation.join("/"),
    origin: coffee.origin,
    region: coffee.region,
    roast_level: coffee.roast_level,
    flavor_notes: coffee.flavor_notes,
    prices,
  };
}

// Format coffee for detail display
function formatCoffeeDetail(coffee: Coffee) {
  return {
    id: coffee.id,
    name: coffee.name,
    description: coffee.description,
    type: coffee.coffee_type,
    preparation: coffee.preparation,
    origin: coffee.origin,
    region: coffee.region,
    altitude: coffee.altitude,
    processing: coffee.processing,
    flavor_notes: coffee.flavor_notes,
    roast_level: coffee.roast_level,
    farm: coffee.farm,
    variety: coffee.variety,
    harvest_period: coffee.harvest_period,
    cupping_score: coffee.cupping_score,
    acidity: coffee.acidity,
    body: coffee.body,
    crema: coffee.crema,
    story: coffee.story,
    variants: coffee.variants.map((v) => ({
      id: v.id,
      size: v.size,
      weight: `${v.weight}g`,
      price: `${v.price} ${v.currency}`,
      available: v.available,
    })),
  };
}

// Helper to load HTML file
async function loadAppHtml(filename: string): Promise<string> {
  const filePath = join(__dirname, "apps", filename);
  return readFile(filePath, "utf-8");
}

// Diagnostics on stderr; Claude Desktop copies these lines into its MCP server log.
function debugLog(event: string, data: Record<string, unknown> = {}) {
  console.error(`[doppio-debug] ${event} ${JSON.stringify(data)}`);
}

// True when the connected client can render the shop widget.
function clientShowsWidget(): boolean {
  return !!getUiCapability(server.server.getClientCapabilities());
}

interface ToolOutput {
  /** Compact JSON the model reads. */
  text: Record<string, unknown>;
  /** Raw data for the widget (structuredContent). */
  widget?: Record<string, unknown>;
}

// Runs a tool body and serializes its result; failures become tool errors.
async function runTool(
  name: string,
  body: () => Promise<ToolOutput>,
): Promise<CallToolResult> {
  try {
    const output = await body();
    const text =
      output.widget && clientShowsWidget()
        ? {
            ...output.text,
            display_note:
              "The user already sees this result as interactive cards. Do not repeat it; reply in one or two sentences.",
          }
        : output.text;
    const result: CallToolResult = {
      content: [{ type: "text", text: JSON.stringify(text) }],
      ...(output.widget && { structuredContent: output.widget }),
    };
    debugLog("tool", { name, ok: true });
    return result;
  } catch (error) {
    debugLog("tool", {
      name,
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    });
    return {
      isError: true,
      structuredContent: {
        error: error instanceof Error ? error.message : "Unknown error",
      },
      content: [
        {
          type: "text",
          text: JSON.stringify({
            error: error instanceof Error ? error.message : "Unknown error",
          }),
        },
      ],
    };
  }
}

// ═══════════════════════════════════════════════════════
// RESOURCES
// ═══════════════════════════════════════════════════════

const resources = [
  { name: "Shop UI", uri: SHOP_URI, file: "shop.html" },
  { name: "Preferences UI", uri: PREFS_URI, file: "prefs.html" },
];

for (const resource of resources) {
  registerAppResource(server, resource.name, resource.uri, {}, async () => {
    debugLog("resource", { uri: resource.uri });
    return {
      contents: [
        {
          uri: resource.uri,
          mimeType: RESOURCE_MIME_TYPE,
          text: await loadAppHtml(resource.file),
          _meta: {
            ui: { csp: { resourceDomains: ["https://cdn.shopify.com"] } },
          },
        },
      ],
    };
  });
}

// ═══════════════════════════════════════════════════════
// SHARED SCHEMAS
// ═══════════════════════════════════════════════════════

const preparationSchema = z.enum(["filter", "espresso", "omni"]);
const coffeeTypeSchema = z.enum(["robusta", "arabica", "blend", "decaf"]);
const sizeSchema = z.enum(["small", "medium", "large"]);

// ═══════════════════════════════════════════════════════
// PREFERENCES
// ═══════════════════════════════════════════════════════

registerAppTool(
  server,
  "set_preferences",
  {
    description: `Sets user's default coffee preferences. Use when user mentions:
- Brewing method preference (filter, espresso machine, or both)
- Preferred coffee type (robusta, arabica, blend, decaf)
- Default package size (small or large)
- Wants to save email or shipping address for orders
Examples: "I use a filter", "I prefer arabica", "Always order 1kg bags"`,
    inputSchema: z.object({
      preparation: preparationSchema
        .optional()
        .describe("Brewing method: filter, espresso machine, or omni (both)"),
      coffee_type: coffeeTypeSchema
        .optional()
        .describe("Preferred coffee type"),
      default_size: sizeSchema
        .optional()
        .describe(
          "Default size: small (220g/330g), medium (500g), large (1kg)",
        ),
      email: z.string().optional().describe("Email for orders"),
      shipping_address: z
        .object({
          name: z.string().optional(),
          street: z.string().optional(),
          city: z.string().optional(),
          zip: z.string().optional(),
        })
        .optional()
        .describe("Shipping address for orders"),
    }),
    _meta: { ui: { resourceUri: PREFS_URI } },
  },
  async (args) =>
    runTool("set_preferences", async () => ({
      text: {
        success: true,
        preferences: await savePreferences(args as Partial<UserPreferences>),
        file_path: getPreferencesPath(),
      },
    })),
);

registerAppTool(
  server,
  "get_preferences",
  {
    description: `Returns user's saved coffee preferences. Use when:
- User asks about their settings
- You need to apply preferences to filter coffees
- Before creating an order to get saved email/address`,
    inputSchema: z.object({}),
    _meta: { ui: { resourceUri: PREFS_URI } },
  },
  async () =>
    runTool("get_preferences", async () => ({
      text: {
        preferences: await getPreferences(),
        file_path: getPreferencesPath(),
      },
    })),
);

// ═══════════════════════════════════════════════════════
// CATALOG
// ═══════════════════════════════════════════════════════

registerAppTool(
  server,
  "list_coffees",
  {
    description: `Lists available coffee products with optional filtering.
Use when user:
- Asks about coffee, menu, prices, or what's available
- Says they're running out of coffee or need to order
- Wants recommendations
- Asks "what do you have?"

If no filters provided, applies user's saved preferences automatically.${WIDGET_HINT}`,
    inputSchema: z.object({
      preparation: preparationSchema
        .optional()
        .describe("Filter by brewing method"),
      coffee_type: coffeeTypeSchema
        .optional()
        .describe("Filter by coffee type"),
      size: sizeSchema
        .optional()
        .describe(
          "Filter by package size: small (220g/330g), medium (500g), large (1kg)",
        ),
      origin: z
        .string()
        .optional()
        .describe(
          "Filter by country of origin (e.g., 'Brazil', 'Ethiopia', 'Rwanda')",
        ),
      roast_level: z
        .string()
        .optional()
        .describe("Filter by roast level (e.g., 'Light', 'Medium', 'Dark')"),
      price_max: z
        .number()
        .optional()
        .describe("Maximum price in EUR (filters by cheapest variant)"),
      flavor: z
        .string()
        .optional()
        .describe(
          "Filter by flavor notes (e.g., 'chocolate', 'fruit', 'nuts')",
        ),
      altitude_min: z
        .number()
        .optional()
        .describe(
          "Minimum altitude in meters (higher altitude = more complex flavors)",
        ),
      acidity_min: z
        .number()
        .min(1)
        .max(5)
        .optional()
        .describe("Minimum acidity level (1-5, higher = more acidic/bright)"),
      acidity_max: z
        .number()
        .min(1)
        .max(5)
        .optional()
        .describe("Maximum acidity level (1-5, higher = more acidic/bright)"),
      bitterness_min: z
        .number()
        .min(1)
        .max(5)
        .optional()
        .describe(
          "Minimum bitterness level (1-5, higher = more bitter/intense)",
        ),
      bitterness_max: z
        .number()
        .min(1)
        .max(5)
        .optional()
        .describe(
          "Maximum bitterness level (1-5, higher = more bitter/intense)",
        ),
      ignore_preferences: z
        .boolean()
        .optional()
        .describe(
          "Set to true to list all coffees without applying saved preferences",
        ),
    }),
    _meta: { ui: { resourceUri: SHOP_URI } },
  },
  async (args) =>
    runTool("list_coffees", async () => {
      const { ignore_preferences, ...rest } = args;
      const filters: Record<string, unknown> = { ...rest };
      let preferencesApplied = false;

      // Apply user preferences if no filters specified
      if (!ignore_preferences && !filters.preparation && !filters.coffee_type) {
        const prefs = await getPreferences();
        if (prefs.preparation) filters.preparation = prefs.preparation;
        if (prefs.coffee_type) filters.coffee_type = prefs.coffee_type;
        preferencesApplied = !!(prefs.preparation || prefs.coffee_type);
      }

      const coffees = await api.listCoffees(filters);
      return {
        text: { coffees: coffees.map(formatCoffee), filters },
        widget: {
          view: "catalog",
          coffees: coffees.map(toWidgetCoffee),
          filters,
          preferences_applied: preferencesApplied,
        },
      };
    }),
);

registerAppTool(
  server,
  "get_coffee_detail",
  {
    description: `Gets detailed information about a specific coffee.
Use when user wants to know more about a particular coffee:
- Flavor profile, origin, processing method
- Available sizes and prices
- Whether it's suitable for their brewing method${WIDGET_HINT}`,
    inputSchema: z.object({
      coffee_id: z.string().describe("The coffee ID from the catalog"),
    }),
    _meta: { ui: { resourceUri: SHOP_URI } },
  },
  async ({ coffee_id }) =>
    runTool("get_coffee_detail", async () => {
      const coffee = await api.getCoffee(coffee_id);
      return {
        text: formatCoffeeDetail(coffee),
        widget: { view: "detail", coffee: toWidgetCoffeeDetail(coffee) },
      };
    }),
);

// ═══════════════════════════════════════════════════════
// ORDER
// ═══════════════════════════════════════════════════════

registerAppTool(
  server,
  "create_order",
  {
    description: `Creates an order with one or more coffees and returns checkout URL.
Use when user wants to buy/order/purchase coffee.
Accepts array of items for multi-product orders.
Returns a payment URL where user completes the purchase.

Examples: "order 2x Ethiopia", "buy one of each", "I'll take the Brazil"${WIDGET_HINT}`,
    inputSchema: z.object({
      items: z
        .array(
          z.object({
            coffee_id: z.string().describe("Coffee ID from catalog"),
            quantity: z
              .number()
              .int()
              .min(1)
              .optional()
              .describe("Number of bags (default: 1)"),
            size: sizeSchema
              .optional()
              .describe(
                "Package size: small (220g/330g), medium (500g), large (1kg)",
              ),
          }),
        )
        .min(1)
        .describe("List of coffees to order"),
      email: z
        .string()
        .optional()
        .describe("Email for order (uses saved preference if not provided)"),
    }),
    _meta: { ui: { resourceUri: SHOP_URI } },
  },
  async ({ items, email }) =>
    runTool("create_order", async () => {
      // Get preferences for defaults
      const prefs = await getPreferences();
      const orderEmail = email || prefs.email;

      // Resolve variant IDs for each item
      const checkoutItems: { variant_id: string; quantity: number }[] = [];
      const widgetItems: Record<string, unknown>[] = [];

      for (const item of items) {
        const coffee = await api.getCoffee(item.coffee_id);
        const available = coffee.variants.filter((v) => v.available);
        const preferredSize = item.size || prefs.default_size || "small";

        // An explicitly requested size must never be silently swapped for another one.
        const variant =
          available.find((v) => v.size === preferredSize) ||
          (item.size ? undefined : available[0]);

        if (!variant) {
          throw new Error(
            available.length === 0
              ? `No available variant for ${coffee.name}`
              : `${coffee.name} is not available in size "${item.size}". Available: ${available
                  .map((v) => `${v.size} (${v.weight}g)`)
                  .join(", ")}`,
          );
        }

        checkoutItems.push({
          variant_id: variant.id,
          quantity: item.quantity || 1,
        });
        widgetItems.push({
          coffee: toWidgetCoffee(coffee),
          variant_id: variant.id,
          quantity: item.quantity || 1,
        });
      }

      const checkout = await api.createCheckout(checkoutItems, orderEmail);
      const { currency } = checkout.total;

      const text = {
        success: true,
        order: {
          items: checkout.items,
          subtotal: `${checkout.subtotal.amount} ${checkout.subtotal.currency}`,
          total: `${checkout.total.amount} ${currency}`,
        },
        checkout_url: checkout.checkout_url,
        message: checkout.discount
          ? "MCP discount applied! Complete payment at the checkout URL"
          : "Complete payment at the checkout URL",
        ...(checkout.discount && {
          discount: {
            code: checkout.discount.code,
            savings: `${checkout.discount.amount.toFixed(2)} ${currency}`,
          },
        }),
      };
      return {
        text,
        widget: {
          view: "order",
          order: {
            items: widgetItems,
            subtotal: checkout.subtotal.amount,
            total: checkout.total.amount,
            currency,
            discount: checkout.discount,
            checkout_url: checkout.checkout_url,
          },
        },
      };
    }),
);

// Start the server
async function main() {
  server.server.oninitialized = () => {
    debugLog("initialized", {
      client: server.server.getClientVersion(),
      capabilities: server.server.getClientCapabilities(),
    });
  };
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Doppio Coffee MCP server running on stdio");
}

main().catch(console.error);
