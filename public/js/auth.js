/**
 * Auth, Sidebar, and Profile management module for the SaaS frontend.
 */
import { getMe, logout } from './api.js';

let currentUser = null;
let isMobileMenuSetup = false;

// Bind logout functionality robustly
function bindLogout() {
  const logoutBtn = document.getElementById('logoutBtn');
  if (logoutBtn) {
    // Remove existing listener if any (to avoid duplicates)
    logoutBtn.removeEventListener('click', handleLogout);
    logoutBtn.addEventListener('click', handleLogout);
  }
}

async function handleLogout(e) {
  e.preventDefault();
  localStorage.removeItem('auth_active');
  try {
    await logout();
  } catch (err) {
    console.error("Logout API failed, but redirecting anyway:", err);
  }
  window.location.href = '/login.html';
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      bindLogout();
      setupMobileMenu();
    });
  } else {
    bindLogout();
    setupMobileMenu();
  }
}

export async function checkAuth(callbacks = {}) {
  // Setup menu immediately so it's not "stuck" while waiting for API
  setupMobileMenu();

  const retryCheck = async (attempt = 1) => {
    try {
      const user = await getMe();
      currentUser = user;
      
      // Persist auth state in localStorage for APK stability
      localStorage.setItem('auth_active', 'true');
      localStorage.setItem('last_auth_check', Date.now());

      const isTrialValid = user.trialEndsAt && new Date(user.trialEndsAt) > new Date();

      if (user.subscriptionPlan === 'expired' || user.subscriptionPlan === 'none' || (user.subscriptionPlan === 'free' && !isTrialValid)) {
        window.location.href = "/expired.html";
        return;
      }

      if (user.subscriptionPlan === 'advance' && !user.isAdmin) {
        const navScraper = document.getElementById('navScraper');
        if (navScraper) navScraper.style.display = 'none';

        const backToDashboardLinks = document.querySelectorAll('a[href="/dashboard.html"]');
        backToDashboardLinks.forEach(link => {
          link.href = "/sender.html";
          link.innerHTML = link.innerHTML.replace("Dashboard", "Sender Panel");
        });
        
        if (window.location.pathname.includes('/dashboard.html')) {
          window.location.href = "/sender.html";
          return;
        }
      }

      // Logic specifically for profile display
      const userInfoEl = document.getElementById("userInfo");
      if (userInfoEl) userInfoEl.textContent = `Logged in as: ${user.username}`;
      
      if (typeof window.populateProfileModal === 'function') {
        window.populateProfileModal(user);
      }

      const currentPlanEl = document.getElementById('currentPlanEl');
      if (currentPlanEl) {
        currentPlanEl.classList.remove('hidden');
        let planLabel = user.subscriptionPlan || 'none';
        if (user.subscriptionPlan === 'free' && isTrialValid) {
          const days = Math.ceil((new Date(user.trialEndsAt) - new Date()) / 86400000);
          planLabel = `Free Trial · ${days}d left`;
          currentPlanEl.style.cssText = 'border-color: #bfdbfe; color: #2563eb; background: #eff6ff; display: inline-flex; align-items: center; justify-content: center;';
        } else if (user.subscriptionPlan === 'premium') {
          currentPlanEl.style.cssText = 'border-color: #a7f3d0; color: #059669; background: #ecfdf5; display: inline-flex; align-items: center; justify-content: center;';
        } else if (user.subscriptionPlan === 'advance') {
          currentPlanEl.style.cssText = 'border-color: #c4b5fd; color: #7c3aed; background: #f5f3ff; display: inline-flex; align-items: center; justify-content: center;';
        } else {
          currentPlanEl.style.cssText = 'border-color: #e2e8f0; color: #475569; background: #f8fafc; display: inline-flex; align-items: center; justify-content: center;';
        }
        currentPlanEl.textContent = planLabel.charAt(0).toUpperCase() + planLabel.slice(1);
      }

      if (user.isAdmin) {
        const adminLink = document.getElementById('adminPanelLink');
        if (adminLink) adminLink.style.display = 'flex';
        
        const checkerLink = document.getElementById('navChecker');
        if (checkerLink) checkerLink.style.display = 'flex';
      } else {
        const checkerLink = document.getElementById('navChecker');
        if (checkerLink) checkerLink.style.display = 'none';
      }

      if (typeof callbacks.onAuthSuccess === 'function') {
        callbacks.onAuthSuccess(user);
      }

      return user;
    } catch (error) {
      console.error(`Auth check failed (attempt ${attempt}):`, error);
      
      const wasActive = localStorage.getItem('auth_active') === 'true';
      
      // If we were previously logged in, give the APK a chance to sync cookies (retry once after 1s)
      if (wasActive && attempt < 2) {
        console.log("Session might be syncing... retrying in 1s");
        await new Promise(r => setTimeout(r, 1000));
        return retryCheck(attempt + 1);
      }

      // If it still fails, or we weren't logged in, redirect
      localStorage.removeItem('auth_active');
      if (!window.location.pathname.includes('login.html')) {
          window.location.href = "/login.html";
      }
    }
  };

  return retryCheck();
}




export function setupMobileMenu() {
  if (isMobileMenuSetup) return;

  const mobileMenuBtn = document.getElementById('mobileMenuBtn');
  const mobileOverlay = document.getElementById('mobileOverlay');
  const sidebar = document.querySelector('aside') || document.querySelector('.sidebar');

  if (!mobileMenuBtn || !sidebar) {
    return;
  }

  isMobileMenuSetup = true;

  const toggle = (e) => {
    if (e) e.preventDefault();
    sidebar.classList.toggle('mobile-open');
    if (mobileOverlay) mobileOverlay.classList.toggle('mobile-open');
    
    document.body.classList.toggle('menu-open', sidebar.classList.contains('mobile-open'));
  };

  mobileMenuBtn.addEventListener('click', toggle);
  
  if (mobileOverlay) {
    mobileOverlay.addEventListener('click', toggle);
  }

  sidebar.querySelectorAll('a').forEach(link => {
    link.addEventListener('click', () => {
      if (sidebar.classList.contains('mobile-open')) {
        sidebar.classList.remove('mobile-open');
        if (mobileOverlay) mobileOverlay.classList.remove('mobile-open');
        document.body.classList.remove('menu-open');
      }
    });
  });
}

export function getCurrentUser() {
  return currentUser;
}
