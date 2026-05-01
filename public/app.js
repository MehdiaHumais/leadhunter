/**
 * SaaS Main Entry Point (app.js)
 * Coordinates modular logic with defensive initialization.
 */

import * as API from './js/api.js';
import * as Utils from './js/utils.js';
import * as Auth from './js/auth.js';
import * as AutoMail from './js/automail.js';

// --- SHARED STATE ---
let totalLeads = 0;
let totalPhones = 0;
let allCountryCities = [];
let visibleCityOptions = [];
let selectedCityValues = new Set();
const stateCitiesCache = new Map();
let historyCategories = [];

let _uiUpdateQueued = false;
let _pendingEvents = [];
const MAX_EVENTS_IN_DOM = 15;

// --- ELEMENT REFERENCES (With safety checks) ---
const getEl = id => document.getElementById(id);
const initializeBtn = getEl("initializeBtn");
const runErrorMessageEl = getEl("runErrorMessage");
const countryEl = getEl("country");
const stateContainer = getEl("states");
const cityContainer = getEl("cities");
const selectAllStates = getEl("selectAllStates");
const selectAllCities = getEl("selectAllCities");
const citySearchEl = getEl("citySearch");
const eventsEl = getEl("events");
const liveLeadCountEl = getEl("liveLeadCount");
const livePhoneCountEl = getEl("livePhoneCount");
const nichesEl = getEl("niches");
const historyEl = getEl("history");
const queueStatusEl = getEl("queueStatus");

// --- INITIALIZATION ---
document.addEventListener('DOMContentLoaded', async () => {
    console.log("SaaS Dashboard Initializing...");
    
    // 1. Auth & Layout (Critical)
    try {
        await Auth.checkAuth({
            onAuthSuccess: (user) => {
                initializeDashboard(user);
            }
        });
    } catch (err) {
        console.error("Auth initialization failed:", err);
    }
});

async function initializeDashboard(user) {
    // 2. Data Loading (Concurrent)
    safeInit("Categories", loadCategories);
    safeInit("Countries", loadCountries);
    safeInit("History", loadHistory);
    safeInit("Queue", startQueuePolling);
    
    // 3. UI logic (Feature specific)
    safeInit("AutoMail", AutoMail.initAutoMailUI);
    safeInit("SocialToggles", setupSocialToggles);
    safeInit("ModalBindings", setupModalBindings);
    
    // Check for active jobs
    if (user.activeJobId) {
        attachToJob(user.activeJobId);
    }
}

function safeInit(name, fn) {
    try {
        fn();
    } catch (err) {
        console.warn(`Module initialization [${name}] failed, but dashboard remains active:`, err);
    }
}

// --- CORE SCRAPER UI LOGIC ---

async function loadCountries(user) {
    if (!countryEl) return;
    try {
        const metadata = await API.getMetadata();
        if (usageQuotaEl) {
            usageQuotaEl.innerText = `${user.usageCount} / ${user.usageLimit}`;
            const leadsLeft = user.usageLimit - user.usageCount;
            if (leadsLeft < 10) {
              usageQuotaEl.classList.add('text-red-600');
              usageQuotaEl.classList.remove('text-slate-900');
            } else {
              usageQuotaEl.classList.remove('text-red-600');
              usageQuotaEl.classList.add('text-slate-900');
            }
        }
        countryEl.innerHTML = metadata.countries.map(c => `<option value="${c}">${c}</option>`).join("");
        countryEl.onchange = () => loadLocationDetails(countryEl.value);
        if (countryEl.value) loadLocationDetails(countryEl.value);
    } catch (err) {
        console.error("Failed to load countries:", err);
    }
}

async function loadLocationDetails(country) {
    try {
        const details = await API.getLocationDetails(country);
        allCountryCities = details.cities || [];
        visibleCityOptions = [];
        selectedCityValues = new Set();
        if (citySearchEl) citySearchEl.value = "";
        Utils.renderCheckboxList(stateContainer, details.states || [], selectAllStates);
        refreshVisibleCities();
    } catch (err) {
        console.error("Failed to load location details:", err);
    }
}

async function refreshVisibleCities() {
    if (!countryEl) return;
    const country = countryEl.value;
    const states = Utils.selectedValues(stateContainer);
    const previouslySelected = new Set(selectedCityValues);

    if (!states.length) {
        visibleCityOptions = [...new Set(allCountryCities)].sort((a, b) => a.localeCompare(b));
        selectedCityValues = new Set([...previouslySelected].filter(city => visibleCityOptions.includes(city)));
        renderVisibleCities();
        return;
    }

    try {
        const cityLists = await Promise.all(states.map(state => API.getCitiesForState(country, state).catch(() => [])));
        visibleCityOptions = [...new Set(cityLists.flat())].sort((a, b) => a.localeCompare(b));
    } catch (err) {
        visibleCityOptions = [];
    }

    selectedCityValues = new Set([...previouslySelected].filter(city => visibleCityOptions.includes(city)));
    if (!visibleCityOptions.length) {
        visibleCityOptions = [...new Set(allCountryCities)].sort((a, b) => a.localeCompare(b));
        selectedCityValues = new Set([...previouslySelected].filter(city => visibleCityOptions.includes(city)));
    }
    renderVisibleCities();
}

function renderVisibleCities() {
    const query = citySearchEl?.value?.trim().toLowerCase() || "";
    const filtered = visibleCityOptions.filter(city => city.toLowerCase().includes(query));
    Utils.renderCheckboxList(cityContainer, filtered, selectAllCities, [...selectedCityValues]);
}

// Binding listeners to state/city containers
stateContainer?.addEventListener("change", () => refreshVisibleCities());
cityContainer?.addEventListener("change", (e) => {
    const cb = e.target;
    if (cb && cb.type === "checkbox") {
        if (cb.checked) selectedCityValues.add(cb.value);
        else selectedCityValues.delete(cb.value);
        const label = cb.closest("label");
        if (label) label.classList.toggle("is-selected", cb.checked);
        Utils.syncSelectAllState(cityContainer, selectAllCities);
    }
});
citySearchEl?.addEventListener("input", () => renderVisibleCities());

selectAllStates?.addEventListener("change", () => {
    const checked = selectAllStates.checked;
    stateContainer.querySelectorAll('input[type="checkbox"]').forEach(i => i.checked = checked);
    refreshVisibleCities();
});

selectAllCities?.addEventListener("change", () => {
    const checked = selectAllCities.checked;
    cityContainer.querySelectorAll('input[type="checkbox"]').forEach(i => {
        i.checked = checked;
        if (checked) selectedCityValues.add(i.value);
        else selectedCityValues.delete(i.value);
    });
    renderVisibleCities();
});

// --- CATEGORIES & HISTORY ---

async function loadCategories() {
  try {
    const categoriesData = await API.getCategories();
    const categories = categoriesData.categories || [];
    historyCategories = categories;
    const selectEl = document.getElementById("jobCategory");
    if (selectEl) {
      const currentVal = selectEl.value;
      selectEl.innerHTML = '<option value="">-- Select a Campaign --</option>' +
        categories.map(c => `<option value="${c.id}">${Utils.escapeHtml(c.name)}</option>`).join("");

      const exists = categories.find(c => c.id === currentVal);
      if (exists) selectEl.value = currentVal;
    }

    // Update the history filter dropdown
    const filterSelect = document.getElementById("historyCategoryFilter");
    if (filterSelect) {
      const currentVal = filterSelect.value;
      filterSelect.innerHTML = '<option value="all">All Campaigns</option>' +
        categories.map(c => `<option value="${c.id}">${Utils.escapeHtml(c.name)}</option>`).join("");
      const exists = categories.find(c => c.id === currentVal);
      filterSelect.value = exists ? currentVal : "all";
    }
  } catch (err) {
    console.error("Could not load categories", err);
  }
}

function getCategoryName(categoryId) {
  if (!categoryId) return "Uncategorized";
  const match = historyCategories.find((cat) => cat.id === categoryId);
  return match ? match.name : "Uncategorized";
}

function openCampaignWorkbench(type, id, mode = 'view') {
  const url = new URL('/campaign-workbench.html', window.location.origin);
  url.searchParams.set('type', type);
  url.searchParams.set('id', id);
  url.searchParams.set('mode', mode);
  window.location.href = url.toString();
}

window.openCampaignWorkbench = openCampaignWorkbench;

// Handle Add Category Button
const addCategoryBtn = document.getElementById("addCategoryBtn");
if (addCategoryBtn) {
  addCategoryBtn?.addEventListener("click", async (e) => {
    e.preventDefault();
    const name = prompt("Enter a name for the new campaign:");
    if (!name?.trim()) return;

    try {
      const res = await API.fetchJson("/api/categories", {
        method: "POST",
        body: JSON.stringify({ name: name.trim() })
      });

      const category = res.category;
      await loadCategories();

      // Select the newly created category
      const selectEl = document.getElementById("jobCategory");
      if (selectEl) selectEl.value = category.id;

    } catch (err) {
      alert("Error creating campaign: " + err.message);
      console.error(err);
    }
  });
}

const deleteCategoryBtn = document.getElementById("deleteCategoryBtn");
if (deleteCategoryBtn) {
  deleteCategoryBtn.addEventListener("click", async (e) => {
    e.preventDefault();
    const selectEl = document.getElementById("jobCategory");
    const categoryId = selectEl?.value;
    if (!categoryId) return alert("Please select a campaign to delete.");

    const categoryName = selectEl.options[selectEl.selectedIndex].text;
    if (!confirm(`Are you sure you want to delete the campaign category "${categoryName}"? Existing jobs in this category will NOT be deleted, but they will no longer be filtered by this name.`)) return;

    try {
      await API.fetchJson(`/api/categories/${categoryId}`, {
        method: "DELETE"
      });
      await loadCategories();
    } catch (err) {
      console.error(err);
      alert("Error deleting campaign. It may not exist.");
    }
  });
}

// Add event listener to the history category filter
const historyCategoryFilter = document.getElementById("historyCategoryFilter");
if (historyCategoryFilter) {
  historyCategoryFilter?.addEventListener("change", () => loadHistory());
}

async function loadHistory() {
    if (!historyEl) return;
    try {
        const history = await API.getHistory();
        renderHistory(history);
    } catch (err) {
        console.error("Failed to load history:", err);
    }
}

function renderHistory(jobs) {
    const container = getEl('history');
    if (!container) return;
    
    container.innerHTML = '';
    
    if (!jobs || jobs.length === 0) {
      container.innerHTML = `
        <div id="historyPlaceholder" class="flex flex-col items-center justify-center py-20 px-6 text-center border-2 border-dashed border-white/5 rounded-3xl group/empty hover:border-primary/20 transition-all">
            <div class="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center text-muted/30 mb-4 group-hover/empty:scale-110 group-hover/empty:text-primary/50 transition-all">
                <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                    <path d="M21 8V21H3V8"></path>
                    <path d="M1 3H23V8H1V3Z"></path>
                    <path d="M10 12H14"></path>
                </svg>
            </div>
            <h3 class="text-xs font-black uppercase tracking-[0.2em] text-muted/50 mb-2">Intelligence Archive Empty</h3>
            <p class="text-[10px] font-bold text-muted/30 max-w-[200px] leading-relaxed uppercase">Your past extractions will appear here once you complete a session.</p>
        </div>
      `;
      return;
    }

    jobs.forEach((job) => {
      const div = document.createElement("div");
      div.className = "ui-card bg-white border-slate-200 hover:border-blue-600 p-5 group/job animate-fadeIn";
      div.id = `job-${job.id}`;
      const date = new Date(job.createdAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
      const params = job.params || {};
      const categoryName = getCategoryName(params.category);
      const nicheText = Array.isArray(params.niches) ? params.niches.join(", ") : (params.niches || "System Process");

      let statusColor = "text-slate-500";
      let statusDot = "bg-slate-400";
      if (job.status === "running") { statusColor = "text-[#EF4444]"; statusDot = "hot"; }
      else if (job.status === "completed") { statusColor = "text-blue-600"; statusDot = "bg-blue-600"; }
      else if (job.status === "failed") { statusColor = "text-[#EF4444]"; statusDot = "bg-[#EF4444]"; }

      const isStoppable = job.status === "running";
      const isRestartable = job.status === "failed" || job.status === "stopped";
      const isDeletable = job.status !== "running";
      
      const stopButton = isStoppable ? `<button class="p-2 btn-outline-red hover:bg-[#EF4444] hover:text-white rounded-lg transition-all" onclick="stopJob('${job.id}')" title="Terminate Session"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><rect x="6" y="6" width="12" height="12"/></svg></button>` : "";
      const restartButton = isRestartable ? `<button class="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-all" onclick="restartJob('${job.id}')" title="Restart Engine"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg></button>` : "";
      const deleteButton = isDeletable ? `<button class="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all" onclick="deleteJob('${job.id}')" title="Purge Record"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg></button>` : "";
      const workbenchBtn = `<button onclick="openCampaignWorkbench('job', '${job.id}', 'view')" class="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-all" title="Launch Analytics"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4v-4Z"/></svg></button>`;

      let analyticsHtml = "";
      if (typeof job.totalEmailsSent !== 'undefined' && job.params.autoMailConfig && job.totalEmailsSent > 0) {
        analyticsHtml = `
        <div class="grid grid-cols-4 gap-2 mt-4 p-3 bg-slate-50 rounded-xl border border-slate-100">
           <div class="flex flex-col"><span class="text-[8px] font-black uppercase text-slate-400">Sent</span><span class="text-xs font-bold text-slate-900">${job.totalEmailsSent}</span></div>
           <div class="flex flex-col"><span class="text-[8px] font-black uppercase text-slate-400">Hits</span><span class="text-xs font-bold text-blue-600">${job.deliveredCount || 0}</span></div>
           <div class="flex flex-col"><span class="text-[8px] font-black uppercase text-slate-400">Open</span><span class="text-xs font-bold text-blue-600">${job.uniqueOpens || 0}</span></div>
           <div class="flex flex-col"><span class="text-[8px] font-black uppercase text-slate-400">Click</span><span class="text-xs font-bold text-blue-600">${job.uniqueClicks || 0}</span></div>
        </div>`;
      }

      div.innerHTML = `
        <div class="flex justify-between items-start gap-4">
            <div class="flex-1 min-w-0">
                <div class="flex items-center gap-2 mb-2">
                    <span class="relative flex h-2 w-2">
                        <span class="${statusDot} absolute inline-flex h-full w-full rounded-full opacity-75"></span>
                        <span class="${statusDot} relative inline-flex rounded-full h-2 w-2"></span>
                    </span>
                    <span class="text-[9px] font-black uppercase tracking-widest ${statusColor}">${job.status}</span>
                    <span class="text-[9px] font-bold text-muted uppercase tracking-tight opacity-50">• ${date}</span>
                </div>
                <h3 class="text-sm font-black text-main truncate tracking-tight mb-1" title="${Utils.escapeHtml(nicheText)}">${Utils.escapeHtml(nicheText)}</h3>
                <div class="flex items-center gap-2">
                    <span class="text-[10px] font-black text-primary uppercase tracking-widest bg-primary/5 px-2 py-0.5 rounded border border-primary/10">${Utils.escapeHtml(categoryName)}</span>
                    ${job.campaignName ? `<span class="text-[10px] font-black text-secondary uppercase tracking-widest bg-secondary/5 px-2 py-0.5 rounded border border-secondary/10">OUTREACH: ${Utils.escapeHtml(job.campaignName)}</span>` : ''}
                </div>
            </div>
            <div class="flex items-center gap-0.5 opacity-0 group-hover/job:opacity-100 transition-opacity">
                ${workbenchBtn}
                ${stopButton}
                ${restartButton}
                ${deleteButton}
            </div>
        </div>
        
        ${analyticsHtml}

        <div class="flex flex-wrap gap-2 mt-4" id="files-${job.id}">
            ${(job.files || []).filter(f => f.toLowerCase().endsWith('.csv') || f === "all_emails.txt" || f === "all_phones.txt").map(f => renderFileLink(job.id, f)).join('')}
        </div>
      `;
      container.appendChild(div);
    });
}

function renderFileLink(jobId, fileName) {
    let icon = "📊";
    let colorClass = "bg-primary/10 text-primary border-primary/20";
    let label = fileName;
    
    if (fileName === "all_emails.txt") { icon = "📧"; colorClass = "bg-success/10 text-success border-success/20"; }
    else if (fileName === "all_phones.txt") { icon = "📱"; colorClass = "bg-secondary/10 text-secondary border-secondary/20"; }
    
    return `
        <div class="flex items-center gap-2 pl-3 pr-2 py-1.5 rounded-xl border ${colorClass} group/file relative overflow-hidden transition-all hover:scale-105">
            <span class="text-xs">${icon}</span>
            <span class="text-[10px] font-black uppercase tracking-tight max-w-[80px] truncate" title="${fileName}">${label}</span>
            <div class="flex items-center gap-0.5 ml-2">
                <button onclick="openFilePreview('${jobId}', '${fileName}')" class="p-1 hover:bg-black/10 rounded-lg transition-all"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg></button>
                <a href="/api/jobs/${jobId}/files/${fileName}" target="_blank" class="p-1 hover:bg-black/10 rounded-lg transition-all"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg></a>
            </div>
        </div>
    `;
}

// Global window bindings for inline HTML handlers
window.stopJob = async (id) => {
    if (confirm("Stop this job?")) {
        await API.stopJob(id);
        loadHistory();
    }
};
window.deleteJob = async (id) => {
    if (confirm("Delete this job and all its files?")) {
        await API.deleteJob(id);
        loadHistory();
    }
};

// --- RUN SCRAPER ---

initializeBtn?.addEventListener("click", async () => {
    const niches = nichesEl?.value.split("\n").map(x => x.trim()).filter(Boolean);
    const states = Utils.selectedValues(stateContainer);
    const cities = [...selectedCityValues];
    const includeGoogleMaps = getEl("includeGoogleMaps")?.checked;
    const includeSocial = getEl("includeSocial")?.checked;
    const scrapeMode = (includeSocial && !includeGoogleMaps) ? 'emails' : 'both';
    
    if (!niches?.length) return alert("Please enter at least one niche.");
    if (!includeGoogleMaps && !includeSocial) return alert("Please select at least one data source.");

    const originalHtml = initializeBtn.innerHTML;
    initializeBtn.disabled = true;
    initializeBtn.innerHTML = `
        <svg class="animate-spin -ml-1 mr-3 h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
        </svg>
        Initializing...
    `;

    const autoMailConfig = AutoMail.getAutoMailPayload();
    const categoryId = document.getElementById("jobCategory")?.value || "";
    
    try {
        Utils.setStatus("Starting job...", "running");
        const res = await API.fetchJson("/api/jobs", {
            method: "POST",
            body: JSON.stringify({
                country: countryEl.value,
                cities,
                states,
                niches: niches.join("\n"),
                includeGoogleMaps,
                includeSocial,
                scrapeMode,
                category: categoryId,
                autoMailConfig
            })
        });
        attachToJob(res.jobId);
        loadHistory();
        
        // Wait a bit to show processing before switching UI
        setTimeout(() => {
            initializeBtn.innerHTML = originalHtml;
            initializeBtn.disabled = false;
        }, 3000);

    } catch (err) {
        alert(err.message);
        Utils.setStatus("Failed to start", "error");
        initializeBtn.innerHTML = originalHtml;
        initializeBtn.disabled = false;
    }
});

// --- REAL-TIME UPDATES (EventSource) ---

function attachToJob(jobId) {
    const sid = localStorage.getItem('session_id');
    const url = API.getFullUrl(`/api/jobs/${jobId}/events`);
    const finalUrl = sid ? `${url}${url.includes('?') ? '&' : '?'}sid=${sid}` : url;
    
    const stream = new EventSource(finalUrl);
    stream.onmessage = (e) => {
        const payload = JSON.parse(e.data);
        handleJobEvent(jobId, payload, stream);
    };
}

function handleJobEvent(jobId, payload, stream) {
    if (payload.type === 'usage-update') return; // Handled by auth or global
    
    if (payload.type === 'lead-saved' || payload.type === 'phone-saved') {
        if (liveLeadCountEl && payload.email) totalLeads++;
        if (livePhoneCountEl && payload.phone) totalPhones++;
        updateCounters();
    }

    _pendingEvents.push(payload);
    if (_pendingEvents.length > 50) _pendingEvents.shift();
    queueUiUpdate();

    if (payload.type?.includes('complete') || payload.type?.includes('failed') || payload.type?.includes('stopped')) {
        stream.close();
        loadHistory();
        Utils.setStatus(payload.message || "Finished", payload.type === 'job-failed' ? "error" : "idle");
    }
}

function updateCounters() {
    if (liveLeadCountEl) liveLeadCountEl.textContent = totalLeads + ' leads';
    if (livePhoneCountEl) livePhoneCountEl.textContent = totalPhones + ' phones';
}

function queueUiUpdate() {
    if (_uiUpdateQueued) return;
    _uiUpdateQueued = true;
    setTimeout(() => {
        _uiUpdateQueued = false;
        renderEvents(_pendingEvents);
    }, 300);
}

function renderEvents(events) {
    const container = getEl('events');
    if (!container) return;
    
    // Clear feed if this is the first real event
    if (events.length > 0 && container.querySelector('#feedPlaceholder')) {
      container.innerHTML = '';
      container.classList.add('feed-container-hot');
    }
    
    if (events.length === 0) {
       container.innerHTML = `
        <ul id="eventFeed" class="space-y-4 feed-container-hot">
            <li id="feedPlaceholder" class="py-12 flex flex-col items-center justify-center opacity-30 group-hover:opacity-50 transition-opacity">
                <div class="w-2 h-2 rounded-full bg-red-500 animate-pulse mb-3"></div>
                <span class="text-[9px] font-black uppercase tracking-[0.3em]">Standby for Extraction...</span>
            </li>
        </ul>
       `;
       container.classList.remove('feed-container-hot');
       return;
    }
    
    const fragment = document.createDocumentFragment();
    events.slice(-MAX_EVENTS_IN_DOM).reverse().forEach(ev => {
        const li = document.createElement("li");
        li.className = "flex items-start gap-3 py-2 opacity-0 animate-fadeIn";
        
        let bulletClass = "bullet-blue";
        if (ev.type?.includes('saved') || ev.type?.includes('found')) bulletClass = "bullet-green";
        else if (ev.type?.includes('error') || ev.type?.includes('failed')) bulletClass = "bullet-red";
        else if (ev.type?.includes('paused') || ev.type?.includes('warn')) bulletClass = "bullet-red";

        li.innerHTML = `
            <span class="feed-bullet ${bulletClass} mt-1.5"></span>
            <div class="flex flex-col">
                <span class="text-main font-bold uppercase tracking-tight leading-relaxed">${ev.message || ev.email || ev.phone || ""}</span>
                <span class="text-[8px] font-black text-muted/50 uppercase tracking-widest">${ev.type || 'SYSTEM'}</span>
            </div>
        `;
        fragment.appendChild(li);
    });
    container.appendChild(fragment);
}

// --- QUEUE POLLING ---

async function startQueuePolling() {
    if (!queueStatusEl) return;
    const updateQueueUI = (status) => {
        const count = status.active || 0;
        queueStatusEl.innerHTML = count > 0 
            ? `RUNNING: ${count} ACTIVE NODES` 
            : `SYSTEM STANDBY`;
    };

    setInterval(async () => {
        try {
            const status = await API.getQueueStatus();
            updateQueueUI(status);
        } catch (err) {
            queueStatusEl.innerHTML = `<span class="text-red-400 text-[10px]">Error fetching queue</span>`;
        }
    }, 5000);
}

// --- UI MISC ---

function setupSocialToggles() {
    const socialSiteSelection = getEl("socialSiteSelection");
    const includeSocialEl = getEl("includeSocial");
    if (includeSocialEl && socialSiteSelection) {
        includeSocialEl.onchange = () => {
            socialSiteSelection.style.display = includeSocialEl.checked ? "block" : "none";
        };
    }
}

function setupModalBindings() {
    const closeModalBtn = getEl("closeModalBtn");
    const modal = getEl("filePreviewModal");
    if (closeModalBtn && modal) {
        closeModalBtn.onclick = () => modal.style.display = 'none';
    }
}

// File Preview Logic (Module style)
window.openFilePreview = async (jobId, fileName) => {
    const modal = getEl("filePreviewModal");
    const contentEl = getEl("modalFileContent");
    const downloadBtn = getEl("modalDownloadBtn");
    if (!modal || !contentEl) return;
    
    modal.style.display = 'flex';
    contentEl.innerHTML = '<div style="padding:20px; color:var(--text-muted);">Loading...</div>';
    if (downloadBtn) {
        downloadBtn.href = `/api/jobs/${jobId}/files/${fileName}`;
        downloadBtn.setAttribute('download', fileName);
    }
    
    try {
        const res = await fetch(API.getFullUrl(`/api/jobs/${jobId}/files/${fileName}`));
        if (!res.ok) throw new Error("Failed to load file");
        const text = await res.text();
        
        if (fileName.toLowerCase().endsWith('.csv')) {
            const lines = text.split('\n').filter(l => l.trim());
            if (lines.length === 0) {
                contentEl.innerHTML = '<div style="padding:20px; color:var(--text-muted);">File is empty.</div>';
            } else {
                const table = document.createElement('table');
                table.className = 'csv-table';
                table.style.width = '100%';
                table.style.borderCollapse = 'collapse';
                table.style.fontSize = '12px';
                
                lines.forEach((line, idx) => {
                    const tr = document.createElement('tr');
                    tr.style.borderBottom = '1px solid var(--border-color)';
                    const cols = line.split(',');
                    cols.forEach(col => {
                        const cell = document.createElement(idx === 0 ? 'th' : 'td');
                        cell.style.padding = '8px';
                        cell.style.textAlign = 'left';
                        cell.textContent = col.trim();
                        tr.appendChild(cell);
                    });
                    table.appendChild(tr);
                });
                const wrapper = document.createElement('div');
                wrapper.className = 'csv-table-wrapper';
                wrapper.appendChild(table);
                contentEl.innerHTML = '';
                contentEl.appendChild(wrapper);
            }
        } else {
            // Render as raw text in a pre tag
            const pre = document.createElement('pre');
            pre.style.margin = '0';
            pre.style.padding = '24px';
            pre.style.whiteSpace = 'pre-wrap';
            pre.style.wordBreak = 'break-all';
            pre.style.fontFamily = 'monospace';
            pre.style.fontSize = '13px';
            pre.style.color = 'var(--text-primary)';
            pre.textContent = text;
            contentEl.innerHTML = '';
            contentEl.appendChild(pre);
        }
    } catch (err) {
        contentEl.innerHTML = `<div style="padding:20px; color:var(--red);">Error loading file: ${err.message}</div>`;
    }
};



export { API, Utils, Auth, AutoMail };
