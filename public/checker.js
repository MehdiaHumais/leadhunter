import * as Auth from './js/auth.js';
import * as API from './js/api.js';

const templateInput = document.getElementById("templateInput");
const testEmailInput = document.getElementById("testEmail");
const subjectInput = document.getElementById("subject");
const checkTemplateBtn = document.getElementById("checkTemplate");
const resultPanel = document.getElementById("resultPanel");
const checkResultText = document.getElementById("checkResultText");
const spamScoreText = document.getElementById("spamScoreText");
const findingsList = document.getElementById("findingsList");
const livePreviewHub = document.getElementById("livePreviewHub");

// --- LIVE PREVIEW LOGIC ---
templateInput.addEventListener("input", () => {
    const html = templateInput.value.trim();
    if (html) {
        livePreviewHub.innerHTML = html;
        livePreviewHub.classList.remove('opacity-20');
    } else {
        livePreviewHub.innerHTML = `
            <div class="flex flex-col items-center justify-center h-full text-slate-400 opacity-20 text-center p-12">
               <svg width="80" height="80" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M21 12H3"/><path d="M12 3v18"/></svg>
               <p class="mt-6 text-[11px] font-black uppercase tracking-[0.4em]">Rendering Hub Idle</p>
            </div>
        `;
    }
});

async function fetchJson(url, options) {
  const response = await fetch(API.getFullUrl(url), options);
  if (response.status === 401 && !url.includes("/api/me")) {
    window.location.href = "/login.html";
    return;
  }
  if (!response.ok) {
    let message = `${response.status} ${response.statusText}`;
    try {
      const data = await response.json();
      if (data?.error) message = data.error;
    } catch { }
    throw new Error(message);
  }
  const data = await response.json();
  return data;
}

checkTemplateBtn.addEventListener("click", async () => {
  const html = templateInput.value.trim();
  const testEmail = testEmailInput.value.trim();
  const subject = subjectInput.value.trim();

  if (!html) {
    alert("Please enter an HTML template.");
    return;
  }

  checkTemplateBtn.disabled = true;
  checkTemplateBtn.innerHTML = `
    <div class="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
    Analyzing Telemetry...
  `;
  resultPanel.classList.add("hidden");

  try {
    const response = await fetchJson("/api/check-template", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ html, testEmail, subject })
    });

    resultPanel.classList.remove("hidden");
    checkResultText.textContent = response.status;
    
    // Update status colors
    const statusBadge = document.getElementById("checkResultBadge");
    if (response.passed) {
        checkResultText.className = "text-[10px] font-black uppercase tracking-widest text-blue-600";
        statusBadge.className = "px-4 py-2 rounded-xl bg-blue-600/10 border border-blue-600/20 flex flex-col items-center";
    } else {
        checkResultText.className = "text-[10px] font-black uppercase tracking-widest text-red-600";
        statusBadge.className = "px-4 py-2 rounded-xl bg-red-600/10 border border-red-600/20 flex flex-col items-center";
    }

    spamScoreText.textContent = response.spamScore;
    const spamBadge = document.getElementById("spamScoreBadge");
    if (response.spamScore < 3) {
        spamScoreText.className = "text-[10px] font-black uppercase tracking-widest text-blue-600";
        spamBadge.className = "px-4 py-2 rounded-xl bg-blue-600/10 border border-blue-600/20 flex flex-col items-center";
    } else {
        spamScoreText.className = "text-[10px] font-black uppercase tracking-widest text-amber-600";
        spamBadge.className = "px-4 py-2 rounded-xl bg-amber-600/10 border border-amber-600/20 flex flex-col items-center";
    }

    findingsList.innerHTML = "";
    
    // Webhook Status
    if (response.webhookStatus) {
      const li = document.createElement("li");
      li.className = "p-3 rounded-xl bg-white/5 border border-white/5 flex items-center gap-3";
      const isError = response.webhookStatus.toLowerCase().includes("error") ||
        response.webhookStatus.toLowerCase().includes("failed");

      li.innerHTML = `
        <div class="w-2 h-2 rounded-full ${isError ? 'bg-error' : 'bg-success'}"></div>
        <span class="text-[10px] font-bold text-main uppercase">Delivery: ${response.webhookStatus}</span>
      `;
      findingsList.appendChild(li);
    }

    if (response.findings.length === 0) {
      const li = document.createElement("li");
      li.className = "p-3 rounded-xl bg-blue-600/10 border border-blue-600/10 flex items-center gap-3";
      li.innerHTML = `
        <div class="w-2 h-2 rounded-full bg-blue-600"></div>
        <span class="text-[10px] font-bold text-blue-600 uppercase">No critical vulnerabilities detected.</span>
      `;
      findingsList.appendChild(li);
    } else {
      response.findings.forEach(finding => {
        const li = document.createElement("li");
        li.className = "p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] flex items-center gap-3";
        li.innerHTML = `
            <div class="flex items-center justify-center w-5 h-5 rounded-full bg-[#EF4444] text-white">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
            </div>
            <span class="text-[10px] font-bold text-[#991B1B] uppercase tracking-tight">${finding}</span>
        `;
        findingsList.appendChild(li);
      });
      // Set results header to alert red if findings exist
      checkResultText.innerText = "WARNING";
      checkResultText.className = "text-[10px] font-black uppercase tracking-widest text-[#EF4444]";
    }

    // Polling for n8n
    if (response.requestId && testEmail) {
      const pollLi = document.createElement("li");
      pollLi.id = "n8n-waiting";
      pollLi.className = "p-3 rounded-xl bg-primary/5 border border-primary/20 flex items-center gap-3 animate-pulse";
      pollLi.innerHTML = `
        <div class="w-2 h-2 rounded-full bg-primary animate-ping"></div>
        <span class="text-[10px] font-bold text-primary uppercase">Synchronizing with external nodes...</span>
      `;
      findingsList.insertBefore(pollLi, findingsList.firstChild);
      pollCallback(response.requestId);
    }

  } catch (error) {
    alert("Diagnostic failed: " + error.message);
  } finally {
    checkTemplateBtn.disabled = false;
    checkTemplateBtn.innerHTML = `
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3">
            <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
            <polyline points="22 4 12 14.01 9 11.01"></polyline>
        </svg>
        Execute Diagnostic Check
    `;
  }
});

async function pollCallback(requestId) {
  const maxAttempts = 30;
  let attempts = 0;

  const interval = setInterval(async () => {
    attempts++;
    if (attempts > maxAttempts) {
      clearInterval(interval);
      const waitingEl = document.getElementById("n8n-waiting");
      if (waitingEl) {
        waitingEl.className = "p-3 rounded-xl bg-error/10 border border-error/20 flex items-center gap-3";
        waitingEl.innerHTML = `
            <div class="w-2 h-2 rounded-full bg-error"></div>
            <span class="text-[10px] font-bold text-error uppercase">Node timeout: No callback received</span>
        `;
      }
      return;
    }

    try {
      const response = await fetch(API.getFullUrl(`/api/checker/status/${requestId}`));
      if (response.ok) {
        const data = await response.json();
        clearInterval(interval);

        const waitingEl = document.getElementById("n8n-waiting");
        if (waitingEl) {
            const isError = data.message?.toLowerCase().includes("error") || data.message?.toLowerCase().includes("failed");
            waitingEl.className = `p-4 rounded-xl ${isError ? 'bg-error/10 border-error/20' : 'bg-primary/10 border-primary/20'} animate-none flex flex-col items-start gap-2`;
            waitingEl.innerHTML = `
                <div class="flex items-center gap-2">
                    <div class="w-2 h-2 rounded-full ${isError ? 'bg-error' : 'bg-primary'}"></div>
                    <span class="text-[10px] font-black uppercase tracking-widest ${isError ? 'text-error' : 'text-primary'}">Node Signal Received</span>
                </div>
                <p class="text-[11px] font-bold text-main uppercase">${data.message}</p>
                ${data.details ? `<p class="text-[9px] text-muted font-bold uppercase mt-1">${data.details}</p>` : ''}
            `;
        }
      }
    } catch (e) {
      console.error("Polling error:", e);
    }
  }, 2000);
}

Auth.checkAuth({
    onAuthSuccess: (user) => {
        const userInitial = document.getElementById('userInitial');
        const userInfo = document.getElementById('userInfo');
        if (userInitial) userInitial.textContent = (user.username || 'U').charAt(0).toUpperCase();
        if (userInfo) userInfo.textContent = user.username || 'User';
        
        if (window.populateProfileModal) window.populateProfileModal(user);

        if (!user.isAdmin) {
            window.location.href = "/dashboard.html";
        }
    }
});

