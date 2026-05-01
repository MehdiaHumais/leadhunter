(function() {
  const originalFetch = window.fetch;

  function isMobile() {
    if (typeof window === 'undefined') return false;
    // Check for Capacitor/APK environment first
    if (window.Capacitor || window.location.origin.includes('capacitor://') || window.location.origin.includes('http://localhost')) return true;
    // Fallback to User Agent for mobile browser testing
    return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
  }

  function getServerBase() {
    const origin = window.location.origin;
    
    // 1. If we are on a production domain (leadhunter.uk), always use current origin
    if (origin.includes('leadhunter.uk')) return origin;
    
    // 2. If we are on a standard desktop browser at localhost:3000, use origin
    if (origin === 'http://localhost:3000' && !window.Capacitor) return origin;

    // 3. Otherwise (APK or Phone Browser), try to use the saved IP
    let savedIp = localStorage.getItem('server_ip');
    if (!savedIp) {
      // Default to production if no IP set, unless we're on localhost:3000
      return origin === 'http://localhost:3000' ? origin : "https://leadhunter.uk";
    }

    // Clean up input: remove protocol, trailing slash, and whitespace
    savedIp = savedIp.trim().replace(/^https?:\/\//, "").replace(/\/$/, "");

    // If no port is specified, default to 3000
    if (!savedIp.includes(':')) {
      return `http://${savedIp}:3000`;
    }
    return `http://${savedIp}`;
  }

  // Expose utilities globally
  window.isMobile = isMobile;
  window.getServerBase = getServerBase;
  window.promptServerIp = function() {
    const current = localStorage.getItem('server_ip') || '192.168.1.XX';
    const newIp = prompt("MOBILE TESTER MODE\n\nYour current IP is: " + (localStorage.getItem('server_ip') || 'NOT SET') + "\n\nTo use production, enter 'reset' or 'prod'.\n\nEnter Server Local IP (e.g. 192.168.1.5):", current);
    
    if (newIp !== null) {
      const val = newIp.trim().toLowerCase();
      if (val === 'reset' || val === 'prod') {
        localStorage.removeItem('server_ip');
        alert("Switched to Production Server (leadhunter.uk)");
      } else if (val === '' || val.length < 7) {
        alert("Invalid IP entered. Keeping current setting.");
        return;
      } else {
        localStorage.setItem('server_ip', newIp.trim());
      }
      window.location.reload();
    }
  };

  // Diagnostic UI for mobile testers
  function injectDiagnosticUI() {
    if (!isMobile()) return;
    
    // Prevent double injection
    if (document.getElementById('apk-diagnostic-overlay')) return;

    const div = document.createElement('div');
    div.id = 'apk-diagnostic-overlay';
    div.style.cssText = 'position:fixed; bottom:10px; right:10px; z-index:99999; background:rgba(0,0,0,0.9); color:#fff; font-family:sans-serif; font-size:10px; padding:10px; border-radius:12px; border:1px solid #444; box-shadow:0 10px 25px rgba(0,0,0,0.5); display:flex; flex-direction:column; gap:6px; min-width:160px;';
    
    const target = getServerBase();
    div.innerHTML = `
      <div style="font-weight:900; color:#3b82f6; display:flex; justify-content:space-between; align-items:center;">
        <span>MOBILE DEBUG</span>
        <span id="apk-diagnostic-status" style="color:#10b981; font-size:8px;">READY</span>
      </div>
      <div style="font-size:9px; color:#aaa; overflow-wrap:break-word;">Target: <span style="color:#fff;">${target}</span></div>
      <div style="display:flex; gap:4px;">
        <button onclick="window.promptServerIp()" style="flex:1; background:#3b82f6; color:white; border:none; padding:6px; border-radius:6px; font-size:9px; font-weight:bold; cursor:pointer;">SET IP</button>
        <button onclick="this.parentElement.parentElement.style.display='none'" style="background:#333; color:white; border:none; padding:6px; border-radius:6px; font-size:9px; cursor:pointer;">HIDE</button>
      </div>
    `;
    document.body.appendChild(div);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', injectDiagnosticUI);
  } else {
    injectDiagnosticUI();
  }

  window.fetch = async function(url, options = {}) {
    let finalUrl = url;
    const targetBase = getServerBase();
    
    // 1. Handle relative URLs for the APK
    if (isMobile() && typeof url === 'string' && url.startsWith('/') && !url.startsWith('//')) {
      finalUrl = targetBase + url;
    }

    // 2. Inject x-session-id for all API requests to our server
    const isOurServer = typeof finalUrl === 'string' && finalUrl.startsWith(targetBase);
    
    if (isOurServer && isMobile()) {
      const sid = localStorage.getItem('session_id');
      if (sid) {
        options.headers = options.headers || {};
        if (options.headers instanceof Headers) {
          options.headers.set('x-session-id', sid);
        } else {
          options.headers['x-session-id'] = sid;
        }
      }
      options.credentials = options.credentials || 'include';
    }

    console.log(`[APK Fetch Request] ${options.method || 'GET'} ${finalUrl}`);
    
    try {
      const response = await originalFetch(finalUrl, options);
      console.log(`[APK Fetch Success] ${finalUrl} Status: ${response.status}`);
      return response;
    } catch (err) {
      console.error(`[APK Fetch Error] ${finalUrl}:`, err);
      window.lastApkError = `${err.name}: ${err.message}`;
      
      const diag = document.getElementById('apk-diagnostic-status');
      if (diag) {
        diag.textContent = "ERR: " + err.message.substring(0, 30);
        diag.style.color = "#f87171";
      }
      
      throw err;
    }
  };

  console.log("APK Bridge: Global Fetch interceptor active. Target: " + getServerBase());
})();

