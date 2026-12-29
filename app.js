"use strict";

const STORAGE_KEY = "applyly-applications-v1";
const STATUSES = ["Saved", "Applied", "Interview", "Offer", "Rejected"];
const STATUS_CLASSES = {
  Saved: "saved",
  Applied: "applied",
  Interview: "interview",
  Offer: "offer",
  Rejected: "rejected"
};
const LOGO_PALETTES = [
  ["#f1edff", "#725bd0"], ["#eaf5ff", "#4282b8"], ["#fff0e8", "#c57648"],
  ["#e8f7ef", "#458963"], ["#fff4dd", "#b58a33"], ["#fcecf2", "#b45576"]
];

const elements = {
  list: document.querySelector("#applications-list"),
  dialog: document.querySelector("#job-dialog"),
  form: document.querySelector("#job-form"),
  search: document.querySelector("#search-input"),
  filter: document.querySelector("#status-filter"),
  empty: document.querySelector("#empty-state"),
  emptyTitle: document.querySelector("#empty-title"),
  emptyCopy: document.querySelector("#empty-copy"),
  results: document.querySelector("#results-label"),
  toast: document.querySelector("#toast"),
  formError: document.querySelector("#form-error"),
  roleInsights: document.querySelector("#role-insights-list"),
  mapJobSelect: document.querySelector("#map-job-select"),
  mapShowButton: document.querySelector("#show-map"),
  mapFrame: document.querySelector("#map-frame"),
  mapOpenLink: document.querySelector("#map-open-link")
};

let jobs = loadJobs();
let toastTimeout;
let mappedJobId = null;

function isValidJob(job) {
  return job && typeof job.id === "string" &&
    typeof job.company === "string" && job.company.trim() &&
    typeof job.role === "string" && job.role.trim() &&
    STATUSES.includes(job.status);
}

function loadJobs() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === null) return [];
    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed)) throw new Error("Stored applications are not a list.");
    return parsed.filter(isValidJob).map((job) => ({
      id: job.id,
      company: job.company.trim(),
      role: job.role.trim(),
      status: job.status,
      dateApplied: typeof job.dateApplied === "string" ? job.dateApplied : "",
      followUp: typeof job.followUp === "string" ? job.followUp : "",
      url: typeof job.url === "string" ? job.url : "",
      location: typeof job.location === "string" ? job.location : "",
      contact: typeof job.contact === "string" ? job.contact : "",
      notes: typeof job.notes === "string" ? job.notes : "",
      createdAt: typeof job.createdAt === "string" ? job.createdAt : new Date().toISOString()
    }));
  } catch (error) {
    console.error("Could not load saved applications.", error);
    window.setTimeout(() => showToast("Saved applications could not be loaded."), 0);
    return [];
  }
}

function persistJobs() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(jobs));
    return true;
  } catch (error) {
    console.error("Could not save applications.", error);
    showToast("Your changes could not be saved in this browser.");
    return false;
  }
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function formatDate(value) {
  if (!value) return "Not set";
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return "Not set";
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(date);
}

function getLocalDateInputValue(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatFollowUp(value) {
  if (!value) return '<div class="follow-up"><strong>Not set</strong><span>Set a reminder</span></div>';
  const due = new Date(`${value}T23:59:59`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const overdue = due < today;
  return `<div class="follow-up${overdue ? " overdue" : ""}"><strong>${overdue ? "Overdue · " : ""}${escapeHtml(formatDate(value))}</strong><span>${overdue ? "Follow up when ready" : "Follow-up reminder"}</span></div>`;
}

function getVisibleJobs() {
  const query = elements.search.value.trim().toLocaleLowerCase();
  const status = elements.filter.value;
  return [...jobs]
    .filter((job) => status === "all" || job.status === status)
    .filter((job) => !query || `${job.company} ${job.role} ${job.contact}`.toLocaleLowerCase().includes(query))
    .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
}

function makeJobRow(job, index) {
  const safeCompany = escapeHtml(job.company);
  const safeRole = escapeHtml(job.role);
  const safeStatus = escapeHtml(job.status);
  const palette = LOGO_PALETTES[index % LOGO_PALETTES.length];
  const companyInitial = escapeHtml(Array.from(job.company.trim())[0]?.toLocaleUpperCase() || "?");
  const badgeClass = STATUS_CLASSES[job.status];
  const companyMarkup = job.url
    ? `<a class="company-details company-link" href="${escapeHtml(job.url)}" target="_blank" rel="noopener noreferrer"><strong>${safeCompany}</strong><span>${safeRole}</span></a>`
    : `<div class="company-details"><strong>${safeCompany}</strong><span>${safeRole}</span></div>`;
  return `<tr>
    <td><div class="company-cell"><div class="company-logo" style="background:${palette[0]};color:${palette[1]}" aria-hidden="true">${companyInitial}</div>${companyMarkup}</div></td>
    <td>${escapeHtml(formatDate(job.dateApplied))}</td>
    <td><span class="status-badge badge-${badgeClass}">${safeStatus}</span></td>
    <td>${formatFollowUp(job.followUp)}</td>
    <td><div class="row-actions">
      <button class="icon-button edit-job" type="button" data-id="${escapeHtml(job.id)}" aria-label="Edit ${safeRole} at ${safeCompany}" title="Edit application">✎</button>
      <button class="icon-button delete-job" type="button" data-id="${escapeHtml(job.id)}" aria-label="Delete ${safeRole} at ${safeCompany}" title="Delete application">×</button>
    </div></td>
  </tr>`;
}

function renderPipeline() {
  const pipeline = document.querySelector("#pipeline-stages");
  pipeline.innerHTML = STATUSES.map((status) => {
    const slug = STATUS_CLASSES[status];
    const count = jobs.filter((job) => job.status === status).length;
    return `<button class="pipeline-stage" type="button" data-filter-status="${status}" aria-label="Show ${status.toLocaleLowerCase()} applications, ${count} total"><span class="stage-dot stage-${slug}"></span><span class="stage-copy"><span class="stage-name">${status}</span><span class="stage-count">${count}</span></span></button>`;
  }).join("");
}

function renderStats() {
  const pending = jobs.filter((job) => job.status === "Applied").length;
  const interviews = jobs.filter((job) => job.status === "Interview").length;
  const offers = jobs.filter((job) => job.status === "Offer").length;
  document.querySelector("#stat-total").textContent = jobs.length;
  document.querySelector("#stat-pending").textContent = pending;
  document.querySelector("#stat-interviews").textContent = interviews;
  document.querySelector("#stat-offers").textContent = offers;
  document.querySelector("#nav-count").textContent = jobs.length;
}

function renderRoleInsights() {
  const groupedRoles = new Map();
  jobs.forEach((job) => {
    const key = job.role.trim().replace(/\s+/g, " ").toLocaleLowerCase();
    const role = groupedRoles.get(key) || {
      title: job.role.trim().replace(/\s+/g, " "),
      total: 0,
      submitted: 0,
      interviews: 0,
      offers: 0
    };
    role.total += 1;
    if (job.status !== "Saved") role.submitted += 1;
    if (job.status === "Interview" || job.status === "Offer") role.interviews += 1;
    if (job.status === "Offer") role.offers += 1;
    groupedRoles.set(key, role);
  });

  const roles = [...groupedRoles.values()]
    .sort((a, b) => b.submitted - a.submitted || b.total - a.total || a.title.localeCompare(b.title))
    .slice(0, 6);
  if (roles.length === 0) {
    elements.roleInsights.innerHTML = '<div class="insights-empty"><p>Add applications to compare interview and offer progress by role.</p><button class="button button-secondary" id="role-empty-add" type="button">Add an application <span>→</span></button></div>';
    return;
  }

  const maxSubmitted = Math.max(1, ...roles.map((role) => role.submitted));
  elements.roleInsights.innerHTML = roles.map((role) => {
    const interviewRate = role.submitted ? Math.round((role.interviews / role.submitted) * 100) : null;
    const barWidth = role.submitted ? Math.max(5, Math.round((role.submitted / maxSubmitted) * 100)) : 0;
    return `<article class="role-insight-row">
      <button class="role-insight-button" type="button" data-role-filter="${escapeHtml(role.title)}" aria-label="Filter applications for ${escapeHtml(role.title)}">
        <span class="role-insight-top"><strong title="${escapeHtml(role.title)}">${escapeHtml(role.title)}</strong><span>${interviewRate === null ? "No submissions" : `${interviewRate}% interview rate`}</span></span>
        <span class="role-progress" aria-hidden="true"><span style="width:${barWidth}%"></span></span>
        <span class="role-insight-metrics"><span>${role.submitted} submitted</span><span>${role.interviews} interviews</span><span>${role.offers} offers</span></span>
      </button>
    </article>`;
  }).join("");
}

function renderMap() {
  const locatedJobs = [...jobs]
    .filter((job) => job.location.trim())
    .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
  const previousSelection = elements.mapJobSelect.value;
  elements.mapJobSelect.innerHTML = locatedJobs.length
    ? locatedJobs.map((job) => `<option value="${escapeHtml(job.id)}">${escapeHtml(job.company)} · ${escapeHtml(job.role)} — ${escapeHtml(job.location)}</option>`).join("")
    : '<option value="">No job locations saved</option>';
  elements.mapJobSelect.disabled = locatedJobs.length === 0;
  elements.mapShowButton.disabled = locatedJobs.length === 0;
  if (locatedJobs.some((job) => job.id === previousSelection)) {
    elements.mapJobSelect.value = previousSelection;
  }

  const mappedJob = locatedJobs.find((job) => job.id === mappedJobId);
  if (!mappedJob) {
    mappedJobId = null;
    elements.mapFrame.innerHTML = `<div class="map-placeholder"><span class="map-placeholder-icon" aria-hidden="true">⌖</span><strong>${locatedJobs.length ? "Choose an application to see its location" : "Add a job location to get started"}</strong><span>${locatedJobs.length ? "Select a saved job, then show its office on the map." : "Saved office locations will appear on the map here."}</span></div>`;
    delete elements.mapFrame.dataset.jobId;
    delete elements.mapFrame.dataset.location;
    elements.mapOpenLink.hidden = true;
    elements.mapOpenLink.removeAttribute("href");
    return;
  }

  if (elements.mapFrame.dataset.jobId === mappedJob.id && elements.mapFrame.dataset.location === mappedJob.location) return;
  const embedUrl = `https://maps.google.com/maps?q=${encodeURIComponent(mappedJob.location)}&output=embed`;
  const searchUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mappedJob.location)}`;
  elements.mapFrame.innerHTML = `<iframe title="Map showing ${escapeHtml(mappedJob.location)}" src="${escapeHtml(embedUrl)}" loading="lazy" referrerpolicy="no-referrer" allowfullscreen></iframe>`;
  elements.mapFrame.dataset.jobId = mappedJob.id;
  elements.mapFrame.dataset.location = mappedJob.location;
  elements.mapOpenLink.href = searchUrl;
  elements.mapOpenLink.hidden = false;
}

function render() {
  const visibleJobs = getVisibleJobs();
  elements.list.innerHTML = visibleJobs.map(makeJobRow).join("");
  renderStats();
  renderPipeline();
  renderRoleInsights();
  renderMap();
  const isEmpty = visibleJobs.length === 0;
  elements.empty.hidden = !isEmpty;
  elements.list.closest("table").hidden = isEmpty;
  if (isEmpty && jobs.length > 0) {
    elements.emptyTitle.textContent = "No applications match that search.";
    elements.emptyCopy.textContent = "Try another company, role, or status filter.";
    document.querySelector("#empty-add").hidden = true;
  } else {
    elements.emptyTitle.textContent = "Your next chapter starts here.";
    elements.emptyCopy.textContent = "Add your first application and keep your job search moving.";
    document.querySelector("#empty-add").hidden = false;
  }
  elements.results.textContent = `${visibleJobs.length} of ${jobs.length} ${jobs.length === 1 ? "application" : "applications"}`;
  document.querySelectorAll(".stat-card-action, .pipeline-stage").forEach((button) => {
    const roleSearch = elements.search.value.trim();
    const isActive = button.dataset.filterStatus === elements.filter.value &&
      (button.classList.contains("pipeline-stage") || !roleSearch);
    button.setAttribute("aria-pressed", String(isActive));
  });
}

function setActiveNavigation(target) {
  document.querySelectorAll(".nav-link").forEach((link) => {
    const active = link.getAttribute("href") === target;
    link.classList.toggle("active", active);
    if (active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
}

function showApplications(status = "all", query = "") {
  elements.filter.value = status;
  elements.search.value = query;
  render();
  setActiveNavigation("#applications");
  document.querySelector("#applications").scrollIntoView({ behavior: "smooth", block: "start" });
}

function setFormValue(selector, value) {
  document.querySelector(selector).value = value || "";
}

function openDialog(job) {
  elements.form.reset();
  elements.formError.hidden = true;
  elements.formError.textContent = "";
  document.querySelector("#job-id").value = job?.id || "";
  document.querySelector("#dialog-title").textContent = job ? "Edit application" : "Add an application";
  document.querySelector("#save-job").innerHTML = job ? "Save changes <span>→</span>" : "Save application <span>→</span>";
  if (job) {
    setFormValue("#company-input", job.company);
    setFormValue("#role-input", job.role);
    setFormValue("#job-status", job.status);
    setFormValue("#date-input", job.dateApplied);
    setFormValue("#follow-up-input", job.followUp);
    setFormValue("#url-input", job.url);
    setFormValue("#location-input", job.location);
    setFormValue("#contact-input", job.contact);
    setFormValue("#notes-input", job.notes);
  } else {
    setFormValue("#job-status", "Applied");
    setFormValue("#date-input", getLocalDateInputValue());
  }
  elements.dialog.showModal();
  window.setTimeout(() => document.querySelector("#company-input").focus(), 0);
}

function showToast(message) {
  window.clearTimeout(toastTimeout);
  elements.toast.textContent = message;
  elements.toast.classList.add("visible");
  toastTimeout = window.setTimeout(() => elements.toast.classList.remove("visible"), 2800);
}

function cleanUrl(value) {
  const trimmed = value.trim();
  if (!trimmed) return "";
  const parsed = new URL(trimmed);
  if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("Use a valid http or https job posting URL.");
  return parsed.href;
}

document.querySelectorAll("#add-job-top, #add-job-inline, #empty-add").forEach((button) => {
  button.addEventListener("click", () => openDialog());
});
document.querySelectorAll(".close-dialog").forEach((button) => {
  button.addEventListener("click", () => elements.dialog.close());
});
elements.dialog.addEventListener("click", (event) => {
  if (event.target === elements.dialog) elements.dialog.close();
});
elements.form.addEventListener("submit", (event) => {
  event.preventDefault();
  elements.formError.hidden = true;
  const company = document.querySelector("#company-input").value.trim();
  const role = document.querySelector("#role-input").value.trim();
  if (!company || !role) {
    elements.formError.textContent = "Company name and role title are required.";
    elements.formError.hidden = false;
    return;
  }
  let url;
  try {
    url = cleanUrl(document.querySelector("#url-input").value);
  } catch (error) {
    elements.formError.textContent = error.message;
    elements.formError.hidden = false;
    return;
  }

  const id = document.querySelector("#job-id").value;
  const existing = jobs.find((job) => job.id === id);
  const job = {
    id: existing?.id || (window.crypto?.randomUUID ? window.crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`),
    company,
    role,
    status: document.querySelector("#job-status").value,
    dateApplied: document.querySelector("#date-input").value,
    followUp: document.querySelector("#follow-up-input").value,
    url,
    location: document.querySelector("#location-input").value.trim(),
    contact: document.querySelector("#contact-input").value.trim(),
    notes: document.querySelector("#notes-input").value.trim(),
    createdAt: existing?.createdAt || new Date().toISOString()
  };
  const previous = jobs;
  jobs = existing ? jobs.map((item) => item.id === id ? job : item) : [job, ...jobs];
  if (!persistJobs()) {
    jobs = previous;
    return;
  }
  elements.dialog.close();
  render();
  showToast(existing ? "Application updated." : "Application added. You’ve got this!");
});

elements.list.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-id]");
  if (!button) return;
  const job = jobs.find((item) => item.id === button.dataset.id);
  if (!job) return;
  if (button.classList.contains("edit-job")) {
    openDialog(job);
    return;
  }
  if (button.classList.contains("delete-job")) {
    if (!window.confirm(`Delete the ${job.role} application at ${job.company}? This cannot be undone.`)) return;
    const previous = jobs;
    jobs = jobs.filter((item) => item.id !== job.id);
    if (!persistJobs()) {
      jobs = previous;
      return;
    }
    render();
    showToast("Application removed.");
  }
});

elements.search.addEventListener("input", render);
elements.filter.addEventListener("change", render);
document.querySelectorAll(".stat-card-action").forEach((button) => {
  button.addEventListener("click", () => showApplications(button.dataset.filterStatus));
});
document.querySelector("#pipeline-stages").addEventListener("click", (event) => {
  const stageButton = event.target.closest(".pipeline-stage");
  if (stageButton) showApplications(stageButton.dataset.filterStatus);
});
elements.roleInsights.addEventListener("click", (event) => {
  if (event.target.closest("#role-empty-add")) {
    openDialog();
    return;
  }
  const roleButton = event.target.closest(".role-insight-button");
  if (roleButton) showApplications("all", roleButton.dataset.roleFilter);
});
document.querySelector("#show-all-applications").addEventListener("click", () => showApplications());
document.querySelectorAll(".nav-link").forEach((link) => {
  link.addEventListener("click", () => setActiveNavigation(link.getAttribute("href")));
});
document.querySelector(".brand").addEventListener("click", () => setActiveNavigation("#overview"));
window.addEventListener("hashchange", () => {
  setActiveNavigation(window.location.hash === "#applications" ? "#applications" : "#overview");
});
elements.mapShowButton.addEventListener("click", () => {
  mappedJobId = elements.mapJobSelect.value;
  renderMap();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "/" && !elements.dialog.open && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) {
    event.preventDefault();
    elements.search.focus();
  }
});
setActiveNavigation(window.location.hash === "#applications" ? "#applications" : "#overview");
document.querySelector("#today-label").textContent = new Intl.DateTimeFormat(undefined, {
  weekday: "short", month: "short", day: "numeric"
}).format(new Date());

render();
