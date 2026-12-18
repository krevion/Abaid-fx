const loginForm = document.querySelector("#loginForm");
const loginSection = document.querySelector("#adminLogin");
const dashboard = document.querySelector("#adminDashboard");
const reservationsKey = "abaidfx_reservations";
const customEventsKey = "abaidfx_custom_events";
let authToken = sessionStorage.getItem("abaidfx_admin_token") || "";

function getReservations() {
  return JSON.parse(localStorage.getItem(reservationsKey) || "[]");
}

function getCustomEvents() {
  return JSON.parse(localStorage.getItem(customEventsKey) || "[]");
}

function authenticate() {
  loginSection.classList.add("hidden");
  dashboard.classList.add("authenticated");
  renderDashboard();
}

loginForm.addEventListener("submit", async event => {
  event.preventDefault();
  const password = document.querySelector("#adminPassword").value;
  try {
    const response = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password })
    });
    if (!response.ok) throw new Error("Incorrect password.");
    const data = await response.json();
    authToken = data.token;
    sessionStorage.setItem("abaidfx_admin_token", authToken);
    document.querySelector("#loginError").textContent = "";
    authenticate();
  } catch (error) {
    document.querySelector("#loginError").textContent = error.message;
  }
});

if (authToken) authenticate();

document.querySelector("#logoutButton").addEventListener("click", () => {
  sessionStorage.removeItem("abaidfx_admin_token");
  authToken = "";
  dashboard.classList.remove("authenticated");
  loginSection.classList.remove("hidden");
  document.querySelector("#adminPassword").value = "";
});

document.querySelector("#eventForm").addEventListener("submit", async event => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const customEvent = {
    id: `event-${Date.now()}`,
    title: form.get("title").trim(),
    category: form.get("category").trim(),
    date: form.get("date"),
    time: form.get("time").trim(),
    location: form.get("location").trim(),
    seats_taken: 0,
    capacity: Number(form.get("capacity")),
    image_url: form.get("image_url").trim()
  };
  try {
    const response = await fetch("/api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${authToken}` },
      body: JSON.stringify(customEvent)
    });
    if (!response.ok) throw new Error("Could not publish event.");
    event.currentTarget.reset();
    event.currentTarget.querySelector("#eventCapacity").value = "50";
    await renderDashboard();
  } catch (error) {
    alert(error.message);
  }
});

async function renderDashboard() {
  let reservations = [];
  let events = [];
  try {
    const [reservationResponse, eventResponse] = await Promise.all([
      fetch("/api/reservations", { headers: { Authorization: `Bearer ${authToken}` } }),
      fetch("/api/events")
    ]);
    if (reservationResponse.ok) reservations = await reservationResponse.json();
    if (eventResponse.ok) events = await eventResponse.json();
  } catch (error) {
    console.error(error);
  }
  document.querySelector("#metricEvents").textContent = String(events.length);
  document.querySelector("#metricReservations").textContent = String(reservations.length);
  document.querySelector("#metricSeats").textContent = String(reservations.length);
  const table = document.querySelector("#reservationTable");
  if (!reservations.length) {
    table.innerHTML = `<div class="admin-empty">No reservations yet. New reservations will appear here.</div>`;
    return;
  }
  table.innerHTML = `<table class="reservation-table"><thead><tr><th>Guest</th><th>Event</th><th>Email</th><th>Phone</th><th>Reserved</th></tr></thead><tbody>${reservations.map(row => `<tr><td>${escapeHtml(row.name)}</td><td>${escapeHtml(row.eventTitle)}</td><td>${escapeHtml(row.email)}</td><td>${escapeHtml(row.phone)}</td><td>${new Date(row.createdAt).toLocaleString("en-KE", { timeZone: "Africa/Nairobi" })}</td></tr>`).join("")}</tbody></table>`;
}

function escapeHtml(value) {
  return String(value || "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[char]);
}

document.querySelector("#refreshReservations").addEventListener("click", renderDashboard);
document.querySelector("#exportCsv").addEventListener("click", () => {
  const reservations = getReservations();
  const rows = [["Guest", "Event", "Email", "Phone", "Reserved"], ...reservations.map(row => [row.name, row.eventTitle, row.email, row.phone, row.createdAt])];
  const csv = rows.map(row => row.map(value => `"${String(value || "").replace(/"/g, '""')}"`).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "abaid-fx-reservations.csv";
  link.click();
  URL.revokeObjectURL(url);
});
