/**
 * admin.js — LeadHunter Admin Dashboard Logic
 * Refactored for modularity and resiliency.
 */

import * as API from './js/api.js';
import * as Auth from './js/auth.js';
import * as Utils from './js/utils.js';

let allUsers = [];
let editingUserId = null;
let deletingUserId = null;

const PLAN_CONFIG = {
    premium: { cls: 'plan-premium', label: 'Premium' },
    advance: { cls: 'plan-advance', label: 'Advance' },
    none: { cls: 'plan-none', label: 'Unpaid' },
    free: { cls: 'plan-free', label: 'Free Trial' },
    expired: { cls: 'plan-expired', label: 'Expired' },
};

// --- INITIALIZATION ---
document.addEventListener('DOMContentLoaded', async () => {
    try {
        const user = await Auth.checkAuth();
        if (!user || !user.isAdmin) {
             document.body.innerHTML = `<div style="display:flex;align-items:center;justify-content:center;min-height:100vh;font-family:Inter,sans-serif;background:#020617;color:#ef4444;font-size:18px;">⛔ Admin access required. <a href="/dashboard.html" style="margin-left:12px;color:#6366f1;text-decoration:underline;">Back to Dashboard</a></div>`;
             return;
        }

        const usernameEl = document.getElementById('adminUsername');
        if (usernameEl) usernameEl.textContent = `admin: ${user.username}`;
        
        await loadUsers();

        // Mobile Menu Logic
        const mobileMenuBtn = document.getElementById('mobileMenuBtn');
        const sidebar = document.querySelector('.sidebar');
        const mobileOverlay = document.getElementById('mobileOverlay');

        if (mobileMenuBtn && sidebar && mobileOverlay) {
            mobileMenuBtn.addEventListener('click', () => {
                sidebar.classList.add('active');
                mobileOverlay.classList.add('active');
            });

            mobileOverlay.addEventListener('click', () => {
                sidebar.classList.remove('active');
                mobileOverlay.classList.remove('active');
            });
        }
    } catch (err) {
        console.error("Admin init failed:", err);
    }
});

async function loadUsers(q = '') {
    try {
        const data = await API.getAdminUsers(q);
        allUsers = data.users || [];
        renderTable(allUsers);
        renderStats(allUsers);
    } catch (err) {
        console.error("Failed to load users:", err);
    }
}

function renderStats(users) {
    const setStat = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    setStat('statTotal', users.length);
    setStat('statAdmins', users.filter(u => u.isAdmin).length);
    setStat('statPremium', users.filter(u => u.subscriptionPlan === 'premium').length);
    setStat('statTrial', users.filter(u => u.subscriptionPlan === 'none' || u.subscriptionPlan === 'expired').length);
}

function renderTable(users) {
    const tbody = document.getElementById('usersTableBody');
    const resCount = document.getElementById('resultCount');
    if (resCount) resCount.textContent = `${users.length} USER${users.length !== 1 ? 'S' : ''}`;

    if (!tbody) return;
    if (!users.length) {
        tbody.innerHTML = `
            <tr>
                <td colspan="5" class="py-20 text-center">
                    <div class="flex flex-col items-center gap-4 opacity-40">
                        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>
                        <div class="space-y-1">
                            <p class="text-sm font-black uppercase tracking-widest text-main">No Users Found</p>
                            <p class="text-[10px] font-bold text-muted uppercase tracking-tighter">Start your network by adding your first client</p>
                        </div>
                        <button onclick="window.location.reload()" class="mt-2 px-6 py-2 bg-white/5 border border-white/10 rounded-full text-[10px] font-black uppercase tracking-widest hover:bg-white/10 transition-all">Refresh Database</button>
                    </div>
                </td>
            </tr>`;
        return;
    }

    tbody.innerHTML = users.map(u => `
    <tr class="group transition-all hover:bg-white/[0.02]">
      <td class="px-5 py-4">
        <div class="flex items-center gap-4">
          <div class="w-10 h-10 rounded-xl ${u.isSuspended ? 'bg-error/20 text-error' : 'bg-primary/20 text-primary'} flex items-center justify-center font-black text-lg shrink-0 border border-current/10 shadow-lg">
            ${(u.username || '?')[0].toUpperCase()}
          </div>
          <div>
            <div class="font-bold text-main flex items-center gap-2">
              ${Utils.escapeHtml(u.username)}
              ${u.isAdmin ? '<span class="plan-badge admin-badge">Admin</span>' : ''}
              ${u.isSuspended ? '<span class="plan-badge bg-error/10 text-error border-error/20">Suspended</span>' : ''}
            </div>
            <div class="text-[11px] text-muted font-bold tracking-tight opacity-70">${Utils.escapeHtml(u.email || '—')}</div>
          </div>
        </div>
      </td>
      <td class="px-5 py-4">${planBadge(u.subscriptionPlan)} ${trialNote(u)}</td>
      <td class="px-5 py-4">
        ${u.isSuspended
            ? '<span class="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-widest text-error"><span class="w-1.5 h-1.5 rounded-full bg-error animate-pulse"></span> Suspended</span>'
            : '<span class="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-widest text-emerald-400"><span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span> Active</span>'
        }
      </td>
      <td class="px-5 py-4 text-[11px] font-bold text-muted uppercase tracking-wider">${formatDate(u.createdAt)}</td>
      <td class="px-5 py-4">
        <div class="flex items-center justify-end gap-2 opacity-40 group-hover:opacity-100 transition-opacity">
          <button onclick="openEdit('${u.id}','${Utils.escapeHtml(u.username).replace(/'/g, "\\'")}','${u.subscriptionPlan}')"
            class="p-2 text-dim hover:text-primary hover:bg-primary/10 rounded-lg transition-all" title="Change plan">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z"/></svg>
          </button>
          <button onclick="openResetPassword('${u.id}','${Utils.escapeHtml(u.username).replace(/'/g, "\\'")}')"
            class="p-2 text-muted hover:text-blue-400 hover:bg-blue-400/10 rounded-lg transition-all" title="Reset password">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/><circle cx="12" cy="16" r="1.5" fill="currentColor"/></svg>
          </button>
          <button onclick="toggleAdmin('${u.id}', ${u.isAdmin ? 'false' : 'true'})"
            class="p-2 text-muted hover:text-violet-400 hover:bg-violet-400/10 rounded-lg transition-all" title="${u.isAdmin ? 'Remove admin' : 'Make admin'}">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
          </button>
          <button onclick="toggleSuspend('${u.id}', ${u.isSuspended ? 'false' : 'true'})"
            class="p-2 ${u.isSuspended ? 'text-emerald-400 hover:bg-emerald-400/10' : 'text-amber-400 hover:bg-amber-400/10'} rounded-lg transition-all" title="${u.isSuspended ? 'Unsuspend user' : 'Suspend user'}">
            ${u.isSuspended
            ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/><circle cx="12" cy="16" r="1" fill="currentColor"/></svg>'
            : '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/><line x1="3" y1="3" x2="21" y2="21" stroke-width="2.5"/></svg>'
        }
          </button>
          <button onclick="openDelete('${u.id}','${Utils.escapeHtml(u.username).replace(/'/g, "\\'")}')"
            class="p-2 text-error/40 hover:text-error hover:bg-error/10 rounded-lg transition-all" title="Delete user">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
          </button>
        </div>
      </td>
    </tr>
  `).join('');
}

/* Skeleton Loading State */
const SKELETON_ROW = `
    <tr class="animate-pulse">
        <td class="px-5 py-4"><div class="flex items-center gap-4"><div class="w-10 h-10 rounded-xl bg-white/5"></div><div class="space-y-2"><div class="h-3 w-24 bg-white/5 rounded"></div><div class="h-2 w-32 bg-white/5 rounded"></div></div></div></td>
        <td class="px-5 py-4"><div class="h-4 w-16 bg-white/5 rounded"></div></td>
        <td class="px-5 py-4"><div class="h-4 w-20 bg-white/5 rounded"></div></td>
        <td class="px-5 py-4"><div class="h-3 w-24 bg-white/5 rounded"></div></td>
        <td class="px-5 py-4"><div class="flex justify-end gap-2"><div class="h-8 w-8 bg-white/5 rounded-lg"></div><div class="h-8 w-8 bg-white/5 rounded-lg"></div></div></td>
    </tr>
`;

function renderSkeleton(tbody, count = 5) {
    if (tbody) tbody.innerHTML = SKELETON_ROW.repeat(count);
}

function planBadge(plan) {
    const cfg = PLAN_CONFIG[plan] || { cls: 'plan-basic', label: plan || 'Free' };
    return `<span class="plan-badge ${cfg.cls}">${cfg.label}</span>`;
}

function formatDate(iso) {
    if (!iso) return '–';
    return new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function trialNote(user) {
    if (!user.trialEndsAt) return '';
    const end = new Date(user.trialEndsAt);
    if (end <= new Date()) return `<span class="text-muted text-[10px] ml-2 opacity-50 uppercase tracking-widest">(expired)</span>`;
    const days = Math.ceil((end - new Date()) / 86400000);
    return `<span class="text-blue-400 text-[10px] ml-2 font-black uppercase tracking-widest bg-blue-400/10 px-1.5 py-0.5 rounded">${days}d left</span>`;
}

// --- ACTIONS ---

window.onSearch = () => {
    clearTimeout(window.searchTimer);
    window.searchTimer = setTimeout(() => {
        const q = document.getElementById('searchInput').value.trim();
        loadUsers(q);
    }, 300);
};

window.openCreate = () => document.getElementById('createModal').classList.add('open');
window.closeCreate = (e) => {
    if (e && e.target !== document.getElementById('createModal')) return;
    document.getElementById('createModal').classList.remove('open');
    document.getElementById('createForm').reset();
    document.getElementById('createError').classList.add('hidden');
};

window.submitCreate = async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('createError');
    const btn = document.getElementById('createSubmitBtn');
    errEl.classList.add('hidden');
    btn.disabled = true; btn.textContent = 'Creating…';

    try {
        await API.createAdminUser({
            username: document.getElementById('c_username').value.trim(),
            email: document.getElementById('c_email').value.trim(),
            password: document.getElementById('c_password').value,
            plan: document.getElementById('c_plan').value,
            isAdmin: document.getElementById('c_isAdmin').checked,
        });
        window.closeCreate();
        await loadUsers(document.getElementById('searchInput').value.trim());
    } catch (err) {
        errEl.textContent = err.message;
        errEl.classList.remove('hidden');
    } finally {
        btn.disabled = false; btn.textContent = 'Create User';
    }
};

window.openEdit = (id, username, plan) => {
    editingUserId = id;
    document.getElementById('editUsername').textContent = username;
    document.getElementById('editPlan').value = plan;
    document.getElementById('editError').classList.add('hidden');
    document.getElementById('editModal').classList.add('open');
};

window.closeEdit = (e) => {
    if (e && e.target !== document.getElementById('editModal')) return;
    document.getElementById('editModal').classList.remove('open');
    editingUserId = null;
};

window.submitEdit = async () => {
    const errEl = document.getElementById('editError');
    errEl.classList.add('hidden');
    try {
        await API.updateAdminUserPlan(editingUserId, document.getElementById('editPlan').value);
        window.closeEdit();
        await loadUsers(document.getElementById('searchInput').value.trim());
    } catch (err) {
        errEl.textContent = err.message;
        errEl.classList.remove('hidden');
    }
};

window.toggleAdmin = async (userId, makeAdmin) => {
    try {
        await API.toggleAdminRole(userId, makeAdmin);
        await loadUsers(document.getElementById('searchInput').value.trim());
    } catch (err) {
        alert(err.message);
    }
};

window.toggleSuspend = async (userId, suspend) => {
    try {
        await API.toggleUserSuspension(userId, suspend);
        await loadUsers(document.getElementById('searchInput').value.trim());
    } catch (err) {
        alert(err.message);
    }
};

window.openDelete = (id, username) => {
    deletingUserId = id;
    document.getElementById('deleteUsername').textContent = username;
    document.getElementById('deleteError').classList.add('hidden');
    document.getElementById('deleteModal').classList.add('open');
};

window.closeDelete = (e) => {
    if (e && e.target !== document.getElementById('deleteModal')) return;
    document.getElementById('deleteModal').classList.remove('open');
    deletingUserId = null;
};

window.submitDelete = async () => {
    const errEl = document.getElementById('deleteError');
    errEl.classList.add('hidden');
    try {
        await API.deleteAdminUser(deletingUserId);
        window.closeDelete();
        await loadUsers(document.getElementById('searchInput').value.trim());
    } catch (err) {
        errEl.textContent = err.message;
        errEl.classList.remove('hidden');
    }
};

window.openResetPassword = (id, username) => {
    editingUserId = id;
    document.getElementById('resetPasswordUsername').textContent = username;
    document.getElementById('resetNewPassword').value = '';
    document.getElementById('resetPasswordError').classList.add('hidden');
    document.getElementById('resetPasswordModal').classList.add('open');
};

window.closeResetPassword = (e) => {
    if (e && e.target !== document.getElementById('resetPasswordModal')) return;
    document.getElementById('resetPasswordModal').classList.remove('open');
    editingUserId = null;
};

window.submitResetPassword = async () => {
    const errEl = document.getElementById('resetPasswordError');
    const newPass = document.getElementById('resetNewPassword').value;
    errEl.classList.add('hidden');

    if (newPass.length < 6) {
        errEl.textContent = 'Password must be at least 6 characters.';
        errEl.classList.remove('hidden');
        return;
    }

    try {
        await API.resetUserPassword(editingUserId, newPass);
        window.closeResetPassword();
        alert('Password updated successfully.');
    } catch (err) {
        errEl.textContent = err.message;
        errEl.classList.remove('hidden');
    }
};

window.logout = async () => {
    await API.logout();
    window.location.href = '/login.html';
};
