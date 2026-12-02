"use strict";

// 卡牌資料與介面邏輯全部在本檔，無需外部程式庫或網路連線。
(() => {
  const decks = {
    driver: ["超高齡社會來臨", "AI 助理人手一個", "夏天常超過 40 度", "多數人遠距工作", "無人機配送成為日常", "用電需要配額", "所有證件都數位化", "少子化讓校園大量整併"],
    scene: ["捷運車廂", "夜市", "社區公園", "醫院候診區", "大學教室", "傳統市場", "便利商店", "自家廚房"],
    role: ["獨居長者", "外送員", "國小學童", "視障者", "新住民媽媽", "輪班護理師", "高中生", "退休志工"]
  };
  const names = { driver: "驅動力", scene: "場景", role: "角色" };
  const keys = Object.keys(decks);
  const storageKeys = { favorites: "future-cards.favorites.v1", theme: "future-cards.theme.v1" };
  const current = { driver: null, scene: null, role: null };
  const locked = { driver: false, scene: false, role: false };
  const elements = Object.fromEntries(keys.map(key => [key, document.querySelector(`[data-deck="${key}"]`)]));
  const drawButton = document.querySelector("#draw-button");
  const saveButton = document.querySelector("#save-button");
  const copyButton = document.querySelector("#copy-button");
  const themeButton = document.querySelector("#theme-toggle");
  const challenge = document.querySelector("#challenge-text");
  const hint = document.querySelector("#draw-hint");
  const list = document.querySelector("#favorites-list");
  const status = document.querySelector("#status-message");
  const dialog = document.querySelector("#copy-dialog");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let drawing = false;
  let toastTimer;

  function readStorage(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function writeStorage(key, value) {
    try { localStorage.setItem(key, value); return true; } catch { return false; }
  }
  function announce(message) {
    clearTimeout(toastTimer);
    status.textContent = message;
    status.classList.add("is-visible");
    toastTimer = setTimeout(() => status.classList.remove("is-visible"), 4200);
  }
  function isValidCards(value) {
    return value && keys.every(key => decks[key].includes(value[key]));
  }
  function makeText(cards) {
    return `2040 年，${cards.driver}。我們可以如何為${cards.role}，在${cards.scene}設計更好的體驗？`;
  }
  function signature(cards) { return keys.map(key => cards[key]).join("|索引|"); }
  function loadFavorites() {
    try {
      const data = JSON.parse(readStorage(storageKeys.favorites) || "[]");
      if (!Array.isArray(data)) return [];
      const seen = new Set();
      return data.filter(item => {
        if (!isValidCards(item)) return false;
        const key = signature(item);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      }).map(item => Object.fromEntries(keys.map(key => [key, item[key]])));
    } catch { return []; }
  }
  let favorites = loadFavorites();

  function setTheme(theme) {
    const dark = theme === "dark";
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    themeButton.setAttribute("aria-pressed", String(dark));
    themeButton.setAttribute("aria-label", dark ? "切換淺色模式" : "切換深色模式");
    themeButton.querySelector("use").setAttribute("href", dark ? "#sun" : "#moon");
  }
  const savedTheme = readStorage(storageKeys.theme);
  setTheme(savedTheme === "dark" || savedTheme === "light" ? savedTheme : window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  themeButton.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    setTheme(next);
    if (!writeStorage(storageKeys.theme, next)) announce("已切換外觀；此瀏覽器目前無法記住設定。");
  });

  function updateControls() {
    const ready = isValidCards(current);
    const allLocked = keys.every(key => locked[key]);
    drawButton.disabled = drawing || allLocked;
    drawButton.querySelector("span").textContent = drawing ? "正在揭曉未來…" : allLocked ? "解鎖卡牌後再抽" : ready ? "再抽一次，探索其他可能" : "抽卡，遇見一種未來";
    saveButton.disabled = drawing || !ready || favorites.some(item => signature(item) === signature(current));
    saveButton.querySelector("span").textContent = ready && favorites.some(item => signature(item) === signature(current)) ? "已收藏" : "收藏挑戰";
    copyButton.disabled = drawing || !ready;
    keys.forEach(key => { elements[key].querySelector(".lock-button").disabled = drawing || !current[key]; });
    const count = keys.filter(key => locked[key]).length;
    hint.textContent = allLocked ? "三張卡都已鎖定，解鎖任一張即可繼續探索。" : count ? `已鎖定 ${count} 張卡，再抽時會保留它們。` : "不需要標準答案，只需要一點好奇心。";
  }
  function renderChallenge() {
    // 使用文字節點建立內容，收藏資料不會被當成 HTML 執行。
    challenge.replaceChildren();
    const appendHighlight = value => {
      const mark = document.createElement("mark");
      mark.textContent = value;
      challenge.append(mark);
    };
    challenge.append("2040 年，");
    appendHighlight(current.driver);
    challenge.append("。我們可以如何為");
    appendHighlight(current.role);
    challenge.append("，在");
    appendHighlight(current.scene);
    challenge.append("設計更好的體驗？");
  }
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  drawButton.addEventListener("click", async () => {
    if (drawing || keys.every(key => locked[key])) return;
    drawing = true;
    updateControls();
    document.querySelector(".cards-grid").setAttribute("aria-busy", "true");
    try {
      // 逐張等待翻牌完成，鎖定卡牌完全跳過。排除原值，確保未鎖定卡會更換。
      for (const key of keys) {
        if (locked[key]) continue;
        const element = elements[key];
        element.classList.remove("is-revealed");
        element.querySelector(".card-front").setAttribute("aria-hidden", "true");
        element.querySelector(".card-back").setAttribute("aria-hidden", "false");
        if (current[key] && !reducedMotion.matches) await wait(440);
        const choices = decks[key].filter(value => value !== current[key]);
        current[key] = choices[Math.floor(Math.random() * choices.length)];
        element.querySelector(".card-value").textContent = current[key];
        element.classList.add("is-revealed");
        element.querySelector(".card-front").setAttribute("aria-hidden", "false");
        element.querySelector(".card-back").setAttribute("aria-hidden", "true");
        await wait(reducedMotion.matches ? 0 : 480);
      }
      renderChallenge();
    } finally {
      drawing = false;
      document.querySelector(".cards-grid").setAttribute("aria-busy", "false");
      updateControls();
    }
  });
  keys.forEach(key => {
    const element = elements[key];
    const button = element.querySelector(".lock-button");
    button.addEventListener("click", () => {
      if (drawing || !current[key]) return;
      locked[key] = !locked[key];
      element.classList.toggle("is-locked", locked[key]);
      button.setAttribute("aria-pressed", String(locked[key]));
      button.setAttribute("aria-label", `${locked[key] ? "解鎖" : "鎖定"}${names[key]}`);
      button.querySelector("use").setAttribute("href", locked[key] ? "#lock" : "#unlock");
      button.querySelector("span").textContent = locked[key] ? "已鎖定・點此解鎖" : "鎖定這張卡";
      updateControls();
    });
  });

  function actionButton(icon, label, action) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "icon-button";
    button.setAttribute("aria-label", label);
    button.title = label;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("aria-hidden", "true");
    const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    use.setAttribute("href", `#${icon}`);
    svg.append(use);
    button.append(svg);
    button.addEventListener("click", action);
    return button;
  }
  function renderFavorites() {
    list.replaceChildren();
    document.querySelector("#favorites-empty").hidden = favorites.length > 0;
    document.querySelector("#favorite-count").textContent = String(favorites.length);
    document.querySelector("#list-count").textContent = String(favorites.length);
    favorites.forEach((item, index) => {
      const li = document.createElement("li");
      li.className = "favorite-item";
      const content = document.createElement("div");
      const text = document.createElement("p");
      text.textContent = makeText(item);
      const tags = document.createElement("div");
      tags.className = "favorite-tags";
      keys.forEach(key => {
        const tag = document.createElement("span");
        tag.textContent = item[key];
        tags.append(tag);
      });
      content.append(text, tags);
      const actions = document.createElement("div");
      actions.className = "favorite-actions";
      actions.append(actionButton("copy", `複製第 ${index + 1} 則收藏`, () => copyText(makeText(item))));
      actions.append(actionButton("trash", `刪除第 ${index + 1} 則收藏`, () => {
        const next = favorites.filter(saved => signature(saved) !== signature(item));
        if (!writeStorage(storageKeys.favorites, JSON.stringify(next))) {
          announce("目前無法更新收藏儲存空間，請確認瀏覽器允許儲存資料後再試。");
          return;
        }
        favorites = next;
        renderFavorites();
        updateControls();
        const remaining = list.querySelectorAll(".favorite-actions button:last-child");
        (remaining[Math.min(index, remaining.length - 1)] || document.querySelector(".favorites-link")).focus();
        announce("已刪除這則收藏。");
      }));
      li.append(content, actions);
      list.append(li);
    });
  }
  saveButton.addEventListener("click", () => {
    if (drawing || !isValidCards(current) || favorites.some(item => signature(item) === signature(current))) return;
    const next = [{ ...current }, ...favorites];
    if (!writeStorage(storageKeys.favorites, JSON.stringify(next))) {
      announce("收藏未儲存：瀏覽器儲存空間不可用或已滿，請先複製文字保留。");
      return;
    }
    favorites = next;
    renderFavorites();
    updateControls();
    announce("已收藏，靈感替你留好了。");
  });

  async function copyText(text) {
    const previousFocus = document.activeElement;
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(text);
      announce("已複製挑戰文字。");
      return;
    } catch { /* 直接開啟檔案時，改用不需要安全來源的傳統複製方式。 */ }
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("aria-label", "待複製文字");
    textarea.style.cssText = "position:fixed;top:0;left:0;opacity:0;font-size:16px;";
    document.body.append(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    let copied = false;
    try { copied = document.execCommand("copy"); } catch { /* 保留手動複製途徑。 */ }
    textarea.remove();
    previousFocus?.focus();
    if (copied) { announce("已複製挑戰文字。"); return; }
    const manual = document.querySelector("#manual-copy");
    manual.value = text;
    dialog.showModal();
    manual.focus();
    manual.select();
  }
  copyButton.addEventListener("click", () => {
    if (!drawing && isValidCards(current)) copyText(makeText(current));
  });
  document.querySelector("#close-dialog").addEventListener("click", () => dialog.close());
  renderFavorites();
  updateControls();
})();
