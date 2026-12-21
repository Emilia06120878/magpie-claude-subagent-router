// Minimal zero-dependency DOM shim for testing page/app.js in node:vm.
export class FakeElement {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.parentNode = null;
    this.attributes = {};
    this.listeners = {};
    this.disabled = false;
    this.hidden = false;
    this.checked = false;
    this.value = "";
    this.textContent = "";
    this.placeholder = "";
    this.className = "";
    this.style = {
      setProperty: (key, value) => {
        this.attributes[`style-${key}`] = value;
      },
    };
  }

  set class(value) {
    this.className = value;
    this.attributes.class = value;
  }

  get class() {
    return this.className;
  }

  append(...children) {
    for (const child of children) {
      if (child?.parentNode) child.parentNode.removeChild(child);
      this.children.push(child);
      if (child) child.parentNode = this;
    }
  }

  prepend(child) {
    if (child?.parentNode) child.parentNode.removeChild(child);
    this.children.unshift(child);
    if (child) child.parentNode = this;
  }

  appendChild(child) {
    this.append(child);
    return child;
  }

  removeChild(child) {
    this.children = this.children.filter((item) => item !== child);
    child.parentNode = null;
  }

  replaceChildren(...children) {
    for (const child of this.children) child.parentNode = null;
    this.children = [];
    this.append(...children);
  }

  remove() {
    this.parentNode?.removeChild(this);
  }

  setAttribute(key, value) {
    this.attributes[key] = String(value);
    if (key === "type" && value === "search") this.value ||= "";
  }

  getAttribute(key) {
    return this.attributes[key];
  }

  addEventListener(name, fn) {
    (this.listeners[name] ||= []).push(fn);
  }

  dispatch(name, extra = {}) {
    const event = { target: this, preventDefault: () => {}, ...extra };
    for (const fn of this.listeners[name] || []) fn(event);
  }

  click() {
    this.dispatch("click");
  }

  focus() {}

  walk() {
    return [this, ...this.children.flatMap((child) => child.walk())];
  }

  queryAll(predicate) {
    return this.walk().filter(predicate);
  }

  text() {
    return this.textContent + this.children.map((child) => child.text()).join("");
  }
}

export function makePage(documentIds) {
  const inputIds = new Set(["search", "prompt-reinforcement"]);
  const elements = new Map(
    documentIds.map((id) => [
      id,
      new FakeElement(inputIds.has(id) ? "input" : id === "routing-mode" ? "select" : "div"),
    ]),
  );

  if (elements.has("routing-mode")) {
    for (const value of ["strict", "prefer"]) {
      const option = elements.get("routing-mode").appendChild(new FakeElement("option"));
      option.value = value;
    }
  }
  if (elements.has("prompt-reinforcement")) {
    elements.get("prompt-reinforcement").checked = true;
  }
  if (elements.has("prompt-modal")) {
    elements.get("prompt-modal").hidden = true;
  }

  const docListeners = {};
  const document = {
    documentElement: new FakeElement("html"),
    head: new FakeElement("head"),
    activeElement: null,
    title: "",
    createElement: (tag) => new FakeElement(tag),
    getElementById: (id) => {
      if (!elements.has(id)) throw new Error(`Unknown test element: ${id}`);
      return elements.get(id);
    },
    addEventListener: (name, fn) => {
      (docListeners[name] ||= []).push(fn);
    },
    dispatch: (name, event = {}) => {
      for (const fn of docListeners[name] || []) fn(event);
    },
  };
  return { document, elements };
}
