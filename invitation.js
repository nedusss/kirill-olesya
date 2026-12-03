const envelopeIntro = document.querySelector(".envelope-intro");
const envelopeButton = envelopeIntro.querySelector(".envelope-button");
const music = document.querySelector("#wedding-music");
const musicToggle = document.querySelector(".music-toggle");
const musicStatus = document.querySelector("#music-status");

function playMusic() {
  musicStatus.textContent = "";
  music.play().catch(() => {
    if (music.paused) musicStatus.textContent = "Не удалось включить музыку. Попробуйте ещё раз.";
  });
}

function updateMusicButton() {
  musicToggle.textContent = music.paused ? "Включить музыку" : "Поставить музыку на паузу";
}

musicToggle.hidden = false;
musicToggle.addEventListener("click", () => {
  if (music.paused) playMusic();
  else music.pause();
});
music.addEventListener("play", updateMusicButton);
music.addEventListener("pause", updateMusicButton);
music.addEventListener("error", updateMusicButton);

function openInvitation() {
  if (!envelopeIntro.open) return;
  envelopeIntro.close();
  document.querySelector("#main-title").focus();
}

if (typeof envelopeIntro.showModal === "function" && (!location.hash || location.hash === "#top")) {
  envelopeIntro.showModal();
  envelopeIntro.addEventListener("cancel", (event) => {
    event.preventDefault();
    openInvitation();
  });
  envelopeButton.addEventListener("click", () => {
    envelopeButton.disabled = true;
    playMusic();
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      openInvitation();
      return;
    }

    envelopeIntro.classList.add("is-opening");
    setTimeout(openInvitation, 550);
  }, { once: true });
}

const weddingTime = Date.parse("2027-02-06T14:00:00+02:00");
const timer = document.querySelector(".timer");
const timerTitle = document.querySelector("#timer-title");
const timerParts = Array.from(timer.children);
const durationParts = [
  [86400, ["день", "дня", "дней"]],
  [3600, ["час", "часа", "часов"]],
  [60, ["минута", "минуты", "минут"]],
  [1, ["секунда", "секунды", "секунд"]]
];
const russianPlural = new Intl.PluralRules("ru");
const pluralIndex = { one: 0, few: 1, many: 2, other: 2 };

function updateCountdown() {
  let seconds = Math.ceil((weddingTime - Date.now()) / 1000);
  if (seconds <= 0) {
    timer.hidden = true;
    timerTitle.textContent = "Наш свадебный день";
    return false;
  }

  durationParts.forEach(([unit, words], index) => {
    const value = Math.floor(seconds / unit);
    seconds %= unit;
    timerParts[index].firstElementChild.textContent = String(value).padStart(2, "0");
    timerParts[index].lastElementChild.textContent = words[pluralIndex[russianPlural.select(value)]];
  });
  return true;
}

if (updateCountdown()) {
  const timerInterval = setInterval(() => {
    if (!updateCountdown()) clearInterval(timerInterval);
  }, 1000);
}

if ("IntersectionObserver" in window) {
  const venue = document.querySelector(".venue");
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    venue.classList.add("is-in-view");
    observer.disconnect();
  }, { threshold: .22 });
  observer.observe(venue);
}

const timelineThread = document.querySelector(".timeline-thread");
const timelinePath = timelineThread.querySelector("path");
const timelineViewBox = timelineThread.querySelector("svg").viewBox.baseVal;
const timelineLength = timelinePath.getTotalLength();
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
let timelineFrame = 0;
let lastTimelineProgress;

function drawTimeline() {
  timelineFrame = 0;
  if (reduceMotion.matches) {
    lastTimelineProgress = undefined;
    timelineThread.style.removeProperty("--thread-offset");
    timelineThread.classList.remove("is-drawing");
    return;
  }

  const { top, height } = timelineThread.getBoundingClientRect();
  const progress = Math.min(1, Math.max(0, (innerHeight * .8 - top) / height));
  if (progress === lastTimelineProgress) return;
  lastTimelineProgress = progress;
  timelineThread.style.setProperty("--thread-offset", 1 - progress);
  timelineThread.classList.toggle("is-drawing", progress > 0);
  if (progress === 0) return;

  const point = timelinePath.getPointAtLength(timelineLength * progress);
  timelineThread.style.setProperty("--heart-x", `${point.x / timelineViewBox.width * 100}%`);
  timelineThread.style.setProperty("--heart-y", `${point.y / timelineViewBox.height * 100}%`);
}

function scheduleTimelineFrame() {
  if (!timelineFrame) timelineFrame = requestAnimationFrame(drawTimeline);
}

addEventListener("scroll", scheduleTimelineFrame, { passive: true });
addEventListener("resize", scheduleTimelineFrame);
reduceMotion.addEventListener("change", scheduleTimelineFrame);
scheduleTimelineFrame();

const form = document.querySelector(".reply form");
const statusMessage = form.querySelector(".form-status");
const submitButton = form.querySelector("button");
const guest = form.elements.guest;
const responseIds = new Map();

async function getResponseId(name) {
  const normalizedName = name.normalize("NFC").toLocaleLowerCase("ru");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(normalizedName));
  const key = "rsvp-" + Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  let id = responseIds.get(key) || crypto.randomUUID();
  try {
    id = localStorage.getItem(key) || id;
    localStorage.setItem(key, id);
  } catch {
    // Keep the response identifier in memory if browser storage is disabled.
  }
  responseIds.set(key, id);
  return id;
}

guest.addEventListener("input", () => guest.setCustomValidity(""));
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  guest.value = guest.value.trim().replace(/\s+/gu, " ");
  if (guest.value.split(" ").length < 2) {
    guest.setCustomValidity("Пожалуйста, укажите имя и фамилию.");
    guest.reportValidity();
    return;
  }

  submitButton.disabled = true;
  statusMessage.textContent = "Отправляем ответ…";

  const fields = new FormData(form);
  try {
    fields.set("response_id", await getResponseId(fields.get("guest")));
    const response = await fetch(form.action, {
      method: "POST",
      headers: { "Accept": "application/json" },
      body: new URLSearchParams(fields),
      signal: AbortSignal.timeout(18000)
    });
    if (!response.ok || !(await response.json()).saved) throw new Error("RSVP request failed");
    statusMessage.textContent = "Спасибо! Ваш ответ сохранён.";
    submitButton.textContent = "Обновить ответ";
  } catch {
    statusMessage.textContent = "Ответ не сохранился. Попробуйте отправить его ещё раз.";
  } finally {
    submitButton.disabled = false;
  }
});
