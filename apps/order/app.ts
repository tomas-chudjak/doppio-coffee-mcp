import { App } from "@modelcontextprotocol/ext-apps";

interface OrderItem {
  title: string;
  quantity: number;
  price: number | string;
}

interface OrderDiscount {
  code: string;
  savings: string;
}

interface OrderData {
  success: boolean;
  order: {
    items: OrderItem[];
    subtotal: string;
    total: string;
  };
  checkout_url: string;
  message?: string;
  discount?: OrderDiscount;
}

let orderData: OrderData | null = null;

const app = new App({ name: "Doppio Order", version: "1.0.0" });

app.ontoolresult = (result) => {
  const textContent = result.content?.find(
    (c): c is { type: "text"; text: string } => c.type === "text"
  );
  if (textContent) {
    try {
      const data = JSON.parse(textContent.text);
      if (data.checkout_url) {
        orderData = data;
        renderOrder();
      }
    } catch (e) {
      console.error("Failed to parse tool result:", e);
    }
  }
};

app.connect();

function renderOrder() {
  const order = orderData;
  const appEl = document.getElementById("app");
  if (!order || !appEl) return;

  appEl.replaceChildren();

  const hasDiscount = !!order.discount;

  // Header
  const header = document.createElement("div");
  header.className = "header";

  const successIcon = document.createElement("div");
  successIcon.className = "success-icon";
  successIcon.textContent = "\u2713";
  header.appendChild(successIcon);

  const title = document.createElement("h1");
  title.textContent = "Objednavka pripravena";
  header.appendChild(title);

  const subtitle = document.createElement("p");
  subtitle.className = "subtitle";
  subtitle.textContent = order.message || "Dokoncite platbu na checkout stranke";
  header.appendChild(subtitle);

  appEl.appendChild(header);

  // Discount message
  if (hasDiscount && order.discount) {
    const message = document.createElement("div");
    message.className = "message";

    const strong = document.createElement("strong");
    strong.textContent = "-20% MCP zlava aplikovana!";
    message.appendChild(strong);

    message.appendChild(document.createElement("br"));
    message.appendChild(document.createTextNode(`Usetrili ste ${order.discount.savings}`));

    appEl.appendChild(message);
  }

  // Order items section
  const itemsSection = document.createElement("div");
  itemsSection.className = "section";

  const itemsTitle = document.createElement("h2");
  itemsTitle.textContent = "Polozky objednavky";
  itemsSection.appendChild(itemsTitle);

  (order.order?.items || []).forEach((item) => {
    const itemEl = document.createElement("div");
    itemEl.className = "order-item";

    const itemInfo = document.createElement("div");
    itemInfo.className = "item-info";

    const itemTitle = document.createElement("div");
    itemTitle.className = "title";
    itemTitle.textContent = item.title;
    itemInfo.appendChild(itemTitle);

    const itemQty = document.createElement("div");
    itemQty.className = "quantity";
    itemQty.textContent = `Pocet: ${item.quantity}x`;
    itemInfo.appendChild(itemQty);

    itemEl.appendChild(itemInfo);

    const itemPrice = document.createElement("div");
    itemPrice.className = "item-price";
    itemPrice.textContent = String(item.price);
    itemEl.appendChild(itemPrice);

    itemsSection.appendChild(itemEl);
  });

  appEl.appendChild(itemsSection);

  // Summary section
  const summarySection = document.createElement("div");
  summarySection.className = "section";

  const summaryTitle = document.createElement("h2");
  summaryTitle.textContent = "Sumar";
  summarySection.appendChild(summaryTitle);

  // Subtotal row
  const subtotalRow = document.createElement("div");
  subtotalRow.className = "summary-row";

  const subtotalLabel = document.createElement("span");
  subtotalLabel.textContent = "Medzisucet";
  subtotalRow.appendChild(subtotalLabel);

  const subtotalValue = document.createElement("span");
  subtotalValue.textContent = order.order?.subtotal || "";
  subtotalRow.appendChild(subtotalValue);

  summarySection.appendChild(subtotalRow);

  // Discount row
  if (hasDiscount && order.discount) {
    const discountRow = document.createElement("div");
    discountRow.className = "summary-row discount";

    const discountLabel = document.createElement("span");
    discountLabel.textContent = `Zlava (${order.discount.code})`;
    discountRow.appendChild(discountLabel);

    const discountValue = document.createElement("span");
    discountValue.textContent = `-${order.discount.savings}`;
    discountRow.appendChild(discountValue);

    summarySection.appendChild(discountRow);
  }

  // Total row
  const totalRow = document.createElement("div");
  totalRow.className = "summary-row total";

  const totalLabel = document.createElement("span");
  totalLabel.textContent = "Celkom";
  totalRow.appendChild(totalLabel);

  const totalValue = document.createElement("span");
  totalValue.textContent = order.order?.total || "";
  totalRow.appendChild(totalValue);

  summarySection.appendChild(totalRow);

  appEl.appendChild(summarySection);

  // Checkout button
  const checkoutBtn = document.createElement("a");
  checkoutBtn.href = order.checkout_url;
  checkoutBtn.target = "_blank";
  checkoutBtn.className = "checkout-btn";
  checkoutBtn.onclick = (e) => {
    e.preventDefault();
    app.openLink(order.checkout_url);
  };

  // Arrow icon
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("fill", "none");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("stroke", "currentColor");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("stroke-linecap", "round");
  path.setAttribute("stroke-linejoin", "round");
  path.setAttribute("stroke-width", "2");
  path.setAttribute("d", "M17 8l4 4m0 0l-4 4m4-4H3");
  svg.appendChild(path);
  checkoutBtn.appendChild(svg);

  checkoutBtn.appendChild(document.createTextNode(" Prejst na platbu"));

  appEl.appendChild(checkoutBtn);

  // Continue shopping button
  const continueBtn = document.createElement("button");
  continueBtn.className = "continue-btn";
  continueBtn.textContent = "Pokracovat v nakupovani";
  continueBtn.onclick = () => window.continueShopping();
  appEl.appendChild(continueBtn);

  // Checkout URL display
  const urlDisplay = document.createElement("div");
  urlDisplay.className = "checkout-url";

  const urlStrong = document.createElement("strong");
  urlStrong.textContent = "Checkout URL:";
  urlDisplay.appendChild(urlStrong);

  urlDisplay.appendChild(document.createElement("br"));

  const urlLink = document.createElement("a");
  urlLink.href = order.checkout_url;
  urlLink.target = "_blank";
  urlLink.textContent = order.checkout_url;
  urlLink.onclick = (e) => {
    e.preventDefault();
    app.openLink(order.checkout_url);
  };
  urlDisplay.appendChild(urlLink);

  appEl.appendChild(urlDisplay);
}

// Expose functions to window
declare global {
  interface Window {
    continueShopping: () => void;
  }
}

window.continueShopping = () => {
  app.callServerTool({
    name: "list_coffees",
    arguments: {},
  });
};
