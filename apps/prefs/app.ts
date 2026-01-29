import { App } from "@modelcontextprotocol/ext-apps";

interface ShippingAddress {
  name: string;
  street: string;
  city: string;
  zip: string;
}

interface UserPreferences {
  preparation?: string;
  coffee_type?: string;
  default_size?: string;
  email?: string;
  shipping_address?: ShippingAddress;
}

interface PrefsData {
  preferences: UserPreferences;
  file_path?: string;
}

let prefsData: UserPreferences = {
  preparation: undefined,
  coffee_type: undefined,
  default_size: undefined,
  email: "",
  shipping_address: {
    name: "",
    street: "",
    city: "",
    zip: "",
  },
};
let filePath = "";

const app = new App({ name: "Doppio Preferences", version: "1.0.0" });

app.ontoolresult = (result) => {
  const textContent = result.content?.find(
    (c): c is { type: "text"; text: string } => c.type === "text"
  );
  if (textContent) {
    try {
      const data: PrefsData = JSON.parse(textContent.text);
      if (data.preferences) {
        prefsData = { ...prefsData, ...data.preferences };
      }
      filePath = data.file_path || "";
      renderPrefs();
    } catch (e) {
      console.error("Failed to parse tool result:", e);
    }
  }
};

app.connect();

function createMethodButton(
  method: string,
  icon: string,
  label: string,
  desc: string
): HTMLButtonElement {
  const btn = document.createElement("button");
  btn.className = `method-btn ${prefsData.preparation === method ? "selected" : ""}`;
  btn.onclick = () => {
    prefsData.preparation = method;
    renderPrefs();
  };

  const iconDiv = document.createElement("div");
  iconDiv.className = "icon";
  iconDiv.textContent = icon;
  btn.appendChild(iconDiv);

  const labelDiv = document.createElement("div");
  labelDiv.className = "label";
  labelDiv.textContent = label;
  btn.appendChild(labelDiv);

  const descDiv = document.createElement("div");
  descDiv.className = "desc";
  descDiv.textContent = desc;
  btn.appendChild(descDiv);

  return btn;
}

function createTypeButton(type: string, label: string): HTMLButtonElement {
  const btn = document.createElement("button");
  btn.className = `type-btn ${prefsData.coffee_type === type ? "selected" : ""}`;
  btn.textContent = label;
  btn.onclick = () => {
    prefsData.coffee_type = type;
    renderPrefs();
  };
  return btn;
}

function createSizeButton(
  size: string,
  weight: string,
  name: string
): HTMLButtonElement {
  const btn = document.createElement("button");
  btn.className = `size-btn ${prefsData.default_size === size ? "selected" : ""}`;
  btn.onclick = () => {
    prefsData.default_size = size;
    renderPrefs();
  };

  const weightDiv = document.createElement("div");
  weightDiv.className = "weight";
  weightDiv.textContent = weight;
  btn.appendChild(weightDiv);

  const nameDiv = document.createElement("div");
  nameDiv.className = "name";
  nameDiv.textContent = name;
  btn.appendChild(nameDiv);

  return btn;
}

function createFormGroup(
  id: string,
  label: string,
  type: string,
  value: string,
  placeholder: string,
  onChange: (value: string) => void
): HTMLDivElement {
  const group = document.createElement("div");
  group.className = "form-group";

  const labelEl = document.createElement("label");
  labelEl.htmlFor = id;
  labelEl.textContent = label;
  group.appendChild(labelEl);

  const input = document.createElement("input");
  input.type = type;
  input.id = id;
  input.value = value;
  input.placeholder = placeholder;
  input.onchange = () => onChange(input.value);
  group.appendChild(input);

  return group;
}

function renderPrefs() {
  const appEl = document.getElementById("app");
  if (!appEl) return;

  appEl.replaceChildren();

  const address = prefsData.shipping_address || {
    name: "",
    street: "",
    city: "",
    zip: "",
  };

  // Preparation method section
  const prepSection = document.createElement("div");
  prepSection.className = "section";

  const prepTitle = document.createElement("h2");
  prepTitle.textContent = "Sposob pripravy";
  prepSection.appendChild(prepTitle);

  const methodSelector = document.createElement("div");
  methodSelector.className = "method-selector";
  methodSelector.appendChild(
    createMethodButton("filter", "\u2615", "Filter", "V60, Chemex, Aeropress")
  );
  methodSelector.appendChild(
    createMethodButton("espresso", "\u2618", "Espresso", "Pakovy kavovar")
  );
  methodSelector.appendChild(
    createMethodButton("omni", "\u2713", "Omni", "Univerzalne")
  );
  prepSection.appendChild(methodSelector);

  appEl.appendChild(prepSection);

  // Coffee type section
  const typeSection = document.createElement("div");
  typeSection.className = "section";

  const typeTitle = document.createElement("h2");
  typeTitle.textContent = "Typ kavy";
  typeSection.appendChild(typeTitle);

  const typeSelector = document.createElement("div");
  typeSelector.className = "type-selector";
  typeSelector.appendChild(createTypeButton("arabica", "Arabica"));
  typeSelector.appendChild(createTypeButton("robusta", "Robusta"));
  typeSelector.appendChild(createTypeButton("blend", "Blend"));
  typeSelector.appendChild(createTypeButton("decaf", "Decaf"));
  typeSection.appendChild(typeSelector);

  appEl.appendChild(typeSection);

  // Size section
  const sizeSection = document.createElement("div");
  sizeSection.className = "section";

  const sizeTitle = document.createElement("h2");
  sizeTitle.textContent = "Predvolena velkost";
  sizeSection.appendChild(sizeTitle);

  const sizeSelector = document.createElement("div");
  sizeSelector.className = "size-selector";
  sizeSelector.appendChild(createSizeButton("small", "220g", "Mala"));
  sizeSelector.appendChild(createSizeButton("medium", "500g", "Stredna"));
  sizeSelector.appendChild(createSizeButton("large", "1kg", "Velka"));
  sizeSection.appendChild(sizeSelector);

  appEl.appendChild(sizeSection);

  // Contact section
  const contactSection = document.createElement("div");
  contactSection.className = "section";

  const contactTitle = document.createElement("h2");
  contactTitle.textContent = "Kontaktne udaje";
  contactSection.appendChild(contactTitle);

  contactSection.appendChild(
    createFormGroup("email", "Email", "email", prefsData.email || "", "vas@email.sk", (value) => {
      prefsData.email = value;
    })
  );

  appEl.appendChild(contactSection);

  // Address section
  const addressSection = document.createElement("div");
  addressSection.className = "section";

  const addressTitle = document.createElement("h2");
  addressTitle.textContent = "Dodacia adresa";
  addressSection.appendChild(addressTitle);

  addressSection.appendChild(
    createFormGroup("name", "Meno a priezvisko", "text", address.name, "Jan Novak", (value) => {
      if (!prefsData.shipping_address)
        prefsData.shipping_address = { name: "", street: "", city: "", zip: "" };
      prefsData.shipping_address.name = value;
    })
  );

  addressSection.appendChild(
    createFormGroup("street", "Ulica a cislo", "text", address.street, "Hlavna 123", (value) => {
      if (!prefsData.shipping_address)
        prefsData.shipping_address = { name: "", street: "", city: "", zip: "" };
      prefsData.shipping_address.street = value;
    })
  );

  addressSection.appendChild(
    createFormGroup("city", "Mesto", "text", address.city, "Bratislava", (value) => {
      if (!prefsData.shipping_address)
        prefsData.shipping_address = { name: "", street: "", city: "", zip: "" };
      prefsData.shipping_address.city = value;
    })
  );

  addressSection.appendChild(
    createFormGroup("zip", "PSC", "text", address.zip, "81101", (value) => {
      if (!prefsData.shipping_address)
        prefsData.shipping_address = { name: "", street: "", city: "", zip: "" };
      prefsData.shipping_address.zip = value;
    })
  );

  appEl.appendChild(addressSection);

  // Save button
  const saveBtn = document.createElement("button");
  saveBtn.className = "btn-save";
  saveBtn.textContent = "Ulozit preferencie";
  saveBtn.onclick = () => window.savePrefs();
  appEl.appendChild(saveBtn);

  // File path
  if (filePath) {
    const filePathEl = document.createElement("p");
    filePathEl.className = "file-path";
    filePathEl.textContent = `Ulozene v: ${filePath}`;
    appEl.appendChild(filePathEl);
  }
}

function showSavedMessage() {
  const msg = document.getElementById("saved-message");
  if (msg) {
    msg.classList.add("show");
    setTimeout(() => msg.classList.remove("show"), 3000);
  }
}

// Expose functions to window
declare global {
  interface Window {
    savePrefs: () => void;
  }
}

window.savePrefs = () => {
  const params: Partial<UserPreferences> = {};

  if (prefsData.preparation) params.preparation = prefsData.preparation;
  if (prefsData.coffee_type) params.coffee_type = prefsData.coffee_type;
  if (prefsData.default_size) params.default_size = prefsData.default_size;
  if (prefsData.email) params.email = prefsData.email;

  const addr = prefsData.shipping_address;
  if (addr && (addr.name || addr.street || addr.city || addr.zip)) {
    params.shipping_address = addr;
  }

  app.callServerTool({
    name: "set_preferences",
    arguments: params,
  });

  showSavedMessage();
};
