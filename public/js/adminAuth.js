/**
 * Admin Authentication & Session Management Module
 */
const AdminAuth = {
  tokenKey: 'infotech_admin_token',
  adminKey: 'infotech_admin_user',

  getToken() {
    return localStorage.getItem(this.tokenKey);
  },

  getAdmin() {
    try {
      return JSON.parse(localStorage.getItem(this.adminKey) || 'null');
    } catch (e) {
      return null;
    }
  },

  isAuthenticated() {
    return Boolean(this.getToken());
  },

  setSession(token, admin, permissions = []) {
    localStorage.setItem(this.tokenKey, token);
    localStorage.setItem(this.adminKey, JSON.stringify(admin));
    localStorage.setItem('infotech_admin_permissions', JSON.stringify(permissions));
  },

  clearSession() {
    localStorage.removeItem(this.tokenKey);
    localStorage.removeItem(this.adminKey);
    localStorage.removeItem('infotech_admin_permissions');
  },

  /**
   * Authenticated fetch wrapper
   */
  async fetch(url, options = {}) {
    const token = this.getToken();
    const headers = {
      ...(options.headers || {})
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    if (!(options.body instanceof FormData) && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }

    try {
      const response = await fetch(url, { ...options, headers });

      if (response.status === 401) {
        // Token expired or invalid
        console.warn('[Auth] Session expired or invalid. Redirecting to login.');
        this.clearSession();
        this.showLoginView();
        throw new Error('Session expired. Please log in again.');
      }

      if (response.status === 403) {
        const data = await response.clone().json().catch(() => ({}));
        throw new Error(data.message || 'Access denied. You do not have permission for this action.');
      }

      return response;
    } catch (err) {
      throw err;
    }
  },

  async login(email, password) {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });

    let data;
    try {
      data = await res.json();
    } catch (parseErr) {
      const text = await res.text().catch(() => '');
      throw new Error(`Server returned HTTP ${res.status}: ${text || 'Service unavailable'}`);
    }

    if (!res.ok || !data.success) {
      throw new Error(data.message || data.error || 'Login failed');
    }

    this.setSession(data.token, data.admin, data.permissions);
    return data;
  },

  async logout() {
    try {
      await this.fetch('/api/auth/logout', { method: 'POST' });
    } catch (e) {}
    this.clearSession();
    this.showLoginView();
  },

  async changePassword(currentPassword, newPassword) {
    const res = await this.fetch('/api/auth/change-password', {
      method: 'PUT',
      body: JSON.stringify({ currentPassword, newPassword })
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.message || data.error || 'Password update failed');
    }

    // Clear forcePasswordChange flag locally
    const admin = this.getAdmin();
    if (admin) {
      admin.forcePasswordChange = false;
      localStorage.setItem(this.adminKey, JSON.stringify(admin));
    }
    return data;
  },

  initUI() {
    if (!this.isAuthenticated()) {
      this.showLoginView();
    } else {
      this.showAppView();
    }
  },

  showLoginView() {
    const authOverlay = document.getElementById('authOverlay');
    const mainApp = document.getElementById('mainApp');
    if (authOverlay) authOverlay.classList.remove('hidden');
    if (mainApp) mainApp.classList.add('hidden');
  },

  showAppView() {
    const authOverlay = document.getElementById('authOverlay');
    const mainApp = document.getElementById('mainApp');
    if (authOverlay) authOverlay.classList.add('hidden');
    if (mainApp) mainApp.classList.remove('hidden');

    const admin = this.getAdmin();
    if (admin) {
      const nameEl = document.getElementById('topAdminName');
      const roleEl = document.getElementById('topAdminRole');
      const avatarEl = document.getElementById('topAdminAvatar');

      if (nameEl) nameEl.textContent = admin.fullName || admin.username;
      if (roleEl) roleEl.textContent = (admin.roleName || admin.role).toUpperCase();
      if (avatarEl) {
        if (admin.avatarUrl && admin.avatarUrl.startsWith('http')) {
          avatarEl.innerHTML = `<img src="${admin.avatarUrl}" class="w-full h-full object-cover rounded-full">`;
        } else {
          avatarEl.textContent = (admin.fullName || admin.username).slice(0, 2).toUpperCase();
        }
      }

      // Check force password change
      if (admin.forcePasswordChange) {
        setTimeout(() => {
          if (typeof openChangePasswordModal === 'function') {
            openChangePasswordModal(true);
          }
        }, 600);
      }

      // Role-Based Access Control UI Guard (Section 2)
      this.applyRbacUI(admin.role);
    }
  },

  applyRbacUI(role) {
    const r = (role || '').toLowerCase();
    // Elements to hide for Agent
    if (r === 'agent') {
      const restrictedTabs = ['nav-botbuilder', 'nav-replies', 'nav-services', 'nav-agents', 'nav-broadcasts', 'nav-whatsapp', 'nav-admins', 'nav-auditlogs', 'nav-settings'];
      restrictedTabs.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.add('hidden');
      });
    } else if (r === 'admin') {
      // Admin cannot manage other admins / system settings
      const restrictedTabs = ['nav-admins', 'nav-whatsapp', 'nav-auditlogs'];
      restrictedTabs.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.add('hidden');
      });
    }
  }
};

window.AdminAuth = AdminAuth;
