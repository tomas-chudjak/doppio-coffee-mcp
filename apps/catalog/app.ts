import { App } from "@modelcontextprotocol/ext-apps";

interface Coffee {
  id: string;
  name: string;
  type: string;
  preparation: string;
  origin: string;
  region: string | null;
  roast_level: string | null;
  flavor_notes: string[];
  prices: string;
}

interface CatalogData {
  coffees: Coffee[];
  filters?: Record<string, string>;
}

interface CoffeeDetail {
  id: string;
  name: string;
  description: string;
  type: string;
  preparation: string[];
  origin: string;
  region: string | null;
  altitude: string | null;
  processing: string | null;
  flavor_notes: string[];
  roast_level: string | null;
  farm: string | null;
  variety: string | null;
  harvest_period: string | null;
  cupping_score: number | null;
  acidity: number | null;
  body: number | null;
  crema: number | null;
  story: string | null;
  variants: {
    id: string;
    size: string;
    weight: string;
    price: string;
    available: boolean;
  }[];
}

let allCoffees: Coffee[] = [];
let currentFilters: Record<string, string> = {};

const app = new App({ name: "Doppio Catalog", version: "1.0.0" });

let isConnected = false;

app.ontoolresult = (result) => {
  console.log("Received tool result:", result);
  const textContent = result.content?.find(
    (c): c is { type: "text"; text: string } => c.type === "text"
  );
  if (textContent) {
    try {
      const data: CatalogData = JSON.parse(textContent.text);
      if (data.coffees) {
        allCoffees = data.coffees;
        currentFilters = data.filters || {};
        renderFilters();
        renderCatalog(allCoffees);
      }
    } catch (e) {
      console.error("Failed to parse tool result:", e);
    }
  }
};

app.onerror = (err) => {
  console.error("App error:", err);
};

// Connect to host
app.connect().then(() => {
  console.log("Connected to MCP host");
  isConnected = true;
}).catch((err) => {
  console.error("Failed to connect to MCP host:", err);
});

function escapeHtml(text: string): string {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

function renderFilters() {
  const origins = [...new Set(allCoffees.map((c) => c.origin))].filter(Boolean);
  const roastLevels = [...new Set(allCoffees.map((c) => c.roast_level))].filter(
    Boolean
  ) as string[];

  const filtersEl = document.getElementById("filters");
  if (!filtersEl) return;

  filtersEl.replaceChildren();

  // Origin filter
  const originGroup = document.createElement("div");
  originGroup.className = "filter-group";
  const originLabel = document.createElement("label");
  originLabel.textContent = "Povod";
  const originSelect = document.createElement("select");
  originSelect.onchange = () => window.filterByOrigin(originSelect.value);

  const originAllOption = document.createElement("option");
  originAllOption.value = "";
  originAllOption.textContent = "Vsetky";
  originSelect.appendChild(originAllOption);

  origins.forEach((o) => {
    const opt = document.createElement("option");
    opt.value = o;
    opt.textContent = o;
    if (currentFilters.origin === o) opt.selected = true;
    originSelect.appendChild(opt);
  });

  originGroup.appendChild(originLabel);
  originGroup.appendChild(originSelect);
  filtersEl.appendChild(originGroup);

  // Roast filter
  const roastGroup = document.createElement("div");
  roastGroup.className = "filter-group";
  const roastLabel = document.createElement("label");
  roastLabel.textContent = "Prazenie";
  const roastSelect = document.createElement("select");
  roastSelect.onchange = () => window.filterByRoast(roastSelect.value);

  const roastAllOption = document.createElement("option");
  roastAllOption.value = "";
  roastAllOption.textContent = "Vsetky";
  roastSelect.appendChild(roastAllOption);

  roastLevels.forEach((r) => {
    const opt = document.createElement("option");
    opt.value = r;
    opt.textContent = r;
    if (currentFilters.roast_level === r) opt.selected = true;
    roastSelect.appendChild(opt);
  });

  roastGroup.appendChild(roastLabel);
  roastGroup.appendChild(roastSelect);
  filtersEl.appendChild(roastGroup);
}

function createCoffeeCard(c: Coffee): HTMLElement {
  const roastPercent = getRoastPercent(c.roast_level);

  const card = document.createElement("div");
  card.className = "coffee-card";
  card.onclick = () => window.showDetail(c.id);

  // Badge row
  const badgeRow = document.createElement("div");
  badgeRow.className = "badge-row";

  const typeBadge = document.createElement("span");
  typeBadge.className = "badge type";
  typeBadge.textContent = c.type || "Arabica";

  const prepBadge = document.createElement("span");
  prepBadge.className = "badge prep";
  prepBadge.textContent = c.preparation || "Omni";

  badgeRow.appendChild(typeBadge);
  badgeRow.appendChild(prepBadge);
  card.appendChild(badgeRow);

  // Title
  const title = document.createElement("h3");
  title.textContent = c.name;
  card.appendChild(title);

  // Origin
  const origin = document.createElement("p");
  origin.className = "origin";
  origin.textContent = c.origin;
  card.appendChild(origin);

  // Region
  const region = document.createElement("p");
  region.className = "region";
  region.textContent = c.region || "";
  card.appendChild(region);

  // Flavor tags
  const flavorTags = document.createElement("div");
  flavorTags.className = "flavor-tags";
  (c.flavor_notes || []).slice(0, 4).forEach((f) => {
    const tag = document.createElement("span");
    tag.className = "flavor-tag";
    tag.textContent = f;
    flavorTags.appendChild(tag);
  });
  card.appendChild(flavorTags);

  // Roast
  const roast = document.createElement("div");
  roast.className = "roast";

  const roastSpan = document.createElement("span");
  roastSpan.textContent = "Prazenie:";
  roast.appendChild(roastSpan);

  const roastBar = document.createElement("div");
  roastBar.className = "roast-bar";
  const roastFill = document.createElement("div");
  roastFill.className = "roast-fill";
  roastFill.style.width = `${roastPercent}%`;
  roastBar.appendChild(roastFill);
  roast.appendChild(roastBar);

  const roastLevel = document.createElement("span");
  roastLevel.textContent = c.roast_level || "Medium";
  roast.appendChild(roastLevel);

  card.appendChild(roast);

  // Prices
  const prices = document.createElement("div");
  prices.className = "prices";
  prices.textContent = c.prices || "";
  card.appendChild(prices);

  // Button row
  const btnRow = document.createElement("div");
  btnRow.className = "btn-row";

  const detailBtn = document.createElement("button");
  detailBtn.className = "btn btn-detail";
  detailBtn.textContent = "Detail";
  detailBtn.onclick = (e) => {
    e.stopPropagation();
    window.showDetail(c.id);
  };

  const addBtn = document.createElement("button");
  addBtn.className = "btn btn-add";
  addBtn.textContent = "Objednat";
  addBtn.onclick = (e) => {
    e.stopPropagation();
    window.addToCart(c.id, c.name);
  };

  btnRow.appendChild(detailBtn);
  btnRow.appendChild(addBtn);
  card.appendChild(btnRow);

  return card;
}

function renderCatalog(coffees: Coffee[]) {
  const countEl = document.getElementById("count");
  const appEl = document.getElementById("app");

  if (countEl) {
    countEl.textContent = `${coffees.length} kav`;
  }

  if (!appEl) return;

  appEl.replaceChildren();

  if (coffees.length === 0) {
    const emptyState = document.createElement("div");
    emptyState.className = "empty-state";
    const emptyTitle = document.createElement("h2");
    emptyTitle.textContent = "Ziadne kavy";
    const emptyText = document.createElement("p");
    emptyText.textContent = "Skuste zmenit filtre";
    emptyState.appendChild(emptyTitle);
    emptyState.appendChild(emptyText);
    appEl.appendChild(emptyState);
    return;
  }

  coffees.forEach((c) => {
    appEl.appendChild(createCoffeeCard(c));
  });
}

function getRoastPercent(level: string | null): number {
  const levels: Record<string, number> = {
    Light: 25,
    "Medium-Light": 40,
    Medium: 50,
    "Medium-Dark": 70,
    Dark: 90,
  };
  return levels[level || ""] || 50;
}

function applyFilters() {
  let filtered = allCoffees;

  if (currentFilters.origin) {
    filtered = filtered.filter((c) => c.origin === currentFilters.origin);
  }
  if (currentFilters.roast_level) {
    filtered = filtered.filter(
      (c) => c.roast_level === currentFilters.roast_level
    );
  }

  renderCatalog(filtered);
}

// Expose functions to window for event handlers
declare global {
  interface Window {
    showDetail: (coffeeId: string) => void;
    addToCart: (coffeeId: string, coffeeName: string) => void;
    filterByOrigin: (origin: string) => void;
    filterByRoast: (roast: string) => void;
  }
}

// Modal helper
function showModal(content: HTMLElement) {
  // Remove existing modal
  const existing = document.getElementById("modal-overlay");
  if (existing) existing.remove();

  const overlay = document.createElement("div");
  overlay.id = "modal-overlay";
  overlay.style.cssText = `
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0,0,0,0.6);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 1000;
    padding: 20px;
  `;
  overlay.onclick = (e) => {
    if (e.target === overlay) overlay.remove();
  };

  const modal = document.createElement("div");
  modal.style.cssText = `
    background: #faf8f5;
    border-radius: 16px;
    max-width: 500px;
    max-height: 80vh;
    overflow-y: auto;
    box-shadow: 0 20px 60px rgba(0,0,0,0.3);
    position: relative;
  `;

  const closeBtn = document.createElement("button");
  closeBtn.textContent = "×";
  closeBtn.style.cssText = `
    position: absolute;
    top: 12px;
    right: 12px;
    background: none;
    border: none;
    font-size: 24px;
    cursor: pointer;
    color: #5c4a3a;
    width: 32px;
    height: 32px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 50%;
  `;
  closeBtn.onmouseover = () => closeBtn.style.background = "#e8e4df";
  closeBtn.onmouseout = () => closeBtn.style.background = "none";
  closeBtn.onclick = () => overlay.remove();

  modal.appendChild(closeBtn);
  modal.appendChild(content);
  overlay.appendChild(modal);
  document.body.appendChild(overlay);
}

function renderCoffeeDetail(detail: CoffeeDetail): HTMLElement {
  const container = document.createElement("div");
  container.style.cssText = "padding: 24px;";

  // Header
  const header = document.createElement("div");
  header.style.cssText = "margin-bottom: 16px;";

  const name = document.createElement("h2");
  name.textContent = detail.name;
  name.style.cssText = "margin: 0 0 8px 0; color: #2d1810; font-size: 1.5rem;";
  header.appendChild(name);

  const origin = document.createElement("p");
  origin.textContent = `${detail.origin}${detail.region ? ` • ${detail.region}` : ""}`;
  origin.style.cssText = "margin: 0; color: #8b7355; font-size: 0.95rem;";
  header.appendChild(origin);

  container.appendChild(header);

  // Description
  if (detail.description) {
    const desc = document.createElement("p");
    desc.textContent = detail.description;
    desc.style.cssText = "color: #5c4a3a; line-height: 1.6; margin-bottom: 16px;";
    container.appendChild(desc);
  }

  // Badges
  const badges = document.createElement("div");
  badges.style.cssText = "display: flex; gap: 8px; margin-bottom: 16px; flex-wrap: wrap;";

  const typeBadge = document.createElement("span");
  typeBadge.textContent = detail.type;
  typeBadge.style.cssText = "background: #e8e4df; padding: 4px 12px; border-radius: 12px; font-size: 0.85rem; color: #5c4a3a;";
  badges.appendChild(typeBadge);

  detail.preparation.forEach(p => {
    const prepBadge = document.createElement("span");
    prepBadge.textContent = p;
    prepBadge.style.cssText = "background: #c7a17a; color: white; padding: 4px 12px; border-radius: 12px; font-size: 0.85rem;";
    badges.appendChild(prepBadge);
  });

  container.appendChild(badges);

  // Flavor notes
  if (detail.flavor_notes?.length) {
    const flavors = document.createElement("div");
    flavors.style.cssText = "margin-bottom: 16px;";

    const flavorLabel = document.createElement("strong");
    flavorLabel.textContent = "Chutove noty: ";
    flavorLabel.style.cssText = "color: #2d1810;";
    flavors.appendChild(flavorLabel);

    const flavorText = document.createElement("span");
    flavorText.textContent = detail.flavor_notes.join(", ");
    flavorText.style.cssText = "color: #5c4a3a;";
    flavors.appendChild(flavorText);

    container.appendChild(flavors);
  }

  // Details grid
  const grid = document.createElement("div");
  grid.style.cssText = "display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 16px; font-size: 0.9rem;";

  const addDetail = (label: string, value: string | number | null) => {
    if (!value) return;
    const item = document.createElement("div");
    const labelSpan = document.createElement("span");
    labelSpan.textContent = `${label}: `;
    labelSpan.style.cssText = "color:#8b7355";
    const valueSpan = document.createElement("span");
    valueSpan.textContent = String(value);
    valueSpan.style.cssText = "color:#2d1810";
    item.appendChild(labelSpan);
    item.appendChild(valueSpan);
    grid.appendChild(item);
  };

  addDetail("Prazenie", detail.roast_level);
  addDetail("Spracovanie", detail.processing);
  addDetail("Vyska", detail.altitude);
  addDetail("Farma", detail.farm);
  addDetail("Odroda", detail.variety);
  addDetail("Zber", detail.harvest_period);
  if (detail.cupping_score) addDetail("Cupping", `${detail.cupping_score} bodov`);

  container.appendChild(grid);

  // Taste profile bars
  if (detail.acidity || detail.body || detail.crema) {
    const tasteSection = document.createElement("div");
    tasteSection.style.cssText = "margin-bottom: 16px;";

    const addBar = (label: string, value: number | null) => {
      if (!value) return;
      const row = document.createElement("div");
      row.style.cssText = "display: flex; align-items: center; gap: 8px; margin-bottom: 6px;";

      const labelEl = document.createElement("span");
      labelEl.textContent = label;
      labelEl.style.cssText = "width: 70px; color: #5c4a3a; font-size: 0.85rem;";
      row.appendChild(labelEl);

      const barContainer = document.createElement("div");
      barContainer.style.cssText = "flex: 1; height: 8px; background: #e8e4df; border-radius: 4px;";

      const barFill = document.createElement("div");
      barFill.style.cssText = `width: ${value * 20}%; height: 100%; background: #c7a17a; border-radius: 4px;`;
      barContainer.appendChild(barFill);
      row.appendChild(barContainer);

      const valueEl = document.createElement("span");
      valueEl.textContent = `${value}/5`;
      valueEl.style.cssText = "width: 30px; color: #8b7355; font-size: 0.85rem;";
      row.appendChild(valueEl);

      tasteSection.appendChild(row);
    };

    addBar("Acidita", detail.acidity);
    addBar("Telo", detail.body);
    addBar("Crema", detail.crema);

    container.appendChild(tasteSection);
  }

  // Variants/Prices
  if (detail.variants?.length) {
    const variantsSection = document.createElement("div");
    variantsSection.style.cssText = "background: #f5f0eb; padding: 16px; border-radius: 12px; margin-bottom: 16px;";

    const variantsTitle = document.createElement("strong");
    variantsTitle.textContent = "Dostupne balenia";
    variantsTitle.style.cssText = "display: block; margin-bottom: 12px; color: #2d1810;";
    variantsSection.appendChild(variantsTitle);

    detail.variants.forEach(v => {
      if (!v.available) return;
      const variantRow = document.createElement("div");
      variantRow.style.cssText = "display: flex; justify-content: space-between; align-items: center; padding: 8px 0; border-bottom: 1px solid #e8e4df;";

      const sizeEl = document.createElement("span");
      sizeEl.textContent = v.weight;
      sizeEl.style.cssText = "color: #5c4a3a;";
      variantRow.appendChild(sizeEl);

      const priceEl = document.createElement("span");
      priceEl.textContent = v.price;
      priceEl.style.cssText = "font-weight: 600; color: #2d1810;";
      variantRow.appendChild(priceEl);

      variantsSection.appendChild(variantRow);
    });

    container.appendChild(variantsSection);
  }

  // Order button
  const orderBtn = document.createElement("button");
  orderBtn.textContent = "Objednat";
  orderBtn.style.cssText = `
    width: 100%;
    padding: 14px;
    background: #c7a17a;
    color: white;
    border: none;
    border-radius: 12px;
    font-size: 1rem;
    font-weight: 600;
    cursor: pointer;
  `;
  orderBtn.onmouseover = () => orderBtn.style.background = "#b8956a";
  orderBtn.onmouseout = () => orderBtn.style.background = "#c7a17a";
  orderBtn.onclick = () => {
    document.getElementById("modal-overlay")?.remove();
    window.addToCart(detail.id, detail.name);
  };
  container.appendChild(orderBtn);

  // Story
  if (detail.story) {
    const story = document.createElement("p");
    story.textContent = detail.story;
    story.style.cssText = "margin-top: 16px; color: #8b7355; font-size: 0.9rem; font-style: italic; line-height: 1.5;";
    container.appendChild(story);
  }

  return container;
}

// Toast notification helper
function showToast(message: string, type: "info" | "success" | "error" = "info") {
  const existing = document.getElementById("toast");
  if (existing) existing.remove();

  const toast = document.createElement("div");
  toast.id = "toast";
  toast.style.cssText = `
    position: fixed;
    bottom: 20px;
    left: 50%;
    transform: translateX(-50%);
    padding: 12px 24px;
    border-radius: 8px;
    color: white;
    font-size: 14px;
    z-index: 1000;
    background: ${type === "error" ? "#e74c3c" : type === "success" ? "#27ae60" : "#2d1810"};
    box-shadow: 0 4px 12px rgba(0,0,0,0.2);
  `;
  toast.textContent = message;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 3000);
}

window.showDetail = async (coffeeId: string) => {
  console.log("showDetail called:", coffeeId, "isConnected:", isConnected);

  if (!isConnected) {
    showToast("Nie som pripojeny k hostitelovi", "error");
    return;
  }

  showToast(`Nacitavam detail: ${coffeeId}...`);

  try {
    const result = await app.callServerTool({
      name: "get_coffee_detail",
      arguments: { coffee_id: coffeeId },
    });
    console.log("callServerTool result:", result);
    showToast("Detail nacitany!", "success");
  } catch (err) {
    console.error("callServerTool error:", err);
    showToast(`Chyba: ${err instanceof Error ? err.message : String(err)}`, "error");
  }
};

window.addToCart = async (coffeeId: string, coffeeName: string) => {
  console.log("addToCart called:", coffeeId, coffeeName, "isConnected:", isConnected);

  if (!isConnected) {
    showToast("Nie som pripojeny k hostitelovi", "error");
    return;
  }

  showToast(`Pridavam do kosika: ${coffeeName}...`);

  try {
    const result = await app.callServerTool({
      name: "create_order",
      arguments: { items: [{ coffee_id: coffeeId }] },
    });
    console.log("callServerTool result:", result);
    showToast("Objednavka vytvorena!", "success");
  } catch (err) {
    console.error("callServerTool error:", err);
    showToast(`Chyba: ${err instanceof Error ? err.message : String(err)}`, "error");
  }
};

window.filterByOrigin = (origin: string) => {
  currentFilters.origin = origin;
  applyFilters();
};

window.filterByRoast = (roast: string) => {
  currentFilters.roast_level = roast;
  applyFilters();
};
