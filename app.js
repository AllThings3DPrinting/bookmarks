const categoriesElement = document.querySelector("#categories");
const statusElement = document.querySelector("#status");
const accessPanel = document.querySelector("#access-panel");
const accessMessage = document.querySelector("#access-message");
const accessForm = document.querySelector("#access-form");
const adminPasswordInput = accessForm.elements.password;
const adminPasswordControl = adminPasswordInput.closest(".field");
const categoryDialog = document.querySelector("#category-dialog");
const categoryForm = document.querySelector("#category-form");
const bookmarkDialog = document.querySelector("#bookmark-dialog");
const bookmarkForm = document.querySelector("#bookmark-form");
const settingsDialog = document.querySelector("#settings-dialog");
const settingsForm = document.querySelector("#settings-form");
const helpTour = document.querySelector("#help-tour");
const helpTourCard = document.querySelector("#help-tour-card");
const helpTourTitle = document.querySelector("#help-tour-title");
const helpTourDescription = document.querySelector("#help-tour-description");
const helpTourStep = document.querySelector("#help-tour-step");
const helpTourBack = document.querySelector("#help-tour-back");
const helpTourNext = document.querySelector("#help-tour-next");
const adminTools = document.querySelector("#admin-tools");
const restoreDialog = document.querySelector("#restore-dialog");
const restoreFileInput = document.querySelector("#restore-file");
const addUserDialog = document.querySelector("#add-user-dialog");
const addUserForm = document.querySelector("#add-user-form");
const restoreMessage = document.querySelector("#restore-message");
const restoreConfirmButton = document.querySelector("#confirm-restore");
const contributorRequestDialog = document.querySelector("#contributor-request-dialog");
const contributorRequestForm = document.querySelector("#contributor-request-form");
const compactToggle = document.querySelector("#compact-toggle");
const categorySortSelect = document.querySelector("#category-sort");
const columnCountSelect = document.querySelector("#column-count");

const CATEGORY_TITLE_SIZES = { small: 12, medium: 14, large: 17 };
const BOOKMARK_TITLE_SIZES = { small: 11, medium: 12.5, large: 14 };
const DEFAULT_PREFERENCES = {
  columns: 5,
  categoryHeaderSize: 14,
  bookmarkTextSize: 13,
  categoryTitleSize: "medium",
  bookmarkTitleSize: "medium",
  darkMode: true,
  palette: "classic",
  showNotes: false,
  showCategoryBorders: true,
  showCategoryCounts: false,
  showFavicons: true,
  showNotesTooltip: false,
  allowDragAndDrop: true,
  addBookmarkPosition: "top",
  backgroundImageUrl: "",
  maxBookmarksPerCategory: 0,
  categorySort: "custom",
  compact: false,
  categoryOrder: [],
  categoryColumns: {},
  collapsedCategories: [],
  bookmarkOrder: {},
  bookmarkSort: {},
  bookmarkUsage: {},
  helpCompleted: false
};
const NEW_USER_DEFAULT_PREFERENCES = {
  ...DEFAULT_PREFERENCES,
  columns: 6,
  categoryHeaderSize: 21,
  categoryTitleSize: "large",
  bookmarkTitleSize: "medium",
  darkMode: true,
  palette: "classic",
  showNotes: false,
  showCategoryBorders: true,
  showCategoryCounts: false,
  showFavicons: true,
  showNotesTooltip: true,
  allowDragAndDrop: true,
  addBookmarkPosition: "top",
  backgroundImageUrl: "",
  maxBookmarksPerCategory: 0,
  categorySort: "balanced",
  compact: false
};
const ITEM_COLORS = {
  default: {},
  blue: { header: "#344963", bookmark: "#8ab8ff" },
  teal: { header: "#315357", bookmark: "#74d6d0" },
  green: { header: "#36533d", bookmark: "#a3d893" },
  yellow: { header: "#5c5030", bookmark: "#f0d47a" },
  orange: { header: "#61432f", bookmark: "#ffb078" },
  red: { header: "#603a42", bookmark: "#ff9a9a" },
  purple: { header: "#493b5e", bookmark: "#c1a2ff" }
};
const MAX_REFERENCE_CONTENT_WIDTH = 1704;
const REFERENCE_COLUMN_WIDTH = 330;
const REFERENCE_COLUMN_GAP = 14;
const USER_ID_STORAGE_KEY = "all-things-3d-printing-user-id";
const LIBRARY_STORAGE_KEY = "all-things-3d-printing-library";
const PREFERENCES_STORAGE_KEY = "all-things-3d-printing-preferences";
const BACKUP_FORMAT = "all-things-3d-printing";
const BACKUP_VERSION = 2;
const MAX_BACKUP_FILE_BYTES = 1_100_000;
const MAX_CATEGORIES_BYTES = 1_000_000;
const BLOCKED_FAVICON_HOST_SUFFIXES = [
  ".localhost",
  ".local",
  ".localdomain",
  ".internal",
  ".test",
  ".invalid",
  ".example",
  ".home.arpa",
  ".onion"
];
const SIGN_IN_MESSAGE = "The static library is ready.";

let categories = [];
let revision = 0;
let preferences = structuredClone(DEFAULT_PREFERENCES);
let draftPreferences = null;
let currentUser = null;
let currentUserId = "";
let helpPromptedForUserId = "";
let helpTourSteps = [];
let helpTourIndex = 0;
let helpTourTarget = null;
let helpTourReturnFocus = null;
let categoryBeingEdited = null;
let bookmarkBeingEdited = null;
let activeCategoryId = null;
let saving = false;
let savingPreferences = false;
let draggedItem = null;
let activeDropTarget = null;
let renderedColumnCount = 0;
let renderedContainerWidth = 0;
let renderedViewportWidth = 0;
let resizeTimer = 0;
let bookmarkUsageSaveTimer = 0;
let bookmarkUsageVersion = 0;
let restoreBackupCategories = null;
let restoreBackupMetadata = null;
let restoreExpectedRevision = null;
let restorePreviewRevision = null;
let restoreBackupDownloaded = false;

class ApiError extends Error {
  constructor(message, status, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function api(method = "GET", body) {
  if (method === "GET") {
    let savedPreferences = {};
    try {
      savedPreferences = JSON.parse(localStorage.getItem(PREFERENCES_STORAGE_KEY) || "null") || {};
    } catch {}
    try {
      const saved = JSON.parse(localStorage.getItem(LIBRARY_STORAGE_KEY) || "null");
      if (saved && Array.isArray(saved.categories) && Number.isSafeInteger(saved.revision)) {
        return { categories: addRuntimeIds(saved.categories), revision: saved.revision, preferences: savedPreferences, user: { user_id: "local", display_name: "Local editor", is_admin: false } };
      }
    } catch {}
    const response = await fetch("./library.json", { cache: "no-store" });
    if (!response.ok) throw new ApiError(`Could not load the library index (HTTP ${response.status}).`, response.status);
    const manifest = await response.json();
    if (!manifest || !Array.isArray(manifest.categories)) {
      throw new ApiError("The library index does not contain a category file list.", 500);
    }
    const categoryFiles = await Promise.all(manifest.categories.map(async file => {
      if (typeof file !== "string" || !/^categories\/[a-z0-9-]+\/category\.json$/.test(file)) {
        throw new ApiError("The library index contains an invalid category file path.", 500);
      }
      const categoryResponse = await fetch(`./${file}`, { cache: "no-store" });
      if (!categoryResponse.ok) {
        throw new ApiError(`Could not load category file "${file}" (HTTP ${categoryResponse.status}).`, categoryResponse.status);
      }
      return categoryResponse.json();
    }));
    const categories = addRuntimeIds(categoryFiles);
    if (!validBackupCategories(categories)) {
      throw new ApiError("One or more category files contain invalid bookmark data.", 500);
    }
    return {
      categories,
      revision: Number.isSafeInteger(manifest.revision) ? manifest.revision : 0,
      preferences: savedPreferences,
      user: { user_id: "local", display_name: "Local editor", is_admin: false }
    };
  }
  if (method === "PUT") {
    const latest = await api("GET");
    const revision = latest.revision + 1;
    localStorage.setItem(LIBRARY_STORAGE_KEY, JSON.stringify({ categories: body.categories, revision }));
    return { revision };
  }
  if (method === "PATCH") {
    localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(body.preferences));
    return { preferences: body.preferences };
  }
  if (method === "POST" && body?.action === "export_backup") {
    const latest = await api("GET");
    return { categories: latest.categories, revision: latest.revision };
  }
  if (method === "POST" && body?.action === "restore_backup") {
    const revision = (await api("GET")).revision + 1;
    localStorage.setItem(LIBRARY_STORAGE_KEY, JSON.stringify({ categories: body.categories, revision }));
    return { revision };
  }
  if (method === "POST" && body?.action === "verify") {
    return { user: { user_id: "local", display_name: "Local editor", is_admin: false } };
  }
  if (method === "POST" && body?.action === "signout") return {};
  throw new ApiError("This static GitHub Pages build does not support server-side actions.", 400);
}

function setStatus(message, isError = false) {
  statusElement.textContent = message;
  statusElement.classList.toggle("error", isError);
}

function setAccountLabel() {
  const label = document.querySelector("#account-label");
  label.textContent = "Local browser view";
}

function resetAdminPasswordPrompt() {
  adminPasswordControl.hidden = true;
  adminPasswordInput.required = false;
  adminPasswordInput.value = "";
  accessForm.querySelector('button[type="submit"]').textContent = "Verify ID";
}

function requestAdminPassword(userId, message) {
  showAccess(message, true);
  accessForm.elements.userId.value = userId;
  adminPasswordControl.hidden = false;
  adminPasswordInput.required = true;
  accessForm.querySelector('button[type="submit"]').textContent = "Sign in";
  adminPasswordInput.focus();
}

function showAccess(message, askForId) {
  currentUser = null;
  adminTools.hidden = true;
  preferences = structuredClone(DEFAULT_PREFERENCES);
  draftPreferences = null;
  resetAdminPasswordPrompt();
  applyPreferences(preferences);
  if (settingsDialog.open) settingsDialog.close();
  document.querySelector("#app").hidden = true;
  accessPanel.hidden = false;
  accessMessage.textContent = message;
  accessForm.hidden = !askForId;
  document.querySelector("#change-user").hidden = true;
  setAccountLabel();
}

function showApp(result) {
  currentUser = result.user;
  categories = Array.isArray(result.categories) ? result.categories : [];
  revision = result.revision;
  const savedPreferences = result.preferences || {};
  const hasSavedPreferences = Object.keys(savedPreferences).length > 0;
  const defaultPreferences = hasSavedPreferences
    ? DEFAULT_PREFERENCES
    : NEW_USER_DEFAULT_PREFERENCES;
  const defaultBookmarkSort = hasSavedPreferences
    ? {}
    : Object.fromEntries(
      categories.filter(validateCategory).map(category => [category.id, "alphabetical"])
    );
  const hasPresetTextSizes = ["small", "medium", "large"].includes(savedPreferences.categoryTitleSize) &&
    ["small", "medium", "large"].includes(savedPreferences.bookmarkTitleSize);
  preferences = {
    ...structuredClone(defaultPreferences),
    ...savedPreferences,
    categoryTitleSize: hasPresetTextSizes
      ? savedPreferences.categoryTitleSize
      : defaultPreferences.categoryTitleSize,
    bookmarkTitleSize: hasPresetTextSizes
      ? savedPreferences.bookmarkTitleSize
      : defaultPreferences.bookmarkTitleSize,
    darkMode: typeof savedPreferences.darkMode === "boolean"
      ? savedPreferences.darkMode
      : savedPreferences.palette
        ? savedPreferences.palette !== "light"
        : defaultPreferences.darkMode,
    showCategoryCounts: hasPresetTextSizes
      ? savedPreferences.showCategoryCounts ?? defaultPreferences.showCategoryCounts
      : defaultPreferences.showCategoryCounts,
    categoryColumns: savedPreferences.categoryColumns || {},
    collapsedCategories: Array.isArray(savedPreferences.collapsedCategories)
      ? savedPreferences.collapsedCategories
      : [],
    bookmarkOrder: savedPreferences.bookmarkOrder || {},
    bookmarkSort: savedPreferences.bookmarkSort || defaultBookmarkSort,
    bookmarkUsage: savedPreferences.bookmarkUsage || {}
  };
  applyPreferences(preferences);
  accessPanel.hidden = true;
  document.querySelector("#app").hidden = false;
  adminTools.hidden = true;
  document.querySelector("#change-user").hidden = true;
  setAccountLabel();
  render();
  if (!preferences.helpCompleted && helpPromptedForUserId !== currentUser.user_id) {
    startHelpTour();
  }
}

function getHelpTourSteps() {
  const hasCategory = categoriesElement.querySelector(".category");
  const hasBookmark = categoriesElement.querySelector(".bookmark");
  return [
    {
      selector: null,
      title: "Welcome to your 3D printing library",
      description: "This short tour points out the main tools. The links and categories are shared with everyone who has access."
    },
    {
      selector: "#search",
      title: "Find a link",
      description: "Search bookmark titles and notes here. Matching results update as you type."
    },
    {
      selector: "#category-sort",
      title: "Arrange your view",
      description: "Choose how categories are sorted here. Use the Columns menu beside it to change how many columns you see."
    },
    {
      selector: "#add-category",
      title: "Create a category",
      description: "Use Add category to create a section, such as Printers, Materials, or Troubleshooting."
    },
    {
      selector: hasCategory ? ".category-actions [data-action='add-bookmark']" : null,
      title: "Add a bookmark",
      description: "In a category, press + to add a website. Give it a title and URL, then add a visual note if it will help the team."
    },
    {
      selector: hasBookmark ? ".bookmark" : null,
      title: "Edit bookmarks and notes",
      description: "Hover over a bookmark to reveal its pencil and delete controls. Edit a bookmark to change its title, URL, color, favicon, or visual note."
    },
    {
      selector: hasCategory ? ".category-actions [data-action='toggle-category-menu']" : null,
      title: "Manage categories",
      description: "The gear menu lets you edit, recolor, or delete a category. Drag categories or bookmarks to rearrange them when enabled."
    },
    {
      selector: "#display-settings",
      title: "Make the page yours",
      description: "Display settings control themes, columns, notes, favicons, and more. These preferences are saved in this browser."
    },
    {
      selector: "#reload",
      title: "Changes are shared",
      description: "Edits to categories and bookmarks are visible to everyone. Use Reload to fetch the latest library."
    },
    {
      selector: "#change-user",
      title: "Switch accounts",
      description: "Updates published by repository maintainers are shared through the category files in the categories folder."
    }
  ];
}

function positionHelpTourCard() {
  const cardRect = helpTourCard.getBoundingClientRect();
  if (!helpTourTarget) {
    helpTourCard.style.left = `${Math.max(16, (window.innerWidth - cardRect.width) / 2)}px`;
    helpTourCard.style.top = `${Math.max(16, (window.innerHeight - cardRect.height) / 2)}px`;
    return;
  }
  const targetRect = helpTourTarget.getBoundingClientRect();
  const belowTop = targetRect.bottom + 14;
  const aboveTop = targetRect.top - cardRect.height - 14;
  const top = belowTop + cardRect.height <= window.innerHeight - 16 || aboveTop < 16
    ? belowTop
    : aboveTop;
  const left = Math.min(
    window.innerWidth - cardRect.width - 16,
    Math.max(16, targetRect.left + targetRect.width / 2 - cardRect.width / 2)
  );
  helpTourCard.style.left = `${left}px`;
  helpTourCard.style.top = `${Math.min(window.innerHeight - cardRect.height - 16, Math.max(16, top))}px`;
}

function renderHelpTourStep() {
  const step = helpTourSteps[helpTourIndex];
  if (helpTourTarget) helpTourTarget.classList.remove("tour-highlight");
  helpTourTarget = step.selector ? document.querySelector(step.selector) : null;
  helpTourTitle.textContent = step.title;
  helpTourDescription.textContent = step.description;
  helpTourStep.textContent = `Step ${helpTourIndex + 1} of ${helpTourSteps.length}`;
  helpTourBack.disabled = helpTourIndex === 0;
  helpTourNext.textContent = helpTourIndex === helpTourSteps.length - 1 ? "Finish" : "Next";
  if (helpTourTarget) {
    helpTourTarget.scrollIntoView({ block: "center", inline: "nearest" });
    helpTourTarget.classList.add("tour-highlight");
  }
  requestAnimationFrame(positionHelpTourCard);
}

function startHelpTour() {
  if (helpTour.hidden) {
    helpTourReturnFocus = document.activeElement;
    helpTourSteps = getHelpTourSteps();
    helpTourIndex = 0;
    helpPromptedForUserId = currentUser.user_id;
    helpTour.hidden = false;
    helpTourCard.hidden = false;
    document.body.classList.add("help-tour-active");
  }
  renderHelpTourStep();
  helpTourNext.focus();
}

function persistHelpTourCompletion(userId) {
  if (!currentUser || currentUserId !== userId || preferences.helpCompleted) return;
  if (savingPreferences) {
    window.setTimeout(() => persistHelpTourCompletion(userId), 50);
    return;
  }
  void saveUserPreferences({ ...preferences, helpCompleted: true }, false, false);
}

function finishHelpTour() {
  if (helpTour.hidden) return;
  if (helpTourTarget) helpTourTarget.classList.remove("tour-highlight");
  helpTourTarget = null;
  helpTour.hidden = true;
  helpTourCard.hidden = true;
  document.body.classList.remove("help-tour-active");
  const completedForUserId = currentUserId;
  const returnFocus = helpTourReturnFocus;
  helpTourReturnFocus = null;
  if (returnFocus?.isConnected && !returnFocus.closest("[hidden]")) returnFocus.focus();
  persistHelpTourCompletion(completedForUserId);
}

function validateCategory(category) {
  return category && typeof category.id === "string" &&
    typeof category.name === "string" && Array.isArray(category.bookmarks);
}

function addRuntimeIds(categories) {
  if (!Array.isArray(categories)) return categories;
  return categories.map(category => {
    if (!category || typeof category !== "object" || Array.isArray(category)) return category;
    const id = typeof category.id === "string" ? category.id : category.name;
    return {
      ...category,
      id,
      bookmarks: Array.isArray(category.bookmarks)
        ? category.bookmarks.map(bookmark => {
          if (!bookmark || typeof bookmark !== "object" || Array.isArray(bookmark)) return bookmark;
          return {
            ...bookmark,
            id: typeof bookmark.id === "string" ? bookmark.id : JSON.stringify([id, bookmark.url])
          };
        })
        : category.bookmarks
    };
  });
}

function validBackupCategories(value) {
  if (!Array.isArray(value) || value.length > 500) return false;
  const categoryIds = new Set();
  const bookmarkIds = new Set();
  for (const category of value) {
    if (
      !category || typeof category !== "object" || Array.isArray(category) ||
      typeof category.id !== "string" || !category.id.trim() || category.id.length > 80 ||
      categoryIds.has(category.id) ||
      typeof category.name !== "string" || !category.name.trim() || category.name.length > 80 ||
      (category.color !== undefined && !Object.prototype.hasOwnProperty.call(ITEM_COLORS, category.color)) ||
      !Array.isArray(category.bookmarks) || category.bookmarks.length > 1000
    ) return false;
    categoryIds.add(category.id);
    for (const bookmark of category.bookmarks) {
      const url = typeof bookmark?.url === "string" ? safeHttpUrl(bookmark.url) : null;
      const faviconUrl = bookmark?.faviconUrl === undefined
        ? null
        : typeof bookmark.faviconUrl === "string" ? safeFaviconUrl(bookmark.faviconUrl) : null;
      if (
        !bookmark || typeof bookmark !== "object" || Array.isArray(bookmark) ||
        typeof bookmark.id !== "string" || !bookmark.id.trim() || bookmark.id.length > 4096 ||
        bookmarkIds.has(bookmark.id) ||
        typeof bookmark.title !== "string" || !bookmark.title.trim() || bookmark.title.length > 120 ||
        typeof bookmark.url !== "string" || bookmark.url.length > 2048 ||
        !url || url.username || url.password ||
        (bookmark.faviconUrl !== undefined &&
          (typeof bookmark.faviconUrl !== "string" || bookmark.faviconUrl.length > 2048 || !faviconUrl)) ||
        (bookmark.color !== undefined && !Object.prototype.hasOwnProperty.call(ITEM_COLORS, bookmark.color)) ||
        typeof bookmark.notes !== "string" || bookmark.notes.length > 2000
      ) return false;
      bookmarkIds.add(bookmark.id);
    }
  }
  return new TextEncoder().encode(JSON.stringify(value)).byteLength <= MAX_CATEGORIES_BYTES;
}

function orderedItems(items, order) {
  const positions = new Map((Array.isArray(order) ? order : []).map((id, index) => [id, index]));
  return [...items].sort((left, right) => {
    const leftPosition = positions.get(left.id);
    const rightPosition = positions.get(right.id);
    if (leftPosition === undefined && rightPosition === undefined) return 0;
    if (leftPosition === undefined) return 1;
    if (rightPosition === undefined) return -1;
    return leftPosition - rightPosition;
  });
}

function sortedBookmarks(category) {
  const sort = preferences.bookmarkSort?.[category.id] || "custom";
  const bookmarks = [...category.bookmarks];
  if (sort === "alphabetical" || sort === "reverse-alphabetical") {
    return bookmarks.sort((left, right) => {
      const order = (left.title || "").localeCompare(right.title || "");
      return sort === "alphabetical" ? order : -order;
    });
  }
  if (sort === "most-used") {
    const usage = preferences.bookmarkUsage?.[category.id] || {};
    return bookmarks.sort((left, right) =>
      (usage[right.id] || 0) - (usage[left.id] || 0) ||
      (left.title || "").localeCompare(right.title || "")
    );
  }
  return orderedItems(bookmarks, preferences.bookmarkOrder[category.id]);
}

function applyPreferences(value) {
  const root = document.documentElement;
  root.dataset.palette = value.palette;
  root.dataset.mode = value.darkMode === false ? "light" : "dark";
  root.style.colorScheme = value.darkMode === false ? "light" : "dark";
  root.style.setProperty("--columns", String(value.columns));
  root.style.setProperty("--category-heading-size", `${CATEGORY_TITLE_SIZES[value.categoryTitleSize] || CATEGORY_TITLE_SIZES.medium}px`);
  root.style.setProperty("--bookmark-text-size", `${BOOKMARK_TITLE_SIZES[value.bookmarkTitleSize] || BOOKMARK_TITLE_SIZES.medium}px`);
  root.style.setProperty("--bookmark-note-size", `${BOOKMARK_TITLE_SIZES[value.bookmarkTitleSize] || BOOKMARK_TITLE_SIZES.medium}px`);
  const backgroundUrl = safeHttpUrl(value.backgroundImageUrl || "");
  const backgroundImage = backgroundUrl && !backgroundUrl.username && !backgroundUrl.password
    ? `url(${JSON.stringify(backgroundUrl.href)})`
    : "none";
  document.body.style.backgroundImage = backgroundImage;
  document.body.style.backgroundSize = backgroundImage === "none" ? "" : "cover";
  document.body.style.backgroundPosition = backgroundImage === "none" ? "" : "center";
  document.body.style.backgroundAttachment = backgroundImage === "none" ? "" : "fixed";
  categorySortSelect.value = value.categorySort;
  columnCountSelect.value = String(value.columns);
  categoriesElement.dataset.showBorders = String(value.showCategoryBorders);
  categoriesElement.dataset.showNotes = String(value.showNotes);
  categoriesElement.dataset.showCategoryCounts = String(value.showCategoryCounts);
  categoriesElement.dataset.compact = String(value.compact);
  compactToggle.setAttribute("aria-pressed", String(value.compact));
}

function getCategoryColumnCount(value = draftPreferences || preferences) {
  if (window.matchMedia("(max-width: 720px)").matches) return 1;
  return value.columns;
}

function getLayoutViewportWidth() {
  return window.matchMedia("(max-width: 720px)").matches
    ? document.documentElement.clientWidth
    : window.innerWidth;
}

function updatePageLayout(columnCount) {
  const shell = document.querySelector(".shell");
  const isMobile = window.matchMedia("(max-width: 720px)").matches;
  const viewportWidth = getLayoutViewportWidth();
  const showNotes = categoriesElement.dataset.showNotes !== "false";
  const shellPadding = isMobile ? 30 : 0;
  const availableWidth = Math.max(0, viewportWidth - (isMobile ? shellPadding : 56));
  if (isMobile && !showNotes) {
    shell.style.removeProperty("--shell-width");
    shell.style.removeProperty("margin-inline");
    return;
  }
  const minimumTopWidth = isMobile ? 0 : Math.max(
    360,
    document.querySelector(".brand").scrollWidth,
    document.querySelector(".account").scrollWidth,
    document.querySelector(".intro h1").scrollWidth,
    ...[...document.querySelector(".toolbar").children].map(element => element.scrollWidth)
  );
  const desiredWidth = isMobile
    ? availableWidth
    : Math.min(
      MAX_REFERENCE_CONTENT_WIDTH,
      Math.max(
        minimumTopWidth,
        columnCount * REFERENCE_COLUMN_WIDTH + REFERENCE_COLUMN_GAP * (columnCount - 1)
      )
    );
  const baseContentWidth = isMobile
    ? desiredWidth
    : Math.min(availableWidth, desiredWidth);
  const columnGaps = REFERENCE_COLUMN_GAP * (columnCount - 1);
  const baseColumnWidth = Math.max(0, (baseContentWidth - columnGaps) / columnCount);
  const fillDisplayWidth = !isMobile && showNotes && columnCount >= 5;
  const contentWidth = fillDisplayWidth
    ? availableWidth
    : columnCount * baseColumnWidth * (showNotes ? 1.5 : 1) + columnGaps;
  const shellWidth = contentWidth + shellPadding;
  shell.style.setProperty("--shell-width", `${shellWidth}px`);
  shell.style.setProperty(
    "margin-inline",
    isMobile ? "0px" : `${Math.max(28, (viewportWidth - shellWidth) / 2)}px`
  );
}

function render() {
  const query = document.querySelector("#search").value.trim().toLocaleLowerCase();
  const columnCount = getCategoryColumnCount();
  renderedColumnCount = columnCount;
  categoriesElement.style.setProperty("--layout-columns", String(columnCount));
  updatePageLayout(columnCount);
  renderedContainerWidth = categoriesElement.clientWidth;
  renderedViewportWidth = getLayoutViewportWidth();
  categoriesElement.replaceChildren();
  const sections = [];
  let shown = 0;
  const collapsedCategories = new Set(preferences.collapsedCategories || []);
  const categorySort = preferences.categorySort || "custom";
  const renderableCategories = categories.filter(validateCategory);
  const orderedCategories = categorySort === "alphabetical"
    ? [...renderableCategories].sort((left, right) => left.name.localeCompare(right.name))
    : categorySort === "bookmark-count"
      ? [...renderableCategories].sort((left, right) => right.bookmarks.length - left.bookmarks.length)
      : orderedItems(renderableCategories, preferences.categoryOrder);

  for (const category of orderedCategories) {
    const matchingBookmarks = sortedBookmarks(category).filter(bookmark => {
      const content = `${category.name} ${bookmark.title || ""} ${bookmark.url || ""} ${bookmark.notes || ""}`;
      return content.toLocaleLowerCase().includes(query);
    });
    const limit = Number(preferences.maxBookmarksPerCategory) || 0;
    const bookmarks = !query && limit > 0 ? matchingBookmarks.slice(0, limit) : matchingBookmarks;
    if (query && !bookmarks.length && !category.name.toLocaleLowerCase().includes(query)) continue;
    shown++;

    const section = document.createElement("section");
    section.className = "category";
    section.dataset.categoryId = category.id;
    const isCollapsed = collapsedCategories.has(category.id);
    section.dataset.collapsed = String(isCollapsed);
    const heading = document.createElement("div");
    heading.className = "category-head";
    heading.dataset.dragType = "category";
    heading.dataset.id = category.id;
    heading.draggable = preferences.allowDragAndDrop !== false;
    const title = document.createElement("h2");
    title.textContent = category.name;
    const count = document.createElement("span");
    count.className = "count";
    count.textContent = String(category.bookmarks.length);
    count.hidden = preferences.showCategoryCounts === false;
    const actions = document.createElement("div");
    actions.className = "category-actions";
    const categoryMenuButton = makeAction("Category actions", "toggle-category-menu", category.id, "⚙");
    categoryMenuButton.setAttribute("aria-haspopup", "true");
    categoryMenuButton.setAttribute("aria-expanded", "false");
    const categoryMenu = document.createElement("div");
    categoryMenu.className = "category-menu";
    categoryMenu.hidden = true;
    const bookmarkSortLabel = document.createElement("label");
    bookmarkSortLabel.className = "category-menu-sort";
    bookmarkSortLabel.textContent = "Sort bookmarks";
    const bookmarkSortSelect = document.createElement("select");
    bookmarkSortSelect.dataset.action = "sort-bookmarks";
    bookmarkSortSelect.dataset.id = category.id;
    bookmarkSortSelect.setAttribute("aria-label", `Sort bookmarks in ${category.name}`);
    for (const [value, label] of [
      ["custom", "Custom"],
      ["alphabetical", "A - Z"],
      ["reverse-alphabetical", "Z - A"],
      ["most-used", "Most used"]
    ]) {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = label;
      bookmarkSortSelect.append(option);
    }
    bookmarkSortSelect.value = preferences.bookmarkSort?.[category.id] || "custom";
    bookmarkSortLabel.append(bookmarkSortSelect);
    categoryMenu.append(
      makeAction("Edit category", "edit-category", category.id, "Edit category"),
      makeAction("Open all links", "open-all-links", category.id, "Open all links"),
      bookmarkSortLabel,
      makeAction("Delete category", "delete-category", category.id, "Delete category", true)
    );
    categoryMenu.querySelectorAll("button").forEach(button => button.classList.add("category-menu-item"));
    const collapseButton = makeAction(
      isCollapsed ? "Expand category" : "Collapse category",
      "toggle-category-collapse",
      category.id,
      isCollapsed ? "›" : "⌄"
    );
    collapseButton.setAttribute("aria-expanded", String(!isCollapsed));
    actions.append(
      categoryMenuButton,
      makeAction("Add bookmark", "add-bookmark", category.id, "+"),
      collapseButton,
      categoryMenu
    );
    const categoryColor = ITEM_COLORS[category.color] || ITEM_COLORS.default;
    if (categoryColor.header) heading.style.backgroundColor = categoryColor.header;
    heading.append(title, count, actions);

    const list = document.createElement("div");
    list.className = "bookmark-list";
    for (const bookmark of bookmarks) list.append(renderBookmark(category, bookmark));
    if (!bookmarks.length) {
      const empty = document.createElement("div");
      empty.className = "bookmark";
      empty.textContent = query ? "No matching bookmarks." : "No bookmarks in this category yet.";
      list.append(empty);
    }
    section.append(heading);
    if (!isCollapsed) section.append(list);
    sections.push({ id: category.id, section, bookmarkCount: bookmarks.length });
  }

  if (sections.length) {
    const columns = Array.from({ length: columnCount }, () => {
    const column = document.createElement("div");
    column.className = "category-column";
    categoriesElement.append(column);
    return column;
    });
    if (categorySort === "custom") {
      const assigned = new Set();
      for (const { id, section } of sections) {
        const columnIndex = preferences.categoryColumns?.[id];
        if (Number.isInteger(columnIndex) && columnIndex >= 0 && columnIndex < columnCount) {
          columns[columnIndex].append(section);
          assigned.add(id);
        }
      }
      for (const { id, section } of sections) {
        if (assigned.has(id)) continue;
        const shortestColumn = columns.reduce((shortest, column) =>
          column.offsetHeight < shortest.offsetHeight ? column : shortest
        );
        shortestColumn.append(section);
      }
    } else if (categorySort === "balanced") {
      const estimatedHeightOrder = [...sections].sort((left, right) => right.bookmarkCount - left.bookmarkCount);
      for (const { section } of estimatedHeightOrder) {
        const shortestColumn = columns.reduce((shortest, column) =>
          column.offsetHeight < shortest.offsetHeight ? column : shortest
        );
        shortestColumn.append(section);
      }
    } else {
      sections.forEach(({ section }, index) => columns[index % columnCount].append(section));
    }
    for (const column of columns) {
      if (column.querySelector(".category")) continue;
      const dropTarget = document.createElement("div");
      dropTarget.className = "empty-column-drop-target";
      dropTarget.textContent = "Drop a category here";
      column.append(dropTarget);
    }
    for (const { section } of sections) {
    for (const favicon of section.querySelectorAll(".bookmark-favicon[data-src]")) {
      favicon.src = favicon.dataset.src;
      delete favicon.dataset.src;
    }
    }
  }

  if (!shown) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = query
      ? "No bookmarks or notes match your search."
      : "Your shared library is empty. Add a category to get started.";
    categoriesElement.append(empty);
  }
}

function makeAction(label, action, id, text, danger = false) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `icon-button${danger ? " danger" : ""}`;
  button.dataset.action = action;
  button.dataset.id = id;
  button.textContent = text || "";
  button.setAttribute("aria-label", label);
  return button;
}

function renderBookmark(category, bookmark) {
  const displayPreferences = draftPreferences || preferences;
  const article = document.createElement("article");
  article.className = "bookmark";
  article.dataset.bookmarkId = bookmark.id;
  const top = document.createElement("div");
  top.className = "bookmark-top";
  top.dataset.dragType = "bookmark";
  top.dataset.id = bookmark.id;
  top.draggable = displayPreferences.allowDragAndDrop !== false;
  const symbol = document.createElement("span");
  symbol.className = "bookmark-symbol";
  symbol.setAttribute("aria-hidden", "true");
  const fallback = document.createElement("span");
  fallback.className = "bookmark-fallback";
  fallback.textContent = (bookmark.title || "?").trim().charAt(0).toUpperCase() || "?";
  symbol.append(fallback);
  const faviconUrl = safeHttpUrl(bookmark.url);
  const manualFaviconUrl = bookmark.faviconUrl ? safeFaviconUrl(bookmark.faviconUrl) : null;
  const isGoogleS2Fallback = manualFaviconUrl?.hostname === "www.google.com" &&
    manualFaviconUrl.pathname === "/s2/favicons";
  const publicBookmarkUrl = faviconUrl ? safeFaviconUrl(faviconUrl.href) : null;
  const googleFallbackUrl = publicBookmarkUrl
    ? new URL("https://www.google.com/s2/favicons")
    : null;
  if (googleFallbackUrl && publicBookmarkUrl) {
    googleFallbackUrl.searchParams.set("domain", publicBookmarkUrl.hostname);
    googleFallbackUrl.searchParams.set("sz", "128");
  }
  if (faviconUrl && displayPreferences.showFavicons !== false) {
    const favicon = document.createElement("img");
    favicon.className = "bookmark-favicon";
    favicon.alt = "";
    favicon.loading = "lazy";
    favicon.referrerPolicy = "no-referrer";
    let triedGoogleFallback = false;
    let faviconFallbackTimer = 0;
    const retryWithGoogle = () => {
      if (triedGoogleFallback || !googleFallbackUrl) {
        favicon.remove();
        return;
      }
      triedGoogleFallback = true;
      window.clearTimeout(faviconFallbackTimer);
      favicon.src = googleFallbackUrl.href;
    };
    favicon.addEventListener("load", () => {
      window.clearTimeout(faviconFallbackTimer);
      symbol.classList.add("has-favicon");
    }, { once: true });
    favicon.addEventListener("error", retryWithGoogle);
    faviconFallbackTimer = window.setTimeout(retryWithGoogle, 10000);
    symbol.append(favicon);
    favicon.dataset.src = manualFaviconUrl && !isGoogleS2Fallback
      ? manualFaviconUrl.href
      : googleFallbackUrl.href;
  }

  const titleWrap = document.createElement("div");
  titleWrap.className = "bookmark-title";
  const link = document.createElement("a");
  const parsedUrl = safeHttpUrl(bookmark.url);
  if (parsedUrl) {
    link.href = parsedUrl.href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
  } else {
    link.href = "#";
    link.addEventListener("click", event => event.preventDefault());
  }
  link.textContent = bookmark.title || "Untitled bookmark";
  link.addEventListener("click", () => recordBookmarkUsage(category.id, bookmark.id));
  const bookmarkColor = ITEM_COLORS[bookmark.color] || ITEM_COLORS.default;
  if (bookmarkColor.bookmark) link.style.setProperty("--bookmark-title-color", bookmarkColor.bookmark);
  if (displayPreferences.showNotesTooltip && bookmark.notes) link.title = bookmark.notes;
  titleWrap.append(link);

  const actions = document.createElement("div");
  actions.className = "bookmark-actions";
  actions.append(
    makeAction("Edit bookmark and note", "edit-bookmark", bookmark.id, "✎"),
    makeAction("Delete bookmark", "delete-bookmark", bookmark.id, "×", true)
  );
  link.draggable = false;
  top.append(symbol, titleWrap, actions);

  article.append(top);
  if (displayPreferences.showNotes && bookmark.notes) {
    titleWrap.classList.add("has-note");
    const note = document.createElement("span");
    note.className = "bookmark-note";
    note.textContent = ` - ${bookmark.notes}`;
    titleWrap.append(note);
  }
  article.dataset.categoryId = category.id;
  return article;
}

function safeHttpUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

function safeFaviconUrl(value) {
  const url = safeHttpUrl(value);
  if (!url || url.username || url.password || url.port) return null;
  const hostname = url.hostname.toLowerCase().replace(/\.$/, "");
  if (
    !hostname.includes(".") ||
    hostname.includes(":") ||
    /^\d+(?:\.\d+){3}$/.test(hostname) ||
    /^\d+$/.test(hostname) ||
    BLOCKED_FAVICON_HOST_SUFFIXES.some(suffix =>
      hostname === suffix.slice(1) || hostname.endsWith(suffix)
    )
  ) return null;
  return url;
}

function bookmarkCount(categoryList) {
  return categoryList.reduce((total, category) =>
    total + (Array.isArray(category?.bookmarks) ? category.bookmarks.length : 0), 0
  );
}

function renderCategoryList(list, categoryList) {
  list.replaceChildren();
  if (!categoryList.length) {
    const item = document.createElement("li");
    item.textContent = "No categories";
    list.append(item);
    return;
  }
  for (const category of categoryList) {
    const item = document.createElement("li");
    const count = Array.isArray(category.bookmarks) ? category.bookmarks.length : 0;
    item.textContent = `${category.name} (${count} bookmarks)`;
    list.append(item);
  }
}

function renderRestorePreview() {
  if (!restoreBackupCategories || !restoreBackupMetadata) return;
  const currentList = document.querySelector("#restore-current-categories");
  const backupList = document.querySelector("#restore-backup-categories");
  document.querySelector("#restore-current-summary").textContent =
    `${categories.length} categories; ${bookmarkCount(categories)} bookmarks.`;
  document.querySelector("#restore-backup-summary").textContent =
    `${restoreBackupCategories.length} categories; ${bookmarkCount(restoreBackupCategories)} bookmarks.`;
  renderCategoryList(currentList, categories);
  renderCategoryList(backupList, restoreBackupCategories);
  const exportedAt = new Date(restoreBackupMetadata.exportedAt);
  const exportedText = Number.isNaN(exportedAt.getTime())
    ? "export date unavailable"
    : `exported ${exportedAt.toLocaleString()}`;
  document.querySelector("#restore-backup-details").textContent =
    `Selected ${restoreBackupMetadata.fileName}, ${exportedText} (backup revision ${restoreBackupMetadata.revision}).`;
}

function downloadBackup(categoryList, libraryRevision, prefix = "all-things-3d-printing-backup") {
  const exportedAt = new Date();
  const backup = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: exportedAt.toISOString(),
    revision: libraryRevision,
    categories: categoryList.map(category => {
      const categoryData = { ...category };
      delete categoryData.id;
      categoryData.bookmarks = category.bookmarks.map(bookmark => {
        const bookmarkData = { ...bookmark };
        delete bookmarkData.id;
        return bookmarkData;
      });
      return categoryData;
    })
  };
  const blob = new Blob([JSON.stringify(backup)], { type: "application/json" });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = `${prefix}-${exportedAt.toISOString().replace(/[:.]/g, "-")}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  return link.download;
}

async function loadRestoreBackup(file) {
  try {
    if (!file || !file.name.toLowerCase().endsWith(".json")) {
      throw new Error("Choose a JSON backup file.");
    }
    if (file.size > MAX_BACKUP_FILE_BYTES) {
      throw new Error("The backup file is too large.");
    }
    const text = await file.text();
    if (new TextEncoder().encode(text).byteLength > MAX_BACKUP_FILE_BYTES) {
      throw new Error("The backup file is too large.");
    }
    let backup;
    try {
      backup = JSON.parse(text);
    } catch {
      throw new Error("The file is not valid JSON.");
    }
    const backupCategories = Array.isArray(backup?.categories)
      ? addRuntimeIds(backup.categories)
      : backup?.categories;
    if (
      !backup || typeof backup !== "object" || Array.isArray(backup) ||
      backup.format !== BACKUP_FORMAT || ![1, BACKUP_VERSION].includes(backup.version) ||
      !Number.isSafeInteger(backup.revision) || backup.revision < 0 ||
      typeof backup.exportedAt !== "string" || !Number.isFinite(Date.parse(backup.exportedAt)) ||
      !validBackupCategories(backupCategories)
    ) {
      throw new Error("The file is not a supported backup or contains invalid library data.");
    }
    restoreBackupCategories = backupCategories;
    restoreBackupMetadata = {
      fileName: file.name,
      exportedAt: backup.exportedAt,
      revision: backup.revision
    };
    restorePreviewRevision = revision;
    restoreExpectedRevision = null;
    restoreBackupDownloaded = false;
    restoreConfirmButton.disabled = true;
    restoreMessage.textContent = "Review the comparison, then download a current-library backup before confirming.";
    renderRestorePreview();
    restoreDialog.showModal();
  } catch (error) {
    setStatus(`Backup file rejected: ${error.message}`, true);
  } finally {
    restoreFileInput.value = "";
  }
}

async function downloadCurrentBackup() {
  const button = document.querySelector("#download-current-backup");
  button.disabled = true;
  try {
    const result = await api("POST", { action: "export_backup", userId: currentUserId });
    if (!Array.isArray(result.categories) || !Number.isSafeInteger(result.revision)) {
      throw new Error("The server returned an invalid library backup.");
    }
    const changedSincePreview = result.revision !== restorePreviewRevision;
    if (changedSincePreview) {
      categories = result.categories;
      revision = result.revision;
      restorePreviewRevision = result.revision;
      render();
      renderRestorePreview();
    }
    const fileName = downloadBackup(result.categories, result.revision, "all-things-3d-printing-before-restore");
    restoreExpectedRevision = result.revision;
    restoreBackupDownloaded = true;
    restoreConfirmButton.disabled = false;
    restoreMessage.textContent = changedSincePreview
      ? `The shared library changed while you were reviewing. The comparison above has been refreshed and a current backup was downloaded as ${fileName}. Review it before confirming.`
      : `Current library backup downloaded as ${fileName}. Confirm only if the replacement shown above is correct.`;
  } catch (error) {
    restoreMessage.textContent = `Could not download the current library backup: ${error.message}`;
  } finally {
    button.disabled = false;
  }
}

async function confirmRestore() {
  if (!restoreBackupDownloaded || !restoreBackupCategories || restoreExpectedRevision === null) return;
  const downloadButton = document.querySelector("#download-current-backup");
  restoreConfirmButton.disabled = true;
  downloadButton.disabled = true;
  restoreMessage.textContent = "Checking the shared library revision…";
  try {
    const latest = await api();
    if (latest.revision !== restoreExpectedRevision) {
      categories = latest.categories;
      revision = latest.revision;
      restorePreviewRevision = latest.revision;
      restoreExpectedRevision = null;
      restoreBackupDownloaded = false;
      render();
      renderRestorePreview();
      restoreMessage.textContent = "The library changed after the current backup was downloaded. No restore was applied. Download a new current backup, review the updated comparison, and confirm again.";
      return;
    }
    const result = await api("POST", {
      action: "restore_backup",
      userId: currentUserId,
      expectedRevision: latest.revision,
      categories: restoreBackupCategories
    });
    categories = structuredClone(restoreBackupCategories);
    revision = result.revision;
    render();
    restoreDialog.close();
    setStatus("The shared library was restored from the selected backup.");
  } catch (error) {
    if (error.status === 409) {
      try {
        const latest = await api();
        categories = latest.categories;
        revision = latest.revision;
        restorePreviewRevision = latest.revision;
        restoreExpectedRevision = null;
        restoreBackupDownloaded = false;
        render();
        renderRestorePreview();
        restoreMessage.textContent = "Another user saved changes during the restore. No restore was applied. Download a new current backup, review the updated comparison, and confirm again.";
      } catch (reloadError) {
        restoreMessage.textContent = `The restore was not applied because of a concurrent edit. The latest library could not be loaded: ${reloadError.message}`;
      }
    } else {
      restoreMessage.textContent = `The restore was not applied: ${error.message}`;
    }
  } finally {
    downloadButton.disabled = false;
    restoreConfirmButton.disabled = !restoreBackupDownloaded;
  }
}

async function reloadLibrary(message = "Library is up to date.") {
  if (!currentUserId) {
    showAccess(SIGN_IN_MESSAGE, true);
    return;
  }
  setStatus("Loading shared library…");
  try {
    showApp(await api());
    setStatus(message);
  } catch (error) {
    if (error.status === 403) {
      currentUserId = "";
      localStorage.removeItem(USER_ID_STORAGE_KEY);
      showAccess(error.message, true);
    } else {
      setStatus(error.message, true);
    }
  }
}

async function verifyUserId(userId, password = "") {
  userId = userId.trim();
  if (!userId) return;
  const button = accessForm.querySelector("button");
  button.disabled = true;
  try {
    const result = await api("POST", { action: "verify", userId, ...(password ? { password } : {}) });
    currentUserId = result.user.user_id;
    showApp(result);
    accessForm.reset();
    resetAdminPasswordPrompt();
    try {
      localStorage.setItem(USER_ID_STORAGE_KEY, currentUserId);
      setStatus("Local library opened.");
    } catch (error) {
      setStatus(`Signed in, but this browser could not save your sign-in: ${error.message}`, true);
    }
  } catch (error) {
    if (error.code === "admin_password_required") {
      requestAdminPassword(userId, error.message);
      return;
    }
    if (error.code === "admin_password_invalid") {
      accessMessage.textContent = error.message;
      adminPasswordInput.value = "";
      adminPasswordInput.focus();
      return;
    }
    if (error.status === 400 || error.status === 403) {
      currentUserId = "";
      localStorage.removeItem(USER_ID_STORAGE_KEY);
    }
    showAccess(error.message, true);
  } finally {
    button.disabled = false;
  }
}

async function saveChange(change) {
  if (saving) return false;
  const previousCategories = structuredClone(categories);
  change();
  render();
  saving = true;
  setStatus("Saving shared changes…");
  document.querySelectorAll(".toolbar button, .category button, .bookmark button").forEach(button => { button.disabled = true; });
  try {
    const result = await api("PUT", { expectedRevision: revision, categories });
    revision = result.revision;
    setStatus("Changes saved for everyone.");
    return true;
  } catch (error) {
    categories = previousCategories;
    if (error.status === 409) {
      try {
        showApp(await api());
        setStatus("Another user updated the library first. The latest version is loaded; please reapply your change.", true);
      } catch (reloadError) {
        setStatus(`Your change was not saved: ${reloadError.message}`, true);
      }
    } else {
      render();
      setStatus(`Your change was not saved: ${error.message}`, true);
    }
    return false;
  } finally {
    saving = false;
    document.querySelectorAll(".toolbar button, .category button, .bookmark button").forEach(button => { button.disabled = false; });
  }
}

function readSettingsForm() {
  return {
    ...preferences,
    columns: Number(settingsForm.elements.columns.value),
    categoryTitleSize: settingsForm.elements.categoryTitleSize.value,
    bookmarkTitleSize: settingsForm.elements.bookmarkTitleSize.value,
    darkMode: settingsForm.elements.darkMode.checked,
    palette: settingsForm.elements.palette.value,
    showNotes: settingsForm.elements.showNotes.checked,
    showCategoryBorders: settingsForm.elements.showCategoryBorders.checked,
    showCategoryCounts: settingsForm.elements.showCategoryCounts.checked,
    showFavicons: settingsForm.elements.showFavicons.checked,
    showNotesTooltip: settingsForm.elements.showNotesTooltip.checked,
    allowDragAndDrop: settingsForm.elements.allowDragAndDrop.checked,
    addBookmarkPosition: settingsForm.elements.addBookmarkPosition.value,
    backgroundImageUrl: settingsForm.elements.backgroundImageUrl.value.trim(),
    maxBookmarksPerCategory: Number(settingsForm.elements.maxBookmarksPerCategory.value)
  };
}

function openSettingsDialog() {
  draftPreferences = structuredClone(preferences);
  settingsForm.elements.columns.value = String(draftPreferences.columns);
  settingsForm.elements.categoryTitleSize.value = draftPreferences.categoryTitleSize;
  settingsForm.elements.bookmarkTitleSize.value = draftPreferences.bookmarkTitleSize;
  settingsForm.elements.darkMode.checked = draftPreferences.darkMode;
  settingsForm.elements.palette.value = draftPreferences.palette;
  settingsForm.elements.showNotes.checked = draftPreferences.showNotes;
  settingsForm.elements.showCategoryBorders.checked = draftPreferences.showCategoryBorders;
  settingsForm.elements.showCategoryCounts.checked = draftPreferences.showCategoryCounts;
  settingsForm.elements.showFavicons.checked = draftPreferences.showFavicons;
  settingsForm.elements.showNotesTooltip.checked = draftPreferences.showNotesTooltip;
  settingsForm.elements.allowDragAndDrop.checked = draftPreferences.allowDragAndDrop;
  settingsForm.elements.addBookmarkPosition.value = draftPreferences.addBookmarkPosition;
  settingsForm.elements.backgroundImageUrl.value = draftPreferences.backgroundImageUrl;
  settingsForm.elements.maxBookmarksPerCategory.value = String(draftPreferences.maxBookmarksPerCategory);
  applyPreferences(draftPreferences);
  settingsDialog.showModal();
}

async function saveUserPreferences(value, closeDialog = false, notify = true) {
  if (savingPreferences) return false;
  savingPreferences = true;
  const submitButton = settingsForm.querySelector('button[type="submit"]');
  if (submitButton) submitButton.disabled = true;
  const usageVersionAtStart = bookmarkUsageVersion;
  try {
    const result = await api("PATCH", { action: "save_preferences", preferences: value });
    const usageChangedDuringSave = bookmarkUsageVersion !== usageVersionAtStart;
    const latestBookmarkUsage = preferences.bookmarkUsage;
    preferences = {
      ...structuredClone(DEFAULT_PREFERENCES),
      ...result.preferences,
      categoryColumns: result.preferences.categoryColumns || {},
      collapsedCategories: Array.isArray(result.preferences.collapsedCategories)
        ? result.preferences.collapsedCategories
        : [],
      bookmarkOrder: result.preferences.bookmarkOrder || {},
      bookmarkSort: result.preferences.bookmarkSort || {},
      bookmarkUsage: usageChangedDuringSave
        ? latestBookmarkUsage
        : result.preferences.bookmarkUsage || {}
    };
    draftPreferences = null;
    applyPreferences(preferences);
    render();
    if (notify) setStatus("Display settings saved in this browser.");
    if (closeDialog) settingsDialog.close();
    if (usageChangedDuringSave) scheduleBookmarkUsageSave();
    return true;
  } catch (error) {
    applyPreferences(value);
    render();
    setStatus(`Display settings could not be saved: ${error.message}`, true);
    return false;
  } finally {
    savingPreferences = false;
    if (submitButton) submitButton.disabled = false;
  }
}

function dropBefore(event, element) {
  const rect = element.getBoundingClientRect();
  return event.clientY < rect.top + rect.height / 2;
}

function dropPositionBefore(event, element) {
  const position = activeDropTarget === element ? activeDropTarget.dataset.dropPosition : "";
  return position ? position === "before" : dropBefore(event, element);
}

function clearDragState() {
  categoriesElement.querySelectorAll(".dragging, .drop-target").forEach(element => {
    element.classList.remove("dragging", "drop-target");
    delete element.dataset.dropPosition;
  });
  draggedItem = null;
  activeDropTarget = null;
}

async function reorderCategory(draggedId, targetId, before) {
  const columns = getDisplayedCategoryColumns();
  const originalColumns = columns.map(column => [...column]);
  const sourceColumnIndex = columns.findIndex(column => column.includes(draggedId));
  const targetColumnIndex = columns.findIndex(column => column.includes(targetId));
  if (sourceColumnIndex < 0 || targetColumnIndex < 0) return;
  const sourceIndex = columns[sourceColumnIndex].indexOf(draggedId);
  const [movingId] = columns[sourceColumnIndex].splice(sourceIndex, 1);
  const targetIndex = columns[targetColumnIndex].indexOf(targetId);
  columns[targetColumnIndex].splice(targetIndex + (before ? 0 : 1), 0, movingId);
  if (columns.every((column, index) =>
    column.length === originalColumns[index].length &&
    column.every((id, itemIndex) => id === originalColumns[index][itemIndex])
  )) return;
  await saveCategoryColumnOrder(columns);
}

async function moveCategoryToEmptyColumn(draggedId, targetColumnIndex) {
  const columns = getDisplayedCategoryColumns();
  const sourceColumnIndex = columns.findIndex(column => column.includes(draggedId));
  if (
    sourceColumnIndex < 0 ||
    !Number.isInteger(targetColumnIndex) ||
    targetColumnIndex < 0 ||
    targetColumnIndex >= columns.length ||
    columns[targetColumnIndex].length
  ) return;
  const sourceIndex = columns[sourceColumnIndex].indexOf(draggedId);
  const [movingId] = columns[sourceColumnIndex].splice(sourceIndex, 1);
  columns[targetColumnIndex].push(movingId);
  await saveCategoryColumnOrder(columns);
}

async function saveCategoryColumnOrder(columns) {
  const categoryColumns = Object.fromEntries(columns.flatMap((column, index) =>
    column.map(id => [id, index])
  ));
  await saveUserPreferences({
    ...preferences,
    categoryOrder: columns.flat(),
    categoryColumns,
    categorySort: "custom"
  });
}

function getDisplayedCategoryColumns() {
  return [...categoriesElement.querySelectorAll(".category-column")].map(column =>
    [...column.children]
      .filter(child => child.matches(".category"))
      .map(category => category.dataset.categoryId)
  );
}

async function reorderBookmark(drag, targetId, before) {
  const category = categories.find(item => item.id === drag.categoryId);
  if (!category) return;
  const order = sortedBookmarks(category).map(bookmark => bookmark.id);
  const fromIndex = order.indexOf(drag.id);
  if (fromIndex < 0) return;
  const [movingId] = order.splice(fromIndex, 1);
  let insertAt = order.length;
  if (targetId) {
    const targetIndex = order.indexOf(targetId);
    if (targetIndex < 0) return;
    insertAt = targetIndex + (before ? 0 : 1);
  }
  order.splice(insertAt, 0, movingId);
  const previousOrder = sortedBookmarks(category).map(bookmark => bookmark.id);
  if (order.every((id, index) => id === previousOrder[index])) return;
  await saveUserPreferences({
    ...preferences,
    bookmarkOrder: { ...preferences.bookmarkOrder, [category.id]: order },
    bookmarkSort: { ...preferences.bookmarkSort, [category.id]: "custom" }
  });
}

async function moveBookmarkToCategory(drag, targetCategoryId, targetBookmarkId, before) {
  const source = categories.find(category => category.id === drag.categoryId);
  const target = categories.find(category => category.id === targetCategoryId);
  if (!source || !target || source === target) return;
  const sourceIndex = source.bookmarks.findIndex(bookmark => bookmark.id === drag.id);
  if (sourceIndex < 0) return;

  const sourceOrder = sortedBookmarks(source).map(bookmark => bookmark.id);
  const targetOrder = sortedBookmarks(target).map(bookmark => bookmark.id);
  const targetOrderIndex = targetBookmarkId ? targetOrder.indexOf(targetBookmarkId) : targetOrder.length;
  if (targetOrderIndex < 0) return;
  sourceOrder.splice(sourceOrder.indexOf(drag.id), 1);
  targetOrder.splice(targetOrderIndex + (targetBookmarkId && !before ? 1 : 0), 0, drag.id);

  const moved = await saveChange(() => {
    const [bookmark] = source.bookmarks.splice(sourceIndex, 1);
    const targetIndex = targetBookmarkId
      ? target.bookmarks.findIndex(item => item.id === targetBookmarkId)
      : target.bookmarks.length;
    target.bookmarks.splice(targetIndex + (targetBookmarkId && !before ? 1 : 0), 0, bookmark);
  });
  if (!moved) return;

  await saveUserPreferences({
    ...preferences,
    bookmarkOrder: {
      ...preferences.bookmarkOrder,
      [source.id]: sourceOrder,
      [target.id]: targetOrder
    },
    bookmarkSort: {
      ...preferences.bookmarkSort,
      [source.id]: "custom",
      [target.id]: "custom"
    }
  });
}

function openCategoryDialog(category = null) {
  categoryBeingEdited = category?.id || null;
  document.querySelector("#category-dialog-title").textContent = category ? "Edit category" : "Add category";
  categoryForm.elements.name.value = category?.name || "";
  categoryForm.elements.color.value = category?.color || "default";
  categoryDialog.showModal();
  categoryForm.elements.name.focus();
}

function openBookmarkDialog(categoryId, bookmark = null) {
  activeCategoryId = categoryId;
  bookmarkBeingEdited = bookmark?.id || null;
  document.querySelector("#bookmark-dialog-title").textContent = bookmark ? "Edit bookmark" : "Add bookmark";
  bookmarkForm.elements.title.value = bookmark?.title || "";
  bookmarkForm.elements.url.value = bookmark?.url || "";
  bookmarkForm.elements.faviconUrl.value = bookmark?.faviconUrl || "";
  bookmarkForm.elements.color.value = bookmark?.color || "default";
  bookmarkForm.elements.notes.value = bookmark?.notes || "";
  bookmarkDialog.showModal();
  bookmarkForm.elements.title.focus();
}

function closeCategoryMenus() {
  categoriesElement.querySelectorAll(".category-menu").forEach(menu => { menu.hidden = true; });
  categoriesElement.querySelectorAll('[data-action="toggle-category-menu"]').forEach(button => {
    button.setAttribute("aria-expanded", "false");
  });
}

function openAllCategoryLinks(category) {
  const urls = category.bookmarks.map(bookmark => safeHttpUrl(bookmark.url)).filter(Boolean);
  if (!urls.length) {
    setStatus("This category has no valid bookmark URLs to open.");
    return;
  }
  let opened = 0;
  for (const url of urls) {
    const popup = window.open("about:blank", "_blank");
    if (!popup) continue;
    try {
      popup.opener = null;
      popup.location.replace(url.href);
      opened++;
    } catch {
      popup.close();
    }
  }
  const blocked = urls.length - opened;
  const message = blocked
    ? `Opened ${opened} of ${urls.length} links; your browser blocked ${blocked}. Allow pop-ups for this site and try again.`
    : `Opened all ${opened} bookmark links.`;
  setStatus(message, blocked > 0);
}

function scheduleBookmarkUsageSave() {
  window.clearTimeout(bookmarkUsageSaveTimer);
  bookmarkUsageSaveTimer = window.setTimeout(() => {
    if (savingPreferences) {
      scheduleBookmarkUsageSave();
      return;
    }
    void saveUserPreferences(preferences, false, false);
  }, 300);
}

function recordBookmarkUsage(categoryId, bookmarkId) {
  const categoryUsage = preferences.bookmarkUsage?.[categoryId] || {};
  const usage = Math.min(Number.MAX_SAFE_INTEGER, (categoryUsage[bookmarkId] || 0) + 1);
  preferences = {
    ...preferences,
    bookmarkUsage: {
      ...preferences.bookmarkUsage,
      [categoryId]: { ...categoryUsage, [bookmarkId]: usage }
    }
  };
  bookmarkUsageVersion++;
  window.setTimeout(render, 0);
  scheduleBookmarkUsageSave();
}

async function setCategoryCollapsed(categoryId, collapsed) {
  const collapsedCategories = new Set(preferences.collapsedCategories || []);
  if (collapsed) collapsedCategories.add(categoryId);
  else collapsedCategories.delete(categoryId);
  await saveUserPreferences({
    ...preferences,
    collapsedCategories: [...collapsedCategories]
  });
}

document.querySelector("#add-category").addEventListener("click", () => openCategoryDialog());
document.querySelector("#reload").addEventListener("click", () => reloadLibrary());
document.querySelector("#display-settings").addEventListener("click", openSettingsDialog);
document.querySelector("#export-backup").addEventListener("click", async event => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    const result = await api("POST", { action: "export_backup", userId: currentUserId });
    if (!Array.isArray(result.categories) || !Number.isSafeInteger(result.revision)) {
      throw new Error("The server returned an invalid library backup.");
    }
    if (result.revision !== revision) {
      categories = result.categories;
      revision = result.revision;
      render();
    }
    const fileName = downloadBackup(result.categories, result.revision);
    setStatus(`Backup downloaded as ${fileName}. Keep it somewhere safe.`);
  } catch (error) {
    setStatus(`Backup export failed: ${error.message}`, true);
  } finally {
    button.disabled = false;
  }
});
document.querySelector("#restore-backup").addEventListener("click", () => restoreFileInput.click());
restoreFileInput.addEventListener("change", () => {
  const file = restoreFileInput.files?.[0];
  if (file) void loadRestoreBackup(file);
});
document.querySelector("#download-current-backup").addEventListener("click", () => {
  void downloadCurrentBackup();
});
restoreConfirmButton.addEventListener("click", () => {
  void confirmRestore();
});
document.querySelector("#add-user").addEventListener("click", () => {
  addUserForm.reset();
  document.querySelector("#add-user-message").textContent = "";
  addUserDialog.showModal();
  addUserForm.elements.userId.focus();
});
addUserForm.addEventListener("submit", async event => {
  event.preventDefault();
  const button = addUserForm.querySelector('button[type="submit"]');
  button.disabled = true;
  document.querySelector("#add-user-message").textContent = "Server-side users are not supported.";
  try {
    const result = await api("POST", {
      action: "add_user",
      userId: currentUserId,
      newUser: {
        userId: addUserForm.elements.userId.value,
        displayName: addUserForm.elements.displayName.value,
        email: addUserForm.elements.email.value
      }
    });
    addUserDialog.close();
    setStatus("Server-side users are not supported.");
  } catch (error) {
    document.querySelector("#add-user-message").textContent = error.message;
  } finally {
    button.disabled = false;
  }
});
restoreDialog.addEventListener("close", () => {
  restoreBackupCategories = null;
  restoreBackupMetadata = null;
  restoreExpectedRevision = null;
  restorePreviewRevision = null;
  restoreBackupDownloaded = false;
  restoreConfirmButton.disabled = true;
  restoreMessage.textContent = "";
  restoreFileInput.value = "";
});
window.addEventListener("resize", () => {
  window.clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(() => {
    if (
      !document.querySelector("#app").hidden &&
      (
        getCategoryColumnCount() !== renderedColumnCount ||
        categoriesElement.clientWidth !== renderedContainerWidth ||
        getLayoutViewportWidth() !== renderedViewportWidth
      )
    ) render();
  }, 120);
});
compactToggle.addEventListener("click", async () => {
  if (savingPreferences) return;
  const next = { ...preferences, compact: !preferences.compact };
  compactToggle.disabled = true;
  applyPreferences(next);
  render();
  try {
    if (!await saveUserPreferences(next)) {
      applyPreferences(preferences);
      render();
    }
  } finally {
    compactToggle.disabled = false;
  }
});
document.querySelector("#help").addEventListener("click", startHelpTour);
document.querySelector("#help-tour-back").addEventListener("click", () => {
  if (helpTourIndex === 0) return;
  helpTourIndex--;
  renderHelpTourStep();
});
helpTourNext.addEventListener("click", () => {
  if (helpTourIndex === helpTourSteps.length - 1) {
    finishHelpTour();
    return;
  }
  helpTourIndex++;
  renderHelpTourStep();
});
document.querySelector("#help-tour-skip").addEventListener("click", finishHelpTour);
const blockHelpTourBackgroundInteraction = event => {
  if (helpTour.hidden || helpTourCard.contains(event.target)) return;
  event.preventDefault();
  event.stopImmediatePropagation();
};
document.addEventListener("pointerdown", blockHelpTourBackgroundInteraction, true);
document.addEventListener("click", blockHelpTourBackgroundInteraction, true);
helpTourCard.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    event.preventDefault();
    finishHelpTour();
  } else if (event.key === "Tab") {
    const buttons = [...helpTourCard.querySelectorAll("button:not(:disabled)")];
    const first = buttons[0];
    const last = buttons.at(-1);
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
});
window.addEventListener("resize", () => {
  if (!helpTour.hidden) positionHelpTourCard();
});
document.querySelector("#search").addEventListener("input", render);
categorySortSelect.addEventListener("change", async () => {
  const next = { ...preferences, categorySort: categorySortSelect.value };
  if (!await saveUserPreferences(next)) {
    applyPreferences(preferences);
    render();
  }
});
columnCountSelect.addEventListener("change", async () => {
  const next = { ...preferences, columns: Number(columnCountSelect.value) };
  if (!await saveUserPreferences(next)) {
    applyPreferences(preferences);
    render();
  }
});
accessForm.addEventListener("submit", event => {
  event.preventDefault();
  void verifyUserId(accessForm.elements.userId.value, adminPasswordInput.value);
});
accessForm.elements.userId.addEventListener("input", resetAdminPasswordPrompt);
settingsForm.addEventListener("input", () => {
  draftPreferences = readSettingsForm();
  applyPreferences(draftPreferences);
  render();
});
settingsForm.addEventListener("submit", async event => {
  event.preventDefault();
  const value = draftPreferences || readSettingsForm();
  const backgroundUrl = value.backgroundImageUrl ? safeHttpUrl(value.backgroundImageUrl) : null;
  if (value.backgroundImageUrl && (!backgroundUrl || backgroundUrl.username || backgroundUrl.password)) {
    setStatus("Enter a valid HTTP or HTTPS background image URL without credentials.", true);
    return;
  }
  await saveUserPreferences(value, true);
});
settingsDialog.addEventListener("close", () => {
  draftPreferences = null;
  applyPreferences(preferences);
  render();
});
document.querySelector("#change-user").addEventListener("click", async () => {
  currentUserId = "";
  localStorage.removeItem(USER_ID_STORAGE_KEY);
  let message = SIGN_IN_MESSAGE;
  try {
    await api("POST", { action: "signout" });
  } catch (error) {
    message = `Signed out locally, but the server session could not be cleared: ${error.message}`;
  }
  showAccess(message, true);
});

for (const dialog of [categoryDialog, bookmarkDialog, settingsDialog, restoreDialog, addUserDialog, contributorRequestDialog]) {
  dialog.querySelector("[data-close]").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", event => {
    if (event.target === dialog) dialog.close();
  });
}

document.querySelector("#request-contributor-access").addEventListener("click", () => {
  contributorRequestDialog.showModal();
});

contributorRequestForm.addEventListener("submit", event => {
  event.preventDefault();
  const username = contributorRequestForm.elements.githubUsername.value.trim();
  const reason = contributorRequestForm.elements.reason.value.trim();
  const issueUrl = new URL("https://github.com/AllThings3DPrinting/bookmarks/issues/new");
  issueUrl.searchParams.set("title", `Contributor access request from ${username}`);
  issueUrl.searchParams.set("body", `GitHub username: ${username}\n\nWhy I'd like to contribute:\n${reason}`);
  window.open(issueUrl.toString(), "_blank", "noopener,noreferrer");
  contributorRequestDialog.close();
});

categoriesElement.addEventListener("dragstart", event => {
  const target = event.target instanceof Element ? event.target : null;
  const dragTarget = target?.closest(".category-head[data-drag-type], .bookmark-top[data-drag-type]");
  if (!dragTarget || saving || savingPreferences || !preferences.allowDragAndDrop) {
    event.preventDefault();
    return;
  }
  if (document.querySelector("#search").value.trim()) {
    event.preventDefault();
    setStatus("Clear the search before rearranging items.");
    return;
  }
  const category = dragTarget.closest(".category");
  if (!category) {
    event.preventDefault();
    return;
  }
  draggedItem = {
    type: dragTarget.dataset.dragType,
    id: dragTarget.dataset.id,
    categoryId: category.dataset.categoryId
  };
  (draggedItem.type === "category" ? category : dragTarget.closest(".bookmark"))?.classList.add("dragging");
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", JSON.stringify(draggedItem));
  }
});

categoriesElement.addEventListener("dragover", event => {
  if (!draggedItem || saving || savingPreferences || !preferences.allowDragAndDrop) return;
  const target = event.target instanceof Element ? event.target : null;
  const category = target?.closest(".category");
  let dropTarget;
  if (category) {
    dropTarget = category;
    if (draggedItem.type === "category") {
      if (category.dataset.categoryId === draggedItem.id) return;
    } else {
      const bookmark = target.closest(".bookmark");
      if (bookmark?.dataset.bookmarkId === draggedItem.id) return;
      dropTarget = bookmark || category;
    }
  } else {
    if (draggedItem.type !== "category") return;
    const column = target?.closest(".category-column");
    if (!column || column.querySelector(".category")) return;
    dropTarget = column;
  }
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
  const dropPosition = dropTarget.classList.contains("category-column")
    ? "empty"
    : dropBefore(event, dropTarget) ? "before" : "after";
  if (activeDropTarget !== dropTarget || activeDropTarget.dataset.dropPosition !== dropPosition) {
    if (activeDropTarget) {
      activeDropTarget.classList.remove("drop-target");
      delete activeDropTarget.dataset.dropPosition;
    }
    activeDropTarget = dropTarget;
    activeDropTarget.classList.add("drop-target");
    activeDropTarget.dataset.dropPosition = dropPosition;
  }
});

categoriesElement.addEventListener("drop", async event => {
  if (!draggedItem || saving || savingPreferences || !preferences.allowDragAndDrop) return;
  const target = event.target instanceof Element ? event.target : null;
  const category = target?.closest(".category");
  event.preventDefault();
  const drag = draggedItem;
  if (!category) {
    const column = target?.closest(".category-column");
    if (drag.type === "category" && column && !column.querySelector(".category")) {
      const columns = [...categoriesElement.querySelectorAll(".category-column")];
      await moveCategoryToEmptyColumn(drag.id, columns.indexOf(column));
    }
    clearDragState();
    return;
  }
  if (drag.type === "category") {
    if (category.dataset.categoryId !== drag.id) {
      await reorderCategory(drag.id, category.dataset.categoryId, dropPositionBefore(event, category));
    }
  } else {
    const bookmark = target.closest(".bookmark");
    const targetId = bookmark?.dataset.bookmarkId;
    if (category.dataset.categoryId === drag.categoryId && targetId !== drag.id) {
      await reorderBookmark(drag, targetId, bookmark ? dropPositionBefore(event, bookmark) : false);
    } else if (category.dataset.categoryId !== drag.categoryId) {
      await moveBookmarkToCategory(
        drag,
        category.dataset.categoryId,
        targetId,
        bookmark ? dropPositionBefore(event, bookmark) : false
      );
    }
  }
  clearDragState();
});

categoriesElement.addEventListener("dragend", clearDragState);

categoryForm.addEventListener("submit", async event => {
  event.preventDefault();
  const name = categoryForm.elements.name.value.trim();
  if (!name) return;
  const color = categoryForm.elements.color.value;
  const editingId = categoryBeingEdited;
  const newCategory = { id: crypto.randomUUID(), name, color, bookmarks: [] };
  categoryDialog.close();
  categoryForm.reset();
  await saveChange(() => {
    if (editingId) {
      const category = categories.find(item => item.id === editingId);
      if (category) {
        category.name = name;
        category.color = color;
      }
    } else categories.push(newCategory);
  });
});

bookmarkForm.addEventListener("submit", async event => {
  event.preventDefault();
  const title = bookmarkForm.elements.title.value.trim();
  const rawUrl = bookmarkForm.elements.url.value.trim();
  const rawFaviconUrl = bookmarkForm.elements.faviconUrl.value.trim();
  const color = bookmarkForm.elements.color.value;
  const notes = bookmarkForm.elements.notes.value.trim();
  const url = safeHttpUrl(rawUrl);
  const faviconUrl = rawFaviconUrl ? safeFaviconUrl(rawFaviconUrl) : null;
  if (!title || !url) {
    setStatus("Enter a bookmark name and a valid HTTP or HTTPS URL.", true);
    return;
  }
  if (rawFaviconUrl && !faviconUrl) {
    setStatus("Enter a public HTTP or HTTPS favicon image URL without credentials or a nonstandard port.", true);
    return;
  }
  const categoryId = activeCategoryId;
  const editingId = bookmarkBeingEdited;
  const bookmark = { id: editingId || crypto.randomUUID(), title, url: url.href, color, notes };
  if (faviconUrl) bookmark.faviconUrl = faviconUrl.href;
  bookmarkDialog.close();
  bookmarkForm.reset();
  const saved = await saveChange(() => {
    const category = categories.find(item => item.id === categoryId);
    if (!category) return;
    const index = category.bookmarks.findIndex(item => item.id === editingId);
    if (index >= 0) category.bookmarks[index] = bookmark;
    else if (preferences.addBookmarkPosition === "top") category.bookmarks.unshift(bookmark);
    else category.bookmarks.push(bookmark);
  });
  if (!saved || editingId) return;
  const category = categories.find(item => item.id === categoryId);
  if (!category) return;
  const existingOrder = orderedItems(
    category.bookmarks.filter(item => item.id !== bookmark.id),
    preferences.bookmarkOrder[categoryId]
  ).map(item => item.id);
  const bookmarkOrder = preferences.addBookmarkPosition === "top"
    ? [bookmark.id, ...existingOrder]
    : [...existingOrder, bookmark.id];
  await saveUserPreferences({
    ...preferences,
    bookmarkOrder: { ...preferences.bookmarkOrder, [categoryId]: bookmarkOrder }
  });
});

categoriesElement.addEventListener("click", async event => {
  const button = event.target.closest("button[data-action]");
  if (!button || saving || savingPreferences) return;
  const { action, id } = button.dataset;

  if (action === "toggle-category-menu") {
    const menu = button.parentElement.querySelector(".category-menu");
    const shouldOpen = menu.hidden;
    closeCategoryMenus();
    menu.hidden = !shouldOpen;
    button.setAttribute("aria-expanded", String(shouldOpen));
    return;
  }
  closeCategoryMenus();

  if (action === "add-bookmark") {
    openBookmarkDialog(id);
    return;
  }
  if (action === "toggle-category-collapse") {
    const section = button.closest(".category");
    await setCategoryCollapsed(id, section.dataset.collapsed !== "true");
    return;
  }
  if (action === "open-all-links") {
    const category = categories.find(item => item.id === id);
    if (category) openAllCategoryLinks(category);
    return;
  }
  if (action === "edit-category") {
    const category = categories.find(item => item.id === id);
    if (category) openCategoryDialog(category);
    return;
  }
  if (action === "edit-bookmark" || action === "delete-bookmark") {
    const category = categories.find(item => item.id === button.closest(".bookmark").dataset.categoryId);
    const bookmark = category?.bookmarks.find(item => item.id === id);
    if (!category || !bookmark) return;
    if (action === "edit-bookmark") openBookmarkDialog(category.id, bookmark);
    else if (confirm(`Delete “${bookmark.title}”?`)) {
      await saveChange(() => {
        category.bookmarks = category.bookmarks.filter(item => item.id !== id);
      });
    }
    return;
  }
  if (action === "delete-category") {
    const category = categories.find(item => item.id === id);
    if (!category) return;
    const count = category.bookmarks.length;
    const detail = count ? ` and its ${count} bookmark${count === 1 ? "" : "s"}` : "";
    if (confirm(`Delete the “${category.name}” category${detail}?`)) {
      await saveChange(() => { categories = categories.filter(item => item.id !== id); });
    }
  }
});

document.addEventListener("click", event => {
  const target = event.target instanceof Element ? event.target : null;
  if (!target?.closest(".category-actions")) closeCategoryMenus();
});

currentUserId = "local";
currentUser = { user_id: "local", display_name: "Local editor", is_admin: false };
void reloadLibrary("Library loaded.");
