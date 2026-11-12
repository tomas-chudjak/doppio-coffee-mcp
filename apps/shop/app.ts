/**
 * DOPPIO predajný widget (MCP Apps).
 *
 * Jeden widget pre list_coffees, get_coffee_detail a create_order. Zobrazenia
 * ponuka, detail a košík sa prepínajú v tom istom okne, takže košík (stav
 * widgetu) prežije prechod medzi nimi. Dáta prichádzajú v structuredContent.
 */
import { App } from "@modelcontextprotocol/ext-apps";
import logoSvg from "./logo.svg?raw";

// ---------- Typy dát zo servera (src/widget.ts) ----------

interface Variant {
  id: string;
  size: "small" | "medium" | "large";
  grams: number;
  price: number;
  available: boolean;
}

interface Coffee {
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
  variants: Variant[];
}

interface CoffeeDetail extends Coffee {
  description: string;
  story: string | null;
  altitude: string | null;
  processing: string | null;
  acidity: number | null;
  body: string | null;
}

interface Catalog {
  coffees: Coffee[];
  filters: Record<string, unknown>;
  preferences_applied: boolean;
}

interface OrderResult {
  items: { coffee: Coffee; variant_id: string; quantity: number }[];
  subtotal: number;
  total: number;
  currency: string;
  discount: { code: string; amount: number } | null;
  checkout_url: string;
}

interface CartLine {
  coffee: Coffee;
  variantId: string;
  quantity: number;
}

type View = "loading" | "catalog" | "detail" | "cart" | "error";

interface ToolResultLike {
  isError?: boolean;
  structuredContent?: unknown;
}

// ---------- Stav ----------

const CARD_LIMIT = 4;
const ADDED_FLASH_MS = 1500;

const state = {
  view: "loading" as View,
  catalog: null as Catalog | null,
  showAll: false,
  selected: new Map<string, string>(), // coffeeId -> variantId
  detail: null as CoffeeDetail | null,
  detailVariant: null as string | null,
  detailQty: 1,
  storyOpen: false,
  cart: [] as CartLine[],
  order: null as (OrderResult & { signature: string }) | null,
  added: new Set<string>(), // variantId s práve zobrazeným „Pridané“
  checkingOut: false,
  checkoutFallbackUrl: null as string | null,
  error: null as { message: string; retry: () => void } | null,
  initialTool: { name: "list_coffees", args: {} as Record<string, unknown> },
};

// ---------- Formátovanie ----------

const eur = new Intl.NumberFormat("sk-SK", { style: "currency", currency: "EUR" });
const formatPrice = (value: number) => eur.format(value);
const formatWeight = (grams: number) =>
  grams >= 1000 ? `${String(grams / 1000).replace(".", ",")} kg` : `${grams} g`;
const perKg = (v: Variant) => v.price / (v.grams / 1000);

function plural(n: number, one: string, few: string, many: string): string {
  if (n === 1) return `${n} ${one}`;
  if (n >= 2 && n <= 4) return `${n} ${few}`;
  return `${n} ${many}`;
}
const coffeesCount = (n: number) => plural(n, "káva", "kávy", "káv");
const itemsCount = (n: number) => plural(n, "položka", "položky", "položiek");

const TYPE_LABELS: Record<string, string> = {
  blend: "Blend",
  arabica: "Arabika",
  robusta: "Robusta",
  decaf: "Bez kofeínu",
};
const PREPARATION_LABELS: Record<string, string> = {
  espresso: "Espresso",
  filter: "Filter",
  omni: "Espresso aj filter",
};
const BODY_LABELS: Record<string, { label: string; level: number }> = {
  Light: { label: "Ľahké", level: 1 },
  Medium: { label: "Stredné", level: 3 },
  Full: { label: "Plné", level: 5 },
};
const ACIDITY_LABELS = ["", "veľmi nízka", "nízka", "stredná", "vysoká", "veľmi vysoká"];

const typeLabel = (type: string) => TYPE_LABELS[type] ?? type;
const roastLabel = (roast: string | null) => (roast ? `${roast} praženie` : null);

function eyebrow(coffee: Coffee, withPreparation = false): string {
  const parts = [typeLabel(coffee.type)];
  if (withPreparation && coffee.preparation.length) {
    parts.push(coffee.preparation.map((p) => PREPARATION_LABELS[p] ?? p).join(" / "));
  }
  const roast = roastLabel(coffee.roast_level);
  if (roast) parts.push(roast);
  return parts.join(" · ");
}

function formatAltitude(raw: string): string {
  const range = raw.match(/(\d+)\s*[-–]\s*(\d+)/);
  if (range) return `${range[1]} – ${range[2]} m n. m.`;
  const single = raw.match(/(\d+)/);
  return single ? `${single[1]} m n. m.` : raw;
}

const esc = (value: unknown) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!,
  );

// ---------- Varianty a košík ----------

function defaultVariant(coffee: Coffee): Variant | undefined {
  const available = coffee.variants.filter((v) => v.available);
  return (available.length ? available : coffee.variants).at(-1);
}

function selectedVariant(coffee: Coffee, chosenId?: string | null): Variant | undefined {
  return coffee.variants.find((v) => v.id === chosenId) ?? defaultVariant(coffee);
}

function priceNote(coffee: Coffee, variant: Variant): string {
  if (coffee.variants.length === 1) return "jediné balenie";
  const available = coffee.variants.filter((v) => v.available);
  if (!variant.available || available.length < 2) return "";
  const best = Math.min(...available.map(perKg));
  return perKg(variant) <= best + 1e-9 ? "najvýhodnejšie balenie" : "";
}

const cartCount = () => state.cart.reduce((sum, line) => sum + line.quantity, 0);
const cartSubtotal = () =>
  state.cart.reduce((sum, line) => {
    const variant = line.coffee.variants.find((v) => v.id === line.variantId);
    return sum + (variant ? variant.price * line.quantity : 0);
  }, 0);
const cartSignature = (lines: { variantId: string; quantity: number }[]) =>
  JSON.stringify(
    lines.map((l) => [l.variantId, l.quantity]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
  );

function addToCart(coffee: Coffee, variantId: string, quantity: number) {
  const line = state.cart.find((l) => l.variantId === variantId);
  if (line) line.quantity += quantity;
  else state.cart.push({ coffee, variantId, quantity });
  state.added.add(variantId);
  setTimeout(() => {
    state.added.delete(variantId);
    render();
  }, ADDED_FLASH_MS);
}

// ---------- Spoločné kúsky HTML ----------

function mediaHtml(coffee: Coffee, className = "dp-media", badge?: string | null): string {
  const image = coffee.image_url
    ? `<img src="${esc(coffee.image_url)}" alt="${esc(coffee.name)}" loading="lazy">`
    : "";
  return `
    <div class="${className}${coffee.image_url ? "" : " dp-media--fallback"}" style="background:${esc(coffee.accent_color)}">
      ${badge ? `<span class="dp-badge">${esc(badge)}</span>` : ""}
      ${image}
      <span class="dp-media-fallback" aria-hidden="${coffee.image_url ? "true" : "false"}">${esc(coffee.name)}</span>
    </div>`;
}

function chipsHtml(notes: string[]): string {
  if (!notes.length) return "";
  return `<div class="dp-chips">${notes.map((n) => `<span class="dp-chip">${esc(n)}</span>`).join("")}</div>`;
}

function sizesHtml(coffee: Coffee, variant: Variant | undefined, action: string, withPrices: boolean): string {
  return `
    <div class="dp-sizes${withPrices ? " dp-sizes--detail" : ""}" role="group" aria-label="Veľkosť balenia">
      ${coffee.variants
        .map(
          (v) => `
        <button type="button" class="dp-btn dp-size" data-action="${action}" data-coffee="${esc(coffee.id)}"
          data-variant="${esc(v.id)}" aria-pressed="${v.id === variant?.id}" ${v.available ? "" : "disabled"}>
          ${formatWeight(v.grams)}${withPrices ? `<small>${formatPrice(v.price)}</small>` : ""}
        </button>`,
        )
        .join("")}
    </div>`;
}

function addButtonHtml(coffee: Coffee, variant: Variant | undefined, wide: boolean): string {
  const soldOut = !variant || !variant.available;
  const added = variant && state.added.has(variant.id);
  const label = soldOut ? "Vypredané" : added ? "Pridané" : "Pridať do košíka";
  return `
    <button type="button" class="dp-btn dp-cta${wide ? " dp-cta--wide" : ""}" data-action="add"
      data-coffee="${esc(coffee.id)}" data-variant="${esc(variant?.id ?? "")}" ${soldOut ? "disabled" : ""}>${label}</button>`;
}

function cartLinkHtml(): string {
  const count = cartCount();
  return count
    ? `<button type="button" class="dp-link" data-action="cart">Košík · ${itemsCount(count)}</button>`
    : "";
}

// ---------- Ponuka ----------

function filterSummary(catalog: Catalog): string {
  const parts: string[] = [];
  const { preparation, coffee_type } = catalog.filters;
  if (typeof preparation === "string") parts.push(PREPARATION_LABELS[preparation] ?? preparation);
  if (typeof coffee_type === "string") parts.push(typeLabel(coffee_type));
  parts.push(coffeesCount(catalog.coffees.length));
  return parts.join(" · ");
}

const isFiltered = (catalog: Catalog) =>
  catalog.preferences_applied || Object.values(catalog.filters).some((v) => v !== undefined && v !== null);

function cardHtml(coffee: Coffee, badge: string | null): string {
  const variant = selectedVariant(coffee, state.selected.get(coffee.id));
  const note = variant ? priceNote(coffee, variant) : "";
  return `
    <article class="dp-card">
      ${mediaHtml(coffee, "dp-media", badge ?? coffee.badge)}
      <div class="dp-body">
        <div class="dp-titles">
          <div class="dp-eyebrow">${esc(eyebrow(coffee))}</div>
          <h3 class="dp-name">${esc(coffee.name)}</h3>
          <div class="dp-origin">${esc(coffee.origin)}</div>
        </div>
        ${chipsHtml(coffee.flavor_notes.slice(0, 3))}
        <div class="dp-spacer"></div>
        ${sizesHtml(coffee, variant, "size", false)}
        ${
          variant
            ? `<div class="dp-price-row">
                <div class="dp-price">${formatPrice(variant.price)}</div>
                <div class="dp-perkg">${formatPrice(perKg(variant))} / kg${note ? `<br>${note}` : ""}</div>
              </div>`
            : ""
        }
        ${addButtonHtml(coffee, variant, true)}
        <button type="button" class="dp-link" data-action="detail" data-coffee="${esc(coffee.id)}">Detail kávy</button>
      </div>
    </article>`;
}

function catalogHtml(catalog: Catalog): string {
  const filtered = isFiltered(catalog);
  const head = `
    <header class="dp-head">
      <span class="dp-logo" role="img" aria-label="DOPPIO">${logoSvg}</span>
      <div class="dp-head-text">
        ${catalog.preferences_applied ? `<div class="dp-eyebrow">Podľa vašich preferencií</div>` : ""}
        <div class="dp-head-summary">${esc(filtered ? filterSummary(catalog) : coffeesCount(catalog.coffees.length))}</div>
      </div>
    </header>`;

  if (!catalog.coffees.length) {
    return `${head}
      <div class="dp-state">
        <p>Tomuto filtru nič nezodpovedá.</p>
        <button type="button" class="dp-btn dp-secondary" data-action="all">Zobraziť všetky kávy</button>
      </div>`;
  }

  const visible = state.showAll ? catalog.coffees : catalog.coffees.slice(0, CARD_LIMIT);
  const hidden = catalog.coffees.length - visible.length;
  const cards = visible
    .map((coffee, i) =>
      cardHtml(coffee, i === 0 && catalog.preferences_applied ? "Najbližšie k vašej chuti" : null),
    )
    .join("");

  return `${head}
    <div class="dp-grid">${cards}</div>
    ${
      hidden > 0
        ? `<button type="button" class="dp-btn dp-secondary" data-action="more">Zobraziť ďalšie ${coffeesCount(hidden)}</button>`
        : ""
    }
    <div class="dp-footer">
      ${filtered ? `<button type="button" class="dp-btn dp-secondary" data-action="all">Zobraziť všetky kávy</button>` : "<span></span>"}
      ${cartLinkHtml()}
    </div>`;
}

// ---------- Detail ----------

function detailHtml(coffee: CoffeeDetail): string {
  const variant = selectedVariant(coffee, state.detailVariant);
  const specs = [
    ["Pôvod", coffee.origin],
    ["Región", coffee.region],
    ["Nadmorská výška", coffee.altitude ? formatAltitude(coffee.altitude) : null],
    ["Spracovanie", coffee.processing],
  ].filter(([, value]) => value);

  const body = coffee.body ? BODY_LABELS[coffee.body] : undefined;
  const meters: string[] = [];
  if (coffee.acidity) {
    meters.push(meterHtml("Kyslosť", `${coffee.acidity} z 5 · ${ACIDITY_LABELS[coffee.acidity]}`, coffee.acidity));
  }
  if (body) meters.push(meterHtml("Telo", body.label, body.level));

  const smallest = coffee.variants.filter((v) => v.available)[0];
  let perKgText = variant ? `${formatPrice(perKg(variant))} / kg` : "";
  if (variant && smallest && smallest.id !== variant.id) {
    const saving = perKg(smallest) - perKg(variant);
    if (saving > 0.005) {
      perKgText += ` · o ${formatPrice(saving)} / kg menej ako pri ${formatWeight(smallest.grams)}`;
    }
  }

  const story = coffee.story?.trim();
  const longStory = !!story && story.length > 220;

  return `
    <button type="button" class="dp-link dp-back" data-action="back">Späť na ponuku</button>
    <article class="dp-card">
      <div class="dp-detail-top">
        ${mediaHtml(coffee)}
        <div class="dp-detail-info">
          <div class="dp-titles">
            <div class="dp-eyebrow">${esc(eyebrow(coffee, true))}</div>
            <h2 class="dp-detail-name">${esc(coffee.name)}</h2>
          </div>
          ${coffee.description ? `<p class="dp-desc">${esc(coffee.description)}</p>` : ""}
          ${chipsHtml(coffee.flavor_notes)}
          ${
            specs.length
              ? `<div class="dp-specs">${specs
                  .map(
                    ([label, value]) =>
                      `<div class="dp-spec"><div class="dp-label">${esc(label)}</div><div class="dp-spec-value">${esc(value)}</div></div>`,
                  )
                  .join("")}</div>`
              : ""
          }
        </div>
      </div>
      ${meters.length ? `<div class="dp-section dp-profile">${meters.join("")}</div>` : ""}
      ${
        story
          ? `<div class="dp-section dp-story">
              <div class="dp-label">Príbeh kávy</div>
              <p class="dp-story-text${longStory && !state.storyOpen ? " dp-story-text--clamped" : ""}" id="dp-story">${esc(story)}</p>
              ${
                longStory
                  ? `<button type="button" class="dp-link" data-action="story" aria-expanded="${state.storyOpen}" aria-controls="dp-story">${state.storyOpen ? "Skryť príbeh" : "Čítať celý príbeh"}</button>`
                  : ""
              }
            </div>`
          : ""
      }
      <div class="dp-section dp-buy">
        ${sizesHtml(coffee, variant, "detail-size", true)}
        <div class="dp-buy-row">
          ${
            variant
              ? `<div class="dp-buy-price">
                  <div class="dp-price">${formatPrice(variant.price * state.detailQty)}</div>
                  <div class="dp-perkg">${perKgText}</div>
                </div>`
              : ""
          }
          ${qtyHtml(state.detailQty, "detail-qty", "")}
          ${addButtonHtml(coffee, variant, false).replace('data-action="add"', 'data-action="detail-add"')}
        </div>
      </div>
    </article>
    <div class="dp-footer dp-footer--center">${cartLinkHtml()}</div>`;
}

function meterHtml(label: string, value: string, level: number): string {
  const segments = Array.from(
    { length: 5 },
    (_, i) => `<div class="dp-segment${i < level ? " dp-segment--on" : ""}"></div>`,
  ).join("");
  return `
    <div class="dp-meter">
      <div class="dp-meter-head"><div class="dp-label">${esc(label)}</div><div class="dp-meter-value">${esc(value)}</div></div>
      <div class="dp-segments" role="img" aria-label="${esc(`${label}: ${value}`)}">${segments}</div>
    </div>`;
}

function qtyHtml(quantity: number, action: string, index: string): string {
  return `
    <div class="dp-qty" role="group" aria-label="Množstvo">
      <button type="button" data-action="${action}" data-index="${index}" data-delta="-1" aria-label="Menej">−</button>
      <output aria-live="polite">${quantity}</output>
      <button type="button" data-action="${action}" data-index="${index}" data-delta="1" aria-label="Viac">+</button>
    </div>`;
}

// ---------- Košík ----------

const ICON_ROASTERY = `<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#323232" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9z"/><path d="M17 10h1.5a2.5 2.5 0 0 1 0 5H17"/><path d="M8 3v3M12 3v3"/></svg>`;
const ICON_LOCK = `<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#323232" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>`;

function cartHtml(): string {
  if (!state.cart.length) {
    return `
      <div class="dp-state">
        <p>Košík je prázdny.</p>
        <button type="button" class="dp-btn dp-secondary" data-action="back">Pozrieť ponuku</button>
      </div>`;
  }

  const lines = state.cart
    .map((line, index) => {
      const variant = line.coffee.variants.find((v) => v.id === line.variantId);
      const meta = [variant ? formatWeight(variant.grams) : null, typeLabel(line.coffee.type), roastLabel(line.coffee.roast_level)]
        .filter(Boolean)
        .join(" · ");
      return `
        <div class="dp-line">
          ${mediaHtml(line.coffee, "dp-thumb")}
          <div class="dp-line-info">
            <div class="dp-line-name">${esc(line.coffee.name)}</div>
            <div class="dp-muted">${esc(meta)}</div>
          </div>
          ${qtyHtml(line.quantity, "cart-qty", String(index))}
          <div class="dp-line-price">${variant ? formatPrice(variant.price * line.quantity) : ""}</div>
        </div>`;
    })
    .join("");

  // Zľavu pozná až server po vytvorení košíka v Shopify (create_order).
  const subtotal = cartSubtotal();
  const order = state.order && state.order.signature === cartSignature(state.cart) ? state.order : null;
  const discount = order?.discount && order.discount.amount > 0 ? order.discount : null;
  const total = discount && order ? order.total : subtotal;

  return `
    <article class="dp-card">
      <div class="dp-cart-head">
        <h2 class="dp-cart-title">Váš košík</h2>
        <div class="dp-muted">${itemsCount(cartCount())}</div>
      </div>
      ${lines}
      <div class="dp-summary">
        <div class="dp-summary-row"><span>Medzisúčet</span><span>${formatPrice(subtotal)}</span></div>
        ${
          discount
            ? `<div class="dp-summary-row"><span>Zľava (${esc(discount.code)})</span><span>−${formatPrice(discount.amount)}</span></div>`
            : ""
        }
        <div class="dp-summary-row"><span>Doprava</span><span>Vypočíta sa v pokladni</span></div>
        <div class="dp-summary-row dp-summary-total">
          <span>Spolu bez dopravy</span>
          <span>${discount ? `<span class="dp-struck">${formatPrice(subtotal)}</span>` : ""}<span class="dp-total">${formatPrice(total)}</span></span>
        </div>
      </div>
      <div class="dp-checkout">
        <button type="button" class="dp-btn dp-cta dp-cta--wide dp-cta--tall" data-action="checkout" ${state.checkingOut ? "disabled" : ""}>
          ${state.checkingOut ? "Pripravuje sa pokladňa" : "Prejsť k pokladni"}
        </button>
        <div class="dp-note">Platbu dokončíte na kavadoppio.sk</div>
        ${
          state.checkoutFallbackUrl
            ? `<div class="dp-note">Ak sa pokladňa neotvorila, použite tento odkaz:<br><a href="${esc(state.checkoutFallbackUrl)}" target="_blank" rel="noopener">${esc(state.checkoutFallbackUrl)}</a></div>`
            : ""
        }
      </div>
    </article>
    <div class="dp-trust">
      <div class="dp-trust-item">${ICON_ROASTERY}<span>Pražené vo vlastnej pražiarni</span></div>
      <div class="dp-trust-item">${ICON_LOCK}<span>Bezpečná platba v pokladni Shopify</span></div>
    </div>
    <div class="dp-footer dp-footer--center">
      <button type="button" class="dp-link" data-action="back">Pokračovať vo výbere</button>
    </div>`;
}

// ---------- Stavy ----------

const loadingHtml = () => `
  <div class="dp-skeleton-head" aria-hidden="true"></div>
  <div class="dp-grid" aria-hidden="true"><div class="dp-skeleton-card"></div><div class="dp-skeleton-card"></div></div>
  <span class="dp-muted">Načítava sa ponuka</span>`;

const errorHtml = (message: string) => `
  <div class="dp-state" role="alert">
    <p>${esc(message)}</p>
    <button type="button" class="dp-btn dp-secondary" data-action="retry">Skúsiť znova</button>
  </div>`;

// ---------- Vykreslenie ----------

const root = document.getElementById("app") as HTMLElement;

function render() {
  const focusKey = (document.activeElement as HTMLElement | null)?.dataset;
  const focusSelector = focusKey?.action
    ? `[data-action="${focusKey.action}"]${focusKey.variant ? `[data-variant="${CSS.escape(focusKey.variant)}"]` : ""}${focusKey.coffee ? `[data-coffee="${CSS.escape(focusKey.coffee)}"]` : ""}${focusKey.index ? `[data-index="${focusKey.index}"]` : ""}${focusKey.delta ? `[data-delta="${focusKey.delta}"]` : ""}`
    : null;

  switch (state.view) {
    case "loading":
      root.innerHTML = loadingHtml();
      break;
    case "catalog":
      root.innerHTML = state.catalog ? catalogHtml(state.catalog) : loadingHtml();
      break;
    case "detail":
      root.innerHTML = state.detail ? detailHtml(state.detail) : loadingHtml();
      break;
    case "cart":
      root.innerHTML = cartHtml();
      break;
    case "error":
      root.innerHTML = errorHtml(state.error?.message ?? "Niečo sa pokazilo.");
      break;
  }

  // Po prekreslení vráť fokus na ten istý ovládací prvok (klávesnica).
  if (focusSelector) {
    (root.querySelector(focusSelector) as HTMLElement | null)?.focus();
  }
}

// Chybná fotka: ukáž farebné pole s názvom kávy.
root.addEventListener(
  "error",
  (event) => {
    const img = event.target;
    if (img instanceof HTMLImageElement) {
      const media = img.parentElement;
      media?.classList.add("dp-media--fallback");
      media?.querySelector(".dp-media-fallback")?.setAttribute("aria-hidden", "false");
    }
  },
  true,
);

// ---------- Dáta z nástrojov ----------

const app = new App({ name: "DOPPIO Shop", version: "2.0.0" });

function applyResult(result: ToolResultLike, toolName: string, args: Record<string, unknown>) {
  const data = (result.structuredContent ?? {}) as Record<string, unknown>;
  if (result.isError || !data.view) {
    showError(toolName, args);
    return;
  }
  if (data.view === "catalog") {
    state.catalog = data as unknown as Catalog;
    state.showAll = false;
    state.view = "catalog";
  } else if (data.view === "detail") {
    openDetail(data.coffee as CoffeeDetail);
  } else if (data.view === "order") {
    const order = data.order as OrderResult;
    state.cart = order.items.map((item) => ({ coffee: item.coffee, variantId: item.variant_id, quantity: item.quantity }));
    state.order = { ...order, signature: cartSignature(state.cart) };
    state.view = "cart";
  }
  render();
}

function openDetail(coffee: CoffeeDetail) {
  state.detail = coffee;
  state.detailVariant = state.selected.get(coffee.id) ?? null;
  state.detailQty = 1;
  state.storyOpen = false;
  state.view = "detail";
}

function showError(toolName: string, args: Record<string, unknown>) {
  const messages: Record<string, string> = {
    list_coffees: "Ponuku sa nepodarilo načítať.",
    get_coffee_detail: "Detail kávy sa nepodarilo načítať.",
    create_order: "Objednávku sa nepodarilo pripraviť.",
  };
  state.error = {
    message: messages[toolName] ?? "Niečo sa pokazilo.",
    retry: () => void callTool(toolName, args),
  };
  state.view = "error";
  render();
}

async function callTool(name: string, args: Record<string, unknown>) {
  state.view = "loading";
  render();
  try {
    const result = await app.callServerTool({ name, arguments: args });
    applyResult(result, name, args);
  } catch {
    showError(name, args);
  }
}

app.ontoolinput = (params) => {
  const toolName = app.getHostContext()?.toolInfo?.tool?.name ?? "list_coffees";
  state.initialTool = { name: toolName, args: (params.arguments ?? {}) as Record<string, unknown> };
};

app.ontoolresult = (result) => {
  const toolName = app.getHostContext()?.toolInfo?.tool?.name ?? state.initialTool.name;
  applyResult(result, toolName, state.initialTool.args);
};

app.ontoolcancelled = () => {
  showError(state.initialTool.name, state.initialTool.args);
};

// ---------- Ovládanie ----------

function findCoffee(id: string | undefined): Coffee | undefined {
  if (!id) return undefined;
  return (
    state.catalog?.coffees.find((c) => c.id === id) ??
    (state.detail?.id === id ? state.detail : undefined) ??
    state.cart.find((l) => l.coffee.id === id)?.coffee
  );
}

function goToCatalog() {
  if (state.catalog) {
    state.view = "catalog";
    render();
  } else {
    void callTool("list_coffees", {});
  }
}

async function checkout() {
  if (!state.cart.length || state.checkingOut) return;
  const signature = cartSignature(state.cart);
  state.checkoutFallbackUrl = null;

  if (!state.order || state.order.signature !== signature) {
    state.checkingOut = true;
    render();
    try {
      const items = state.cart.map((line) => ({
        coffee_id: line.coffee.id,
        size: line.coffee.variants.find((v) => v.id === line.variantId)?.size,
        quantity: line.quantity,
      }));
      const result = await app.callServerTool({ name: "create_order", arguments: { items } });
      const data = result.structuredContent as { order?: OrderResult } | undefined;
      if (result.isError || !data?.order) throw new Error("create_order failed");
      state.order = { ...data.order, signature };
    } catch {
      state.checkingOut = false;
      state.error = {
        message: "Pokladňu sa nepodarilo pripraviť.",
        retry: () => {
          state.view = "cart";
          void checkout();
        },
      };
      state.view = "error";
      render();
      return;
    }
    state.checkingOut = false;
  }

  const url = state.order.checkout_url;
  render();
  try {
    const opened = await app.openLink({ url });
    if (opened?.isError) state.checkoutFallbackUrl = url;
  } catch {
    state.checkoutFallbackUrl = url;
  }
  render();
}

root.addEventListener("click", (event) => {
  const target = (event.target as HTMLElement).closest<HTMLElement>("[data-action]");
  if (!target || target.hasAttribute("disabled")) return;
  const { action, coffee: coffeeId, variant: variantId, index, delta } = target.dataset;
  const coffee = findCoffee(coffeeId);

  switch (action) {
    case "size":
      if (coffeeId && variantId) state.selected.set(coffeeId, variantId);
      break;
    case "detail-size":
      if (coffeeId && variantId) {
        state.detailVariant = variantId;
        state.selected.set(coffeeId, variantId);
      }
      break;
    case "add":
      if (coffee && variantId) addToCart(coffee, variantId, 1);
      break;
    case "detail-add":
      if (coffee && variantId) addToCart(coffee, variantId, state.detailQty);
      break;
    case "detail-qty":
      state.detailQty = Math.max(1, Math.min(99, state.detailQty + Number(delta)));
      break;
    case "cart-qty": {
      const line = state.cart[Number(index)];
      if (line) {
        line.quantity += Number(delta);
        if (line.quantity <= 0) state.cart.splice(Number(index), 1);
      }
      break;
    }
    case "detail":
      if (coffeeId) void callTool("get_coffee_detail", { coffee_id: coffeeId });
      return;
    case "more":
      state.showAll = true;
      break;
    case "all":
      void callTool("list_coffees", { ignore_preferences: true });
      return;
    case "back":
      goToCatalog();
      return;
    case "cart":
      state.view = "cart";
      break;
    case "story":
      state.storyOpen = !state.storyOpen;
      break;
    case "checkout":
      void checkout();
      return;
    case "retry":
      state.error?.retry();
      return;
    default:
      return;
  }
  render();
});

app.connect().catch(() => {
  state.error = { message: "Widget sa nepodarilo pripojiť.", retry: () => location.reload() };
  state.view = "error";
  render();
});
