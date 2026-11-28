
/* =========================================================
   IB Imagine AI — Browser Application Logic
   Powered by IB TECH SOLUTION LTD
   ========================================================= */

"use strict";

const API_ENDPOINT = "https://fei-ai.benfeitech.net/api/generate";
const HISTORY_KEY = "ibImagineAI.history.v1";
const HISTORY_LIMIT = 6;
const REQUEST_TIMEOUT_MS = 60000;
const MAX_PROMPT_LENGTH = 500;

const $ = (selector) => document.querySelector(selector);

const promptInput = $("#promptInput");
const promptCounter = $("#promptCounter");
const generateBtn = $("#generateBtn");
const emptyState = $("#emptyState");
const loadingContent = $("#loadingContent");
const loadingMessage = $("#loadingMessage");
const progressBar = $("#progressBar");
const progressTrack = $("#progressTrack");
const progressLabel = $("#progressLabel");
const elapsedTime = $("#elapsedTime");
const resultImage = $("#resultImage");
const resultStatus = $("#resultStatus");
const downloadBtn = $("#downloadBtn");
const copyLinkBtn = $("#copyLinkBtn");
const anotherBtn = $("#anotherBtn");
const openImageBtn = $("#openImageBtn");
const errorBox = $("#errorBox");
const errorMessage = $("#errorMessage");
const retryBtn = $("#retryBtn");
const historyGrid = $("#historyGrid");
const historyEmpty = $("#historyEmpty");
const clearHistoryBtn = $("#clearHistoryBtn");
const themeToggle = $("#themeToggle");
const themeLabel = $("#themeLabel");
const themeIcon = $("#themeIcon");

let selectedStyle = "";
let currentImageUrl = "";
let currentImageBlob = null;
let currentImageObjectUrl = "";
let lastRequestPrompt = "";
let isGenerating = false;

let elapsedInterval = null;
let progressInterval = null;
let messageInterval = null;
let requestStartedAt = 0;
let imageDatabasePromise = null;

const loadingMessages = [
  "Warming up the AI...",
  "Mixing colors...",
  "Building your scene...",
  "Adding fine details...",
  "Almost there..."
];

/* --------------------------- Theme --------------------------- */

function setTheme(theme) {
  const light = theme === "light";

  document.body.dataset.theme = light ? "light" : "dark";

  themeLabel.textContent = light ? "Dark mode" : "Light mode";
  themeIcon.textContent = light ? "☾" : "☼";

  themeToggle.setAttribute(
    "aria-label",
    light ? "Switch to dark theme" : "Switch to light theme"
  );

  try {
    localStorage.setItem("ibImagineAI.theme", light ? "light" : "dark");
  } catch (_) {}
}

try {
  setTheme(localStorage.getItem("ibImagineAI.theme") || "dark");
} catch (_) {
  setTheme("dark");
}

themeToggle.addEventListener("click", () => {
  setTheme(
    document.body.dataset.theme === "light" ? "dark" : "light"
  );
});

/* ---------------------- Prompt and Styles -------------------- */

function updateCounter() {
  const length = promptInput.value.length;

  promptCounter.textContent =
    `${length} / ${MAX_PROMPT_LENGTH}`;

  promptCounter.classList.toggle(
    "limit",
    length >= MAX_PROMPT_LENGTH
  );
}

promptInput.addEventListener("input", updateCounter);

$("#examplePrompts").addEventListener("click", (event) => {
  const chip = event.target.closest("[data-prompt]");

  if (!chip) return;

  promptInput.value = chip.dataset.prompt.slice(
    0,
    MAX_PROMPT_LENGTH
  );

  updateCounter();
  promptInput.focus();
});

$("#styleOptions").addEventListener("click", (event) => {
  const button = event.target.closest("[data-style]");

  if (!button) return;

  selectedStyle = button.dataset.style || "";

  $("#styleOptions")
    .querySelectorAll("[data-style]")
    .forEach((option) => {
      option.setAttribute(
        "aria-pressed",
        String(option === button)
      );
    });
});

function buildFinalPrompt() {
  const basePrompt = promptInput.value.trim();

  if (!basePrompt) return "";

  return selectedStyle
    ? `${basePrompt}, ${selectedStyle}`
    : basePrompt;
}

/* ----------------------- Local Image Storage ------------------
   IndexedDB stores image files locally when the image host allows
   browser access. Recent creation details are stored in localStorage.
---------------------------------------------------------------- */

function openImageDatabase() {
  if (imageDatabasePromise) return imageDatabasePromise;

  imageDatabasePromise = new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      reject(
        new Error("IndexedDB is not available in this browser.")
      );
      return;
    }

    const request = indexedDB.open("IBImagineAIImages", 1);

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains("images")) {
        db.createObjectStore("images", {
          keyPath: "id"
        });
      }
    };

    request.onsuccess = () => resolve(request.result);

    request.onerror = () => {
      reject(
        request.error ||
        new Error("Could not open local image storage.")
      );
    };
  });

  return imageDatabasePromise;
}

async function saveBlobLocally(id, blob) {
  const db = await openImageDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(
      "images",
      "readwrite"
    );

    transaction.objectStore("images").put({
      id,
      blob,
      savedAt: Date.now()
    });

    transaction.oncomplete = () => resolve(true);

    transaction.onerror = () => {
      reject(
        transaction.error ||
        new Error("Could not save image locally.")
      );
    };

    transaction.onabort = () => {
      reject(
        transaction.error ||
        new Error("Local image save was cancelled.")
      );
    };
  });
}

async function getLocalBlob(id) {
  try {
    const db = await openImageDatabase();

    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(
        "images",
        "readonly"
      );

      const request = transaction
        .objectStore("images")
        .get(id);

      request.onsuccess = () => {
        resolve(
          request.result ? request.result.blob : null
        );
      };

      request.onerror = () => reject(request.error);
    });
  } catch (_) {
    return null;
  }
}

async function deleteLocalBlob(id) {
  try {
    const db = await openImageDatabase();

    await new Promise((resolve, reject) => {
      const transaction = db.transaction(
        "images",
        "readwrite"
      );

      transaction.objectStore("images").delete(id);

      transaction.oncomplete = resolve;

      transaction.onerror = () => {
        reject(transaction.error);
      };
    });
  } catch (_) {}
}

/* -------------------------- History -------------------------- */

function readHistory() {
  try {
    const data = JSON.parse(
      localStorage.getItem(HISTORY_KEY) || "[]"
    );

    return Array.isArray(data)
      ? data.slice(0, HISTORY_LIMIT)
      : [];
  } catch (_) {
    return [];
  }
}

function writeHistory(items) {
  try {
    localStorage.setItem(
      HISTORY_KEY,
      JSON.stringify(items.slice(0, HISTORY_LIMIT))
    );
  } catch (_) {
    showError(
      "Browser storage is full or unavailable. You can still use and download the current image."
    );
  }
}

async function addToHistory(record) {
  const oldItems = readHistory();

  const nextItems = [
    record,
    ...oldItems.filter((item) => item.id !== record.id)
  ].slice(0, HISTORY_LIMIT);

  const removedItems = oldItems.filter(
    (item) =>
      !nextItems.some((entry) => entry.id === item.id)
  );

  writeHistory(nextItems);

  for (const item of removedItems) {
    await deleteLocalBlob(item.id);
  }

  renderHistory();
}

function renderHistory() {
  const items = readHistory();

  historyGrid.replaceChildren();

  historyEmpty.hidden = items.length > 0;
  clearHistoryBtn.hidden = items.length === 0;

  items.forEach((item) => {
    const button = document.createElement("button");

    button.type = "button";
    button.className = "history-item";
    button.title = item.prompt || "Open saved image";

    const image = document.createElement("img");

    image.alt =
      `Previous creation: ${item.prompt || "AI-generated image"}`;

    image.loading = "lazy";

    const caption = document.createElement("span");

    caption.textContent =
      item.prompt || "Untitled creation";

    button.append(image, caption);
    historyGrid.append(button);

    if (item.id) {
      getLocalBlob(item.id).then((blob) => {
        if (blob) {
          const objectUrl = URL.createObjectURL(blob);

          image.src = objectUrl;
          image.dataset.objectUrl = objectUrl;
        } else if (item.url) {
          image.src = item.url;
        }
      });
    } else if (item.url) {
      image.src = item.url;
    }

    button.addEventListener("click", () => {
      openHistoryItem(item);
    });
  });
}

async function openHistoryItem(item) {
  hideError();

  const blob = item.id
    ? await getLocalBlob(item.id)
    : null;

  if (blob) {
    showResult(
      URL.createObjectURL(blob),
      blob,
      item.url || ""
    );

    resultStatus.textContent = "Saved on this device";
    return;
  }

  if (item.url) {
    showResult(item.url, null, item.url);

    resultStatus.textContent = "Previously generated";
    return;
  }

  showError(
    "This saved image is no longer available. Generate it again."
  );
}

clearHistoryBtn.addEventListener("click", async () => {
  const items = readHistory();

  writeHistory([]);
  renderHistory();

  await Promise.all(
    items.map((item) => deleteLocalBlob(item.id))
  );
});

/* ------------------------ Result Display --------------------- */

function revokeCurrentObjectUrl() {
  if (currentImageObjectUrl) {
    URL.revokeObjectURL(currentImageObjectUrl);
    currentImageObjectUrl = "";
  }
}

function showResult(displayUrl, blob, sourceUrl) {
  revokeCurrentObjectUrl();

  if (displayUrl && displayUrl.startsWith("blob:")) {
    currentImageObjectUrl = displayUrl;
  }

  currentImageUrl = sourceUrl || displayUrl;
  currentImageBlob = blob || null;

  emptyState.hidden = true;

  loadingContent.classList.remove("active");

  resultImage.classList.remove("visible");
  resultImage.style.display = "block";
  resultImage.src = displayUrl;

  resultImage.onload = () => {
    requestAnimationFrame(() => {
      resultImage.classList.add("visible");
    });
  };

  resultImage.onerror = () => {
    resultImage.classList.remove("visible");

    showError(
      "This image link may have expired. Generate the image again if you did not save it."
    );
  };

  downloadBtn.disabled = false;
  copyLinkBtn.disabled = !currentImageUrl;
  openImageBtn.disabled = !currentImageUrl;
  anotherBtn.disabled = false;

  resultStatus.textContent = "Image ready";
}

function clearResult() {
  revokeCurrentObjectUrl();

  currentImageUrl = "";
  currentImageBlob = null;

  resultImage.removeAttribute("src");
  resultImage.classList.remove("visible");
  resultImage.style.display = "none";

  emptyState.hidden = false;

  downloadBtn.disabled = true;
  copyLinkBtn.disabled = true;
  openImageBtn.disabled = true;
  anotherBtn.disabled = true;

  resultStatus.textContent = "Ready when you are";
}

/* --------------------------- Loading ------------------------- */

function startLoading() {
  hideError();

  emptyState.hidden = true;

  resultImage.classList.remove("visible");
  resultImage.style.display = "none";

  loadingContent.classList.add("active");

  generateBtn.disabled = true;
  generateBtn.querySelector("span").textContent =
    "Creating image...";

  resultStatus.textContent = "Generating";

  progressBar.style.width = "4%";

  progressTrack.setAttribute(
    "aria-valuenow",
    "4"
  );

  progressLabel.textContent = "Starting";

  loadingMessage.style.opacity = "1";
  loadingMessage.textContent = loadingMessages[0];

  requestStartedAt = Date.now();

  let progress = 4;
  let messageIndex = 0;

  elapsedInterval = window.setInterval(() => {
    const seconds = Math.floor(
      (Date.now() - requestStartedAt) / 1000
    );

    elapsedTime.textContent =
      `${seconds} second${seconds === 1 ? "" : "s"} elapsed`;
  }, 250);

  progressInterval = window.setInterval(() => {
    // Illustrative progress only. The API does not provide progress updates.

    if (progress < 90) {
      progress += Math.max(
        1,
        (90 - progress) * 0.075
      );

      progress = Math.min(progress, 90);

      progressBar.style.width = `${progress}%`;

      progressTrack.setAttribute(
        "aria-valuenow",
        String(Math.round(progress))
      );

      progressLabel.textContent =
        progress < 35
          ? "Creating"
          : progress < 70
            ? "Refining"
            : "Finishing";
    }
  }, 700);

  messageInterval = window.setInterval(() => {
    messageIndex =
      (messageIndex + 1) % loadingMessages.length;

    loadingMessage.style.opacity = "0";

    window.setTimeout(() => {
      loadingMessage.textContent =
        loadingMessages[messageIndex];

      loadingMessage.style.opacity = "1";
    }, 220);
  }, 3000);
}

function stopLoading(success) {
  [
    elapsedInterval,
    progressInterval,
    messageInterval
  ].forEach((timer) => {
    if (timer) window.clearInterval(timer);
  });

  elapsedInterval = null;
  progressInterval = null;
  messageInterval = null;

  if (success) {
    progressBar.style.width = "100%";

    progressTrack.setAttribute(
      "aria-valuenow",
      "100"
    );

    progressLabel.textContent = "Complete";
  }

  loadingContent.classList.remove("active");

  generateBtn.disabled = false;

  generateBtn.querySelector("span").textContent =
    "Generate image";
}

/* ---------------------- API and Generation ------------------- */

function showError(message) {
  errorMessage.textContent = message;
  errorBox.classList.add("show");
}

function hideError() {
  errorBox.classList.remove("show");
}

function friendlyError(error, status) {
  if (status === 429) {
    return "Too many requests, wait a minute and try again.";
  }

  if (error && error.name === "AbortError") {
    return "This request took too long (60 seconds). Please try again.";
  }

  if (!navigator.onLine) {
    return "You appear to be offline. Check your internet connection and retry.";
  }

  return error && error.message
    ? error.message
    : "We couldn't generate that image. Please try again.";
}

async function fetchImageBlob(url) {
  try {
    const response = await fetch(url, {
      mode: "cors",
      cache: "no-store"
    });

    if (!response.ok) {
      throw new Error(
        `Image download failed (${response.status}).`
      );
    }

    return await response.blob();
  } catch (_) {
    // The image host may block cross-origin browser access.
    // The temporary provider URL is retained as a fallback.
    return null;
  }
}

async function generateImage(promptOverride) {
  if (isGenerating) return;

  const finalPrompt = (
    promptOverride || buildFinalPrompt()
  ).trim();

  if (!finalPrompt) {
    showError(
      "Please enter a description of the image you want to create."
    );

    promptInput.focus();
    return;
  }

  if (finalPrompt.length > MAX_PROMPT_LENGTH + 80) {
    showError(
      "Your prompt is too long. Please shorten it and try again."
    );

    return;
  }

  isGenerating = true;
  lastRequestPrompt = finalPrompt;

  startLoading();

  const controller = new AbortController();

  const timeoutId = window.setTimeout(
    () => controller.abort(),
    REQUEST_TIMEOUT_MS
  );

  let statusCode = 0;

  try {
    const response = await fetch(API_ENDPOINT, {
      method: "POST",

      headers: {
        "Content-Type": "application/json"
      },

      body: JSON.stringify({
        text: finalPrompt
      }),

      signal: controller.signal
    });

    statusCode = response.status;

    let data;

    try {
      data = await response.json();
    } catch (_) {
      throw new Error(
        "The image service returned an unreadable response. Please try again."
      );
    }

    if (
      !response.ok ||
      !data ||
      data.ok !== true ||
      !data.url
    ) {
      const message =
        data && typeof data.error === "string"
          ? data.error
          : "The image service could not complete your request.";

      const error = new Error(message);
      error.status = response.status;

      throw error;
    }

    const imageUrl = data.url;

    const blob = await fetchImageBlob(imageUrl);

    const id =
      `img-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

    if (blob) {
      try {
        await saveBlobLocally(id, blob);
      } catch (_) {
        // Continue using the provider URL if local storage fails.
      }
    }

    stopLoading(true);

    showResult(
      blob ? URL.createObjectURL(blob) : imageUrl,
      blob,
      imageUrl
    );

    const historyRecord = {
      id: blob ? id : "",
      url: imageUrl,
      prompt: finalPrompt.slice(0, 160),
      createdAt: Date.now()
    };

    await addToHistory(historyRecord);

    if (!blob) {
      resultStatus.textContent =
        "Image ready · temporary link";
    }

  } catch (error) {
    const status = error.status || statusCode;

    stopLoading(false);

    loadingContent.classList.remove("active");

    if (!resultImage.src) {
      emptyState.hidden = false;
    }

    showError(
      friendlyError(error, status)
    );

    resultStatus.textContent = "Generation failed";

  } finally {
    window.clearTimeout(timeoutId);
    isGenerating = false;
  }
}

/* ---------------------- Generation Buttons ------------------- */

generateBtn.addEventListener("click", () => {
  generateImage();
});

retryBtn.addEventListener("click", () => {
  if (lastRequestPrompt) {
    generateImage(lastRequestPrompt);
  }
});

anotherBtn.addEventListener("click", () => {
  promptInput.focus();

  promptInput.scrollIntoView({
    behavior: "smooth",
    block: "center"
  });
});

promptInput.addEventListener("keydown", (event) => {
  if (
    (event.ctrlKey || event.metaKey) &&
    event.key === "Enter"
  ) {
    event.preventDefault();
    generateImage();
  }
});

/* ------------------------ Image Actions ---------------------- */

downloadBtn.addEventListener("click", async () => {
  if (!currentImageUrl && !currentImageBlob) return;

  try {
    let blob = currentImageBlob;

    if (!blob && currentImageUrl) {
      blob = await fetchImageBlob(currentImageUrl);
    }

    if (blob) {
      const objectUrl = URL.createObjectURL(blob);

      const link = document.createElement("a");

      link.href = objectUrl;

      link.download =
        `ib-imagine-${new Date().toISOString().replace(/[:.]/g, "-")}.png`;

      document.body.append(link);

      link.click();
      link.remove();

      window.setTimeout(() => {
        URL.revokeObjectURL(objectUrl);
      }, 1500);

    } else {
      window.open(
        currentImageUrl,
        "_blank",
        "noopener,noreferrer"
      );

      showError(
        "The image host blocked direct downloading. The image was opened in a new tab; use your browser's Save image option."
      );
    }

  } catch (_) {
    window.open(
      currentImageUrl,
      "_blank",
      "noopener,noreferrer"
    );

    showError(
      "Automatic download was blocked. The image was opened in a new tab so you can save it."
    );
  }
});

copyLinkBtn.addEventListener("click", async () => {
  if (!currentImageUrl) return;

  try {
    await navigator.clipboard.writeText(currentImageUrl);

    copyLinkBtn.textContent = "Link copied!";

    window.setTimeout(() => {
      copyLinkBtn.textContent = "Copy link";
    }, 1600);

  } catch (_) {
    showError(
      "Your browser blocked clipboard access. Open the image and copy its address from the address bar."
    );
  }
});

openImageBtn.addEventListener("click", () => {
  if (currentImageUrl) {
    window.open(
      currentImageUrl,
      "_blank",
      "noopener,noreferrer"
    );
  }
});

/* --------------------------- Startup ------------------------- */

updateCounter();
renderHistory();

clearHistoryBtn.hidden =
  readHistory().length === 0;
