// Single swap point for all image assets.
const IMAGE_CONFIG = {
  hero: "https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3",
  community: "https://images.unsplash.com/photo-1511578314322-379afb476865",
  seminar: "https://images.unsplash.com/photo-1505373877841-8d25f7d46678",
  laptop: "https://images.unsplash.com/photo-1460925895917-afdab827c52f",
  eventDefault: "https://images.unsplash.com/photo-1460925895917-afdab827c52f"
};

const DATA_CONFIG = {
  // Optional: replace with a published Google Sheets CSV or Apps Script endpoint.
  eventsEndpoint: "/api/events",
  reservationsEndpoint: "/api/reservations",
  addEventEndpoint: "/api/events",
  demoEvents: [
    {
      id: "nairobi-live",
      title: "Nairobi Live Market Masterclass",
      category: "Live Trading",
      date: "2026-12-28",
      time: "6:30 PM EAT",
      location: "Nairobi, Kenya",
      seats_taken: 34,
      capacity: 50,
      image_url: ""
    },
    {
      id: "risk-blueprint",
      title: "The Risk Management Blueprint",
      category: "Workshop",
      date: "2027-01-10",
      time: "5:00 PM EAT",
      location: "Nairobi, Kenya",
      seats_taken: 46,
      capacity: 50,
      image_url: ""
    },
    {
      id: "structure-room",
      title: "Market Structure Trading Room",
      category: "Trading Session",
      date: "2027-01-21",
      time: "7:00 PM EAT",
      location: "Mombasa, Kenya",
      seats_taken: 21,
      capacity: 50,
      image_url: ""
    }
  ]
};

const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];

function imageUrl(base, width = 1200, quality = 75) {
  return `${base}?auto=format&fit=crop&w=${width}&q=${quality}`;
}

function formatDate(dateString) {
  const date = new Date(`${dateString}T12:00:00`);
  if (Number.isNaN(date.getTime())) return { day: "--", month: "TBD", full: "Date to be confirmed" };
  return {
    day: String(date.getDate()).padStart(2, "0"),
    month: date.toLocaleString("en", { month: "short" }),
    full: date.toLocaleDateString("en", { weekday: "short", month: "long", day: "numeric", year: "numeric" })
  };
}

function toGoogleSheetJson(data) {
  return data.table.rows.map(row => {
    const result = {};
    data.table.cols.forEach((col, index) => {
      result[col.label || col.id] = row.c[index]?.v ?? "";
    });
    return result;
  });
}

async function fetchEvents() {
  if (!DATA_CONFIG.eventsEndpoint) {
    const customEvents = JSON.parse(localStorage.getItem("abaidfx_custom_events") || "[]");
    const customReservations = JSON.parse(localStorage.getItem("abaidfx_reservations") || "[]");
    return [...DATA_CONFIG.demoEvents, ...customEvents].map(event => {
      const reservedCount = customReservations.filter(r => r.eventId === (event.id || event.title)).length;
      event.seats_taken = Number(event.seats_taken || 0) + reservedCount;
      return event;
    });
  }
  if (DATA_CONFIG.eventsEndpoint.startsWith("/")) {
    try {
      const response = await fetch(DATA_CONFIG.eventsEndpoint);
      if (!response.ok) throw new Error(`Event request failed: ${response.status}`);
      const customEvents = await response.json();
      return [...DATA_CONFIG.demoEvents, ...customEvents];
    } catch (error) {
      if (location.protocol === "file:") return DATA_CONFIG.demoEvents;
      throw error;
    }
  }
  const response = await fetch(DATA_CONFIG.eventsEndpoint);
  if (!response.ok) throw new Error(`Event request failed: ${response.status}`);
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("text/csv") || DATA_CONFIG.eventsEndpoint.includes("output=csv")) {
    const text = await response.text();
    const rows = text.split(/\r?\n/).filter(Boolean).map(row => row.match(/("([^"]|"")*"|[^,]+)/g)?.map(value => value.replace(/^"|"$/g, "").replace(/""/g, '"')) || []);
    const headers = rows.shift().map(value => value.trim().toLowerCase());
    return rows.map(values => Object.fromEntries(headers.map((key, index) => [key, values[index]?.trim() || ""])));
  }
  const text = await response.text();
  if (text.includes("google.visualization.Query.setResponse")) {
    const jsonText = text.slice(text.indexOf("(") + 1, text.lastIndexOf(")"));
    return toGoogleSheetJson(JSON.parse(jsonText));
  }
  const json = JSON.parse(text);
  return Array.isArray(json) ? json : json.events || json.data || [];
}

function eventCard(event) {
  const taken = Number(event.seats_taken || event.seatsTaken || 0);
  const capacity = Number(event.capacity || event.seats || 50);
  const remaining = Math.max(0, capacity - taken);
  const percent = capacity ? Math.min(100, (taken / capacity) * 100) : 0;
  const date = formatDate(event.date);
  const baseImage = event.image_url || IMAGE_CONFIG.eventDefault;
  const isCustom = Boolean(event.image_url);
  const source = isCustom ? event.image_url : imageUrl(baseImage, 800, 74);
  const srcset = isCustom ? "" : `${imageUrl(baseImage, 480, 70)} 480w, ${imageUrl(baseImage, 800, 74)} 800w`;
  return `
    <article class="event-card reveal">
      <div class="event-cover">
        <img src="${source}" ${srcset ? `srcset="${srcset}" sizes="(max-width: 620px) 100vw, (max-width: 900px) 50vw, 390px"` : ""} width="800" height="420" loading="lazy" alt="${escapeHtml(event.title)} trading event poster" style="background:#1b1b1e">
        <div class="event-date"><strong>${date.day}</strong><span>${date.month}</span></div>
      </div>
      <div class="event-content">
        <span class="event-category">${escapeHtml(event.category || "Abaid FX Event")}</span>
        <h3>${escapeHtml(event.title)}</h3>
        <div class="event-meta">
          <span><svg><use href="#i-clock"/></svg>${escapeHtml(event.time || "Time to be confirmed")}</span>
          <span><svg><use href="#i-pin"/></svg>${escapeHtml(event.location || "Location to be confirmed")}</span>
        </div>
        <div class="seat-block">
          <div class="seat-label"><strong>${taken} of ${capacity} seats taken</strong>${remaining <= 5 ? `<span class="urgency">Only ${remaining} left</span>` : ""}</div>
          <div class="seat-track" role="progressbar" aria-label="${remaining} seats remaining" aria-valuemin="0" aria-valuemax="${capacity}" aria-valuenow="${taken}"><div class="seat-fill" data-width="${percent}%"></div></div>
        </div>
        <button class="button button-primary reserve-button" type="button" data-event-id="${escapeHtml(event.id || event.title)}" ${remaining === 0 ? "disabled" : ""}>${remaining === 0 ? "Fully Booked" : "Reserve a Seat"} <svg><use href="#i-arrow"/></svg></button>
      </div>
    </article>`;
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[char]);
}

async function renderEvents() {
  const grid = $("#eventsGrid");
  try {
    const events = await fetchEvents();
    if (!events.length) {
      grid.innerHTML = `<div class="empty-state"><svg><use href="#i-ticket"/></svg><h3>No upcoming events yet</h3><p>New sessions will appear here soon.</p></div>`;
      return;
    }
    grid.innerHTML = events.map(eventCard).join("");
    observeReveals(grid);
    requestAnimationFrame(() => $$(".seat-fill", grid).forEach(bar => { bar.style.width = bar.dataset.width; }));
  } catch (error) {
    console.error(error);
    grid.innerHTML = `<div class="error-state"><svg><use href="#i-alert"/></svg><h3>We couldn’t load events</h3><p>Please check your connection and try again.</p><button class="button button-outline" id="retryEvents" type="button">Try Again</button></div>`;
    $("#retryEvents").addEventListener("click", () => {
      grid.innerHTML = `<div class="event-skeleton"></div><div class="event-skeleton"></div><div class="event-skeleton"></div>`;
      renderEvents();
    });
  }
}

function observeReveals(scope = document) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    $$(".reveal", scope).forEach(el => el.classList.add("visible"));
    return;
  }
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add("visible");
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: .12 });
  $$(".reveal", scope).forEach(el => observer.observe(el));
}

function setupCounters() {
  const counters = $$("[data-counter]");
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      const el = entry.target;
      const target = Number(el.dataset.counter);
      const start = performance.now();
      const duration = 900;
      function tick(now) {
        const progress = Math.min(1, (now - start) / duration);
        el.textContent = String(Math.round(target * (1 - Math.pow(1 - progress, 3))));
        if (progress < 1) requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
      observer.unobserve(el);
    });
  }, { threshold: .6 });
  counters.forEach(el => observer.observe(el));
}

const modal = $("#reservationModal");
let activeEvent = null;
let previouslyFocused = null;

function openReservation(event) {
  activeEvent = event;
  previouslyFocused = document.activeElement;
  const date = formatDate(event.date);
  const baseImage = event.image_url || IMAGE_CONFIG.eventDefault;
  $("#modalSummary").style.setProperty("--modal-image", `url("${baseImage.startsWith("http") && !baseImage.includes("?") ? imageUrl(baseImage, 800, 72) : baseImage}")`);
  $("#modalSummary").innerHTML = `<span class="event-category">${escapeHtml(event.category || "Abaid FX Event")}</span><h3>${escapeHtml(event.title)}</h3><div class="event-meta"><span><svg><use href="#i-calendar"/></svg>${escapeHtml(date.full)}</span><span><svg><use href="#i-clock"/></svg>${escapeHtml(event.time || "Time TBC")}</span><span><svg><use href="#i-pin"/></svg>${escapeHtml(event.location || "Location TBC")}</span></div>`;
  $("#eventId").value = event.id || event.title;
  $("#reservationForm").reset();
  $("#eventId").value = event.id || event.title;
  $$(".field-error", modal).forEach(el => el.textContent = "");
  $$(".invalid", modal).forEach(el => el.classList.remove("invalid"));
  $("#modalBody").style.display = "";
  modal.showModal();
  setTimeout(() => $("#fullName").focus(), 80);
}

function closeReservation() {
  modal.close();
  if (previouslyFocused) previouslyFocused.focus();
}

function validateForm(form) {
  let valid = true;
  const name = $("#fullName");
  const email = $("#email");
  const phone = $("#phone");
  [
    [name, name.value.trim().length >= 2 ? "" : "Please enter your full name."],
    [email, /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value) ? "" : "Enter a valid email address."],
    [phone, phone.value.replace(/\D/g, "").length >= 7 ? "" : "Enter a valid phone number."]
  ].forEach(([input, message]) => {
    input.classList.toggle("invalid", Boolean(message));
    input.closest(".field").querySelector(".field-error").textContent = message;
    if (message) valid = false;
  });
  return valid;
}

function createIcs(event) {
  const timeMatch = String(event.time || "").match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
  let hour = 18;
  let minute = 30;
  if (timeMatch) {
    hour = Number(timeMatch[1]) % 12 + (timeMatch[3].toUpperCase() === "PM" ? 12 : 0);
    minute = Number(timeMatch[2]);
  }
  const datePart = event.date.replace(/-/g, "");
  const stamp = `${datePart}T${String(hour).padStart(2, "0")}${String(minute).padStart(2, "0")}00`;
  const endHour = hour + 2;
  const end = `${datePart}T${String(endHour).padStart(2, "0")}${String(minute).padStart(2, "0")}00`;
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "BEGIN:VEVENT", `DTSTART;TZID=Africa/Nairobi:${stamp}`, `DTEND;TZID=Africa/Nairobi:${end}`, `SUMMARY:${event.title}`, `LOCATION:${event.location || ""}`, "DESCRIPTION:Reserved through Abaid FX", "END:VEVENT", "END:VCALENDAR"];
  return URL.createObjectURL(new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" }));
}

function googleCalendarUrl(event) {
  const date = new Date(`${event.date}T12:00:00`);
  const end = new Date(date.getTime() + 2 * 60 * 60 * 1000);
  const fmt = value => value.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const params = new URLSearchParams({ action: "TEMPLATE", text: event.title, dates: `${fmt(date)}/${fmt(end)}`, location: event.location || "", details: "Reserved through Abaid FX", ctz: "Africa/Nairobi" });
  return `https://calendar.google.com/calendar/render?${params}`;
}

function showSuccess(event) {
  const date = formatDate(event.date);
  const icsUrl = createIcs(event);
  $("#modalBody").style.display = "none";
  const success = document.createElement("div");
  success.className = "success-state";
  success.innerHTML = `<div class="success-icon"><svg><use href="#i-check"/></svg></div><h2>Seat reserved</h2><p><strong>${escapeHtml(event.title)}</strong><br>${escapeHtml(date.full)} · ${escapeHtml(event.time || "Time TBC")}</p><div class="success-actions"><a class="button button-primary" href="${icsUrl}" download="${event.title.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "")}.ics">Add to Calendar</a><a class="button" href="https://wa.me/254702810022?text=${encodeURIComponent(`I've reserved a seat for ${event.title} on Abaid FX.`)}" target="_blank" rel="noopener">Share on WhatsApp</a></div>`;
  modal.appendChild(success);
  modal.querySelector(".modal-close").focus();
  confetti(success);
  modal.addEventListener("close", () => success.remove(), { once: true });
}

async function submitReservation(event, formData) {
  const reservation = {
    id: `RES-${Date.now()}`,
    eventId: event.id || event.title,
    eventTitle: event.title,
    name: formData.get("name"),
    email: formData.get("email"),
    phone: formData.get("phone"),
    createdAt: new Date().toISOString()
  };
  if (DATA_CONFIG.reservationsEndpoint) {
    if (location.protocol === "file:") {
      const reservations = JSON.parse(localStorage.getItem("abaidfx_reservations") || "[]");
      reservations.unshift(reservation);
      localStorage.setItem("abaidfx_reservations", JSON.stringify(reservations));
      return reservation;
    }
    const response = await fetch(DATA_CONFIG.reservationsEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(reservation)
    });
    if (!response.ok) throw new Error("Reservation could not be submitted");
  } else {
    const reservations = JSON.parse(localStorage.getItem("abaidfx_reservations") || "[]");
    reservations.unshift(reservation);
    localStorage.setItem("abaidfx_reservations", JSON.stringify(reservations));
  }
  return reservation;
}

function confetti(container) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  for (let i = 0; i < 26; i++) {
    const piece = document.createElement("i");
    piece.style.cssText = `position:absolute;left:${45 + Math.random()*10}%;top:42%;width:5px;height:9px;border-radius:2px;background:${i%2 ? "#D4AF37" : "#F5D77A"};pointer-events:none;transform:translate(-50%,-50%)`;
    container.appendChild(piece);
    const angle = (Math.PI * 2 * i) / 26;
    const distance = 70 + Math.random() * 110;
    piece.animate([
      { transform: "translate(-50%,-50%) rotate(0)", opacity: 1 },
      { transform: `translate(${Math.cos(angle)*distance}px,${Math.sin(angle)*distance + 90}px) rotate(${360+Math.random()*360}deg)`, opacity: 0 }
    ], { duration: 900 + Math.random()*500, easing: "cubic-bezier(.2,.7,.3,1)", fill: "forwards" });
  }
}

if ($("#year")) $("#year").textContent = new Date().getFullYear();
observeReveals();
setupCounters();
const eventsGrid = $("#eventsGrid");
if (eventsGrid) {
  renderEvents();
  eventsGrid.addEventListener("click", async event => {
    const button = event.target.closest("[data-event-id]");
    if (!button) return;
    const events = await fetchEvents();
    const selected = events.find(item => String(item.id || item.title) === button.dataset.eventId);
    if (selected) openReservation(selected);
  });
}

const menuButton = $(".menu-button");
menuButton?.addEventListener("click", () => {
  const mobileMenu = $(".mobile-menu");
  $(".mobile-menu").classList.add("open");
  $(".mobile-menu").setAttribute("aria-hidden", "false");
  menuButton.setAttribute("aria-expanded", "true");
  $(".mobile-close")?.focus();
});
function closeMenu() {
  const mobileMenu = $(".mobile-menu");
  mobileMenu?.classList.remove("open");
  mobileMenu?.setAttribute("aria-hidden", "true");
  menuButton?.setAttribute("aria-expanded", "false");
  menuButton?.focus();
}
$(".mobile-close")?.addEventListener("click", closeMenu);
$$(".mobile-menu a").forEach(link => link.addEventListener("click", closeMenu));

$(".modal-close")?.addEventListener("click", closeReservation);
modal?.addEventListener("click", event => {
  if (event.target === modal) closeReservation();
});
modal?.addEventListener("cancel", event => {
  event.preventDefault();
  closeReservation();
});
modal?.addEventListener("keydown", event => {
  if (event.key !== "Tab") return;
  const focusable = $$('button:not([disabled]), a[href], input:not([disabled])', modal).filter(el => el.offsetParent !== null);
  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
});

$("#reservationForm")?.addEventListener("submit", event => {
  event.preventDefault();
  if (!validateForm(event.currentTarget)) return;
  const button = $(".submit-button");
  button.classList.add("loading");
  button.disabled = true;
  submitReservation(activeEvent, new FormData(event.currentTarget))
    .then(() => {
      button.classList.remove("loading");
      button.disabled = false;
      showSuccess(activeEvent);
    })
    .catch(error => {
      console.error(error);
      button.classList.remove("loading");
      button.disabled = false;
      alert("We could not save your reservation. Please try again.");
    });
});
