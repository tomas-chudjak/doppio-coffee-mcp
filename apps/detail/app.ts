import { App } from "@modelcontextprotocol/ext-apps";

interface CoffeeVariant {
  id: string;
  size: string;
  weight: string;
  price: string;
  available: boolean;
}

interface CoffeeDetail {
  id: string;
  name: string;
  description: string;
  type: string;
  preparation: string | string[];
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
  variants: CoffeeVariant[];
}

let coffeeData: CoffeeDetail | null = null;
let selectedVariant: CoffeeVariant | null = null;
let quantity = 1;

const app = new App({ name: "Doppio Detail", version: "1.0.0" });

app.ontoolresult = (result) => {
  const textContent = result.content?.find(
    (c): c is { type: "text"; text: string } => c.type === "text"
  );
  if (textContent) {
    try {
      const data = JSON.parse(textContent.text);
      if (data.id && data.variants) {
        coffeeData = data;
        selectedVariant =
          coffeeData!.variants.find((v) => v.available) ||
          coffeeData!.variants[0];
        quantity = 1;
        renderDetail();
      }
    } catch (e) {
      console.error("Failed to parse tool result:", e);
    }
  }
};

app.connect();

function renderMeter(container: HTMLElement, label: string, value: number | null) {
  if (!value) return;

  const percent = (value / 5) * 100;

  const row = document.createElement("div");
  row.className = "meter-row";

  const labelSpan = document.createElement("span");
  labelSpan.className = "label";
  labelSpan.textContent = label;
  row.appendChild(labelSpan);

  const bar = document.createElement("div");
  bar.className = "meter-bar";
  const fill = document.createElement("div");
  fill.className = "meter-fill";
  fill.style.width = `${percent}%`;
  bar.appendChild(fill);
  row.appendChild(bar);

  const valueSpan = document.createElement("span");
  valueSpan.className = "value";
  valueSpan.textContent = `${value}/5`;
  row.appendChild(valueSpan);

  container.appendChild(row);
}

function getSizeLabel(size: string): string {
  const labels: Record<string, string> = {
    small: "Mala",
    medium: "Stredna",
    large: "Velka",
  };
  return labels[size] || size;
}

function createSpecItem(label: string, value: string): HTMLElement {
  const item = document.createElement("div");
  item.className = "spec-item";

  const labelSpan = document.createElement("span");
  labelSpan.className = "label";
  labelSpan.textContent = label;

  const valueSpan = document.createElement("span");
  valueSpan.className = "value";
  valueSpan.textContent = value;

  item.appendChild(labelSpan);
  item.appendChild(valueSpan);

  return item;
}

function renderDetail() {
  const coffee = coffeeData;
  const appEl = document.getElementById("app");
  if (!coffee || !appEl) return;

  appEl.replaceChildren();

  const preparation = Array.isArray(coffee.preparation)
    ? coffee.preparation.join(" / ")
    : coffee.preparation;

  // Detail header
  const header = document.createElement("div");
  header.className = "detail-header";

  const badgeCol = document.createElement("div");
  badgeCol.className = "badge-col";

  const typeBadge = document.createElement("span");
  typeBadge.className = "badge type";
  typeBadge.textContent = coffee.type || "Arabica";
  badgeCol.appendChild(typeBadge);

  const prepBadge = document.createElement("span");
  prepBadge.className = "badge prep";
  prepBadge.textContent = preparation || "Omni";
  badgeCol.appendChild(prepBadge);

  header.appendChild(badgeCol);

  const detailInfo = document.createElement("div");
  detailInfo.className = "detail-info";

  const title = document.createElement("h1");
  title.textContent = coffee.name;
  detailInfo.appendChild(title);

  const origin = document.createElement("p");
  origin.className = "origin";
  origin.textContent = coffee.origin;
  detailInfo.appendChild(origin);

  if (coffee.region) {
    const region = document.createElement("p");
    region.className = "region";
    region.textContent = coffee.region;
    detailInfo.appendChild(region);
  }

  if (coffee.description) {
    const desc = document.createElement("p");
    desc.className = "description";
    desc.textContent = coffee.description;
    detailInfo.appendChild(desc);
  }

  header.appendChild(detailInfo);
  appEl.appendChild(header);

  // Flavor notes section
  if (coffee.flavor_notes && coffee.flavor_notes.length > 0) {
    const flavorSection = document.createElement("div");
    flavorSection.className = "section";

    const flavorTitle = document.createElement("h2");
    flavorTitle.textContent = "Chutove noty";
    flavorSection.appendChild(flavorTitle);

    const flavorTags = document.createElement("div");
    flavorTags.className = "flavor-tags";
    coffee.flavor_notes.forEach((f) => {
      const tag = document.createElement("span");
      tag.className = "flavor-tag";
      tag.textContent = f;
      flavorTags.appendChild(tag);
    });
    flavorSection.appendChild(flavorTags);

    appEl.appendChild(flavorSection);
  }

  // Specifications section
  const specsSection = document.createElement("div");
  specsSection.className = "section";

  const specsTitle = document.createElement("h2");
  specsTitle.textContent = "Specifikacie";
  specsSection.appendChild(specsTitle);

  const specsGrid = document.createElement("div");
  specsGrid.className = "specs-grid";

  if (coffee.processing)
    specsGrid.appendChild(createSpecItem("Spracovanie", coffee.processing));
  if (coffee.altitude)
    specsGrid.appendChild(createSpecItem("Nadmorska vyska", coffee.altitude));
  if (coffee.variety)
    specsGrid.appendChild(createSpecItem("Odroda", coffee.variety));
  if (coffee.farm) specsGrid.appendChild(createSpecItem("Farma", coffee.farm));
  if (coffee.roast_level)
    specsGrid.appendChild(createSpecItem("Prazenie", coffee.roast_level));
  if (coffee.cupping_score)
    specsGrid.appendChild(
      createSpecItem("Cupping score", String(coffee.cupping_score))
    );

  specsSection.appendChild(specsGrid);
  appEl.appendChild(specsSection);

  // Profile section
  if (coffee.acidity || coffee.body || coffee.crema) {
    const profileSection = document.createElement("div");
    profileSection.className = "section";

    const profileTitle = document.createElement("h2");
    profileTitle.textContent = "Profil";
    profileSection.appendChild(profileTitle);

    renderMeter(profileSection, "Kyselost", coffee.acidity);
    renderMeter(profileSection, "Telo", coffee.body);
    renderMeter(profileSection, "Crema", coffee.crema);

    appEl.appendChild(profileSection);
  }

  // Story section
  if (coffee.story) {
    const storySection = document.createElement("div");
    storySection.className = "section";

    const storyTitle = document.createElement("h2");
    storyTitle.textContent = "Pribeh";
    storySection.appendChild(storyTitle);

    const storyText = document.createElement("p");
    storyText.className = "story-section";
    storyText.textContent = coffee.story;
    storySection.appendChild(storyText);

    appEl.appendChild(storySection);
  }

  // Order section
  const orderSection = document.createElement("div");
  orderSection.className = "section";

  const orderTitle = document.createElement("h2");
  orderTitle.textContent = "Velkost balenia";
  orderSection.appendChild(orderTitle);

  const sizeSelector = document.createElement("div");
  sizeSelector.className = "size-selector";

  coffee.variants.forEach((v) => {
    const btn = document.createElement("button");
    btn.className = `size-btn ${v.id === selectedVariant?.id ? "selected" : ""} ${!v.available ? "unavailable" : ""}`;
    btn.disabled = !v.available;
    btn.onclick = () => {
      if (v.available) {
        selectedVariant = v;
        renderDetail();
      }
    };

    const weight = document.createElement("div");
    weight.className = "weight";
    weight.textContent = v.weight;
    btn.appendChild(weight);

    const sizeLabel = document.createElement("div");
    sizeLabel.className = "size-label";
    sizeLabel.textContent = getSizeLabel(v.size);
    btn.appendChild(sizeLabel);

    const price = document.createElement("div");
    price.className = "price";
    price.textContent = v.price;
    btn.appendChild(price);

    sizeSelector.appendChild(btn);
  });

  orderSection.appendChild(sizeSelector);

  // Quantity row
  const qtyRow = document.createElement("div");
  qtyRow.className = "quantity-row";

  const qtyLabel = document.createElement("label");
  qtyLabel.textContent = "Pocet:";
  qtyRow.appendChild(qtyLabel);

  const qtyControl = document.createElement("div");
  qtyControl.className = "quantity-control";

  const minusBtn = document.createElement("button");
  minusBtn.className = "qty-btn";
  minusBtn.textContent = "-";
  minusBtn.onclick = () => {
    quantity = Math.max(1, quantity - 1);
    renderDetail();
  };
  qtyControl.appendChild(minusBtn);

  const qtyValue = document.createElement("span");
  qtyValue.className = "qty-value";
  qtyValue.textContent = String(quantity);
  qtyControl.appendChild(qtyValue);

  const plusBtn = document.createElement("button");
  plusBtn.className = "qty-btn";
  plusBtn.textContent = "+";
  plusBtn.onclick = () => {
    quantity = Math.min(10, quantity + 1);
    renderDetail();
  };
  qtyControl.appendChild(plusBtn);

  qtyRow.appendChild(qtyControl);
  orderSection.appendChild(qtyRow);

  // Order button
  const orderBtn = document.createElement("button");
  orderBtn.className = "btn-order";
  orderBtn.onclick = () => window.order();

  const orderText = document.createTextNode("Objednat ");
  orderBtn.appendChild(orderText);

  const discountBadge = document.createElement("span");
  discountBadge.className = "discount-badge";
  discountBadge.textContent = "-20% MCP";
  orderBtn.appendChild(discountBadge);

  orderSection.appendChild(orderBtn);
  appEl.appendChild(orderSection);
}

// Expose functions to window
declare global {
  interface Window {
    goBack: () => void;
    order: () => void;
  }
}

window.goBack = () => {
  app.callServerTool({
    name: "list_coffees",
    arguments: {},
  });
};

window.order = () => {
  if (!selectedVariant || !coffeeData) return;

  app.callServerTool({
    name: "create_order",
    arguments: {
      items: [
        {
          coffee_id: coffeeData.id,
          size: selectedVariant.size,
          quantity: quantity,
        },
      ],
    },
  });
};

// Setup back button
const backBtn = document.querySelector(".back-btn");
if (backBtn) {
  backBtn.addEventListener("click", () => window.goBack());
}
