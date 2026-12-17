const tabs = [...document.querySelectorAll('[role="tab"]')];
const panels = [...document.querySelectorAll('[role="tabpanel"]')];
const root = document.documentElement;
const themeToggle = document.querySelector(".theme-toggle");
const paletteSelect = document.querySelector("#palette-select");
const languageSelect = document.querySelector("#language-select");
const translationStatus = document.querySelector("#translation-status");
const translationWidget = document.querySelector("#google_translate_element");
const zoomOutput = document.querySelector("#zoom-level");
const zoomButtons = [...document.querySelectorAll("[data-zoom]")];
const zoomSteps = [1, 1.1, 1.2, 1.3, 1.4];

const savedTheme = localStorage.getItem("jrotc-theme");
const initialTheme = savedTheme || (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
root.dataset.theme = initialTheme;
themeToggle.setAttribute("aria-pressed", String(initialTheme === "dark"));
themeToggle.setAttribute("aria-label", initialTheme === "dark" ? "Switch to light mode" : "Switch to dark mode");
themeToggle.querySelector(".theme-toggle-label").textContent = initialTheme === "dark" ? "Light mode" : "Dark mode";

const savedPalette = localStorage.getItem("jrotc-palette") || "olive";
root.dataset.palette = savedPalette;
paletteSelect.value = savedPalette;

const savedZoom = Number(localStorage.getItem("jrotc-page-zoom"));
let currentZoom = zoomSteps.includes(savedZoom) ? savedZoom : 1;

function applyZoom(value) {
  currentZoom = value;
  root.style.zoom = String(currentZoom);
  zoomOutput.textContent = `${Math.round(currentZoom * 100)}%`;
  const index = zoomSteps.indexOf(currentZoom);
  zoomButtons.forEach((button) => {
    button.disabled = (button.dataset.zoom === "down" && index === 0)
      || (button.dataset.zoom === "up" && index === zoomSteps.length - 1);
  });
  localStorage.setItem("jrotc-page-zoom", String(currentZoom));
}

applyZoom(currentZoom);

zoomButtons.forEach((button) => {
  button.addEventListener("click", () => {
    const currentIndex = zoomSteps.indexOf(currentZoom);
    if (button.dataset.zoom === "reset") applyZoom(1);
    else if (button.dataset.zoom === "up") applyZoom(zoomSteps[Math.min(currentIndex + 1, zoomSteps.length - 1)]);
    else applyZoom(zoomSteps[Math.max(currentIndex - 1, 0)]);
  });
});

themeToggle.addEventListener("click", () => {
  const isDark = root.dataset.theme !== "dark";
  root.dataset.theme = isDark ? "dark" : "light";
  themeToggle.setAttribute("aria-pressed", String(isDark));
  themeToggle.setAttribute("aria-label", isDark ? "Switch to light mode" : "Switch to dark mode");
  themeToggle.querySelector(".theme-toggle-label").textContent = isDark ? "Light mode" : "Dark mode";
  localStorage.setItem("jrotc-theme", root.dataset.theme);
});

paletteSelect.addEventListener("change", () => {
  root.dataset.palette = paletteSelect.value;
  localStorage.setItem("jrotc-palette", paletteSelect.value);
});

const supportedLanguages = new Set([...languageSelect.options].map((option) => option.value));
const savedLanguage = localStorage.getItem("jrotc-language");
if (supportedLanguages.has(savedLanguage)) languageSelect.value = savedLanguage;
let activeLanguage = supportedLanguages.has(savedLanguage) ? savedLanguage : "en";

function setTranslationStatus(message) {
  window.clearTimeout(translationStatusTimeout);
  translationStatusTimeout = undefined;
  translationStatus.textContent = message;
}

let translationStatusTimeout;

function hasActiveGoogleTranslation() {
  const translationCookie = document.cookie
    .split(";")
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith("googtrans="));

  return Boolean(translationCookie && translationCookie.slice("googtrans=".length) !== "/en/en");
}

function clearGoogleTranslationCookie() {
  const hostname = window.location.hostname;
  const currentDirectory = window.location.pathname.slice(0, window.location.pathname.lastIndexOf("/")) || "/";
  const paths = new Set(["/", currentDirectory, window.location.pathname]);
  const domains = hostname ? ["", `; domain=${hostname}`, `; domain=.${hostname}`] : [""];

  paths.forEach((path) => {
    domains.forEach((domain) => {
      document.cookie = `googtrans=; max-age=0; path=${path}${domain}`;
    });
  });
}

function applyLanguage(language) {
  const shouldReloadInEnglish = language === "en"
    && (activeLanguage !== "en" || hasActiveGoogleTranslation());
  activeLanguage = language;
  root.lang = language;
  root.dir = language === "ar" ? "rtl" : "ltr";
  localStorage.setItem("jrotc-language", language);

  if (shouldReloadInEnglish) {
    setTranslationStatus("");
    clearGoogleTranslationCookie();
    window.location.reload();
    return;
  }

  const googleLanguageSelect = translationWidget.querySelector(".goog-te-combo");
  if (!googleLanguageSelect) {
    setTranslationStatus(language === "en" ? "" : "Translation is not ready yet. Please try again shortly.");
    return;
  }

  googleLanguageSelect.value = language === "en" ? "" : language;
  googleLanguageSelect.dispatchEvent(new Event("change"));
  if (language === "en") {
    setTranslationStatus("");
    return;
  }

  const message = "Translating the page. This may take a moment.";
  setTranslationStatus(message);
  translationStatusTimeout = window.setTimeout(() => {
    if (translationStatus.textContent === message) {
      translationStatus.textContent = "";
      translationStatusTimeout = undefined;
    }
  }, 5000);
}

languageSelect.addEventListener("change", () => applyLanguage(languageSelect.value));

let translationWidgetReady = false;
let translationLoadTimeout;
window.googleTranslateElementInit = () => {
  window.clearTimeout(translationLoadTimeout);
  try {
    new window.google.translate.TranslateElement(
      {
        pageLanguage: "en",
        includedLanguages: [...supportedLanguages].filter((language) => language !== "en").join(","),
        autoDisplay: false,
      },
      "google_translate_element",
    );
  } catch (error) {
    languageSelect.disabled = true;
    setTranslationStatus("The translation service could not be initialized.");
    console.error("The translation service could not be initialized.", error);
    return;
  }

  const enableLanguageControl = () => {
    if (!translationWidget.querySelector(".goog-te-combo")) return false;
    translationWidgetReady = true;
    languageSelect.disabled = false;
    applyLanguage(languageSelect.value);
    return true;
  };

  if (enableLanguageControl()) return;

  const widgetObserver = new MutationObserver(() => {
    if (enableLanguageControl()) widgetObserver.disconnect();
  });
  widgetObserver.observe(translationWidget, { childList: true, subtree: true });

  window.setTimeout(() => {
    widgetObserver.disconnect();
    if (!translationWidgetReady) {
      languageSelect.disabled = true;
      setTranslationStatus("The translation service is unavailable. Check your connection and reload the page.");
    }
  }, 10000);
};

const translationScript = document.createElement("script");
translationScript.src = "https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit";
translationScript.async = true;
translationScript.onerror = () => {
  window.clearTimeout(translationLoadTimeout);
  languageSelect.disabled = true;
  setTranslationStatus("The translation service is unavailable. Check your connection and reload the page.");
};
document.head.append(translationScript);
translationLoadTimeout = window.setTimeout(() => {
  if (!translationWidgetReady) {
    languageSelect.disabled = true;
    setTranslationStatus("The translation service is unavailable. Check your connection and reload the page.");
  }
}, 10000);

function activateTab(name, moveFocus = false) {
  const selectedTab = tabs.find((tab) => tab.dataset.tab === name);
  if (!selectedTab) return;

  tabs.forEach((tab) => {
    const selected = tab === selectedTab;
    tab.classList.toggle("is-active", selected);
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
  });

  panels.forEach((panel) => {
    const selected = panel.dataset.panel === name;
    panel.classList.toggle("is-active", selected);
    panel.hidden = !selected;
  });

  if (moveFocus) selectedTab.focus();
}

tabs.forEach((tab, index) => {
  tab.addEventListener("click", () => activateTab(tab.dataset.tab));
  tab.addEventListener("keydown", (event) => {
    let nextIndex;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % tabs.length;
    else if (event.key === "ArrowLeft") nextIndex = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = tabs.length - 1;
    else return;

    event.preventDefault();
    activateTab(tabs[nextIndex].dataset.tab, true);
  });
});

document.querySelectorAll("[data-open-tab]").forEach((link) => {
  link.addEventListener("click", (event) => {
    event.preventDefault();
    activateTab(link.dataset.openTab);
    const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    document.querySelector(".topic-nav").scrollIntoView({ behavior });
  });
});

