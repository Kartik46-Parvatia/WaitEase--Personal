/**
 * WaitEase — Unified API Client
 * Manages authentication state, user sessions, hospital search, consultations,
 * real queue interactions, notifications, and staff/admin endpoints.
 */

const API = (function() {
  const BASE_URL = ''; // Relative to current domain

  /**
   * Helper to perform fetch requests with JSON parsing and error handling
   */
  async function request(endpoint, options = {}) {
    const defaultHeaders = {
      'Content-Type': 'application/json'
    };

    // If session token exists in sessionStorage, pass Authorization header as well
    const sessionToken = sessionStorage.getItem('waitease_session_token');
    if (sessionToken) {
      defaultHeaders['Authorization'] = `Bearer ${sessionToken}`;
    }

    const config = {
      ...options,
      headers: {
        ...defaultHeaders,
        ...(options.headers || {})
      },
      credentials: 'same-origin' // Ensures HttpOnly cookie is transmitted automatically
    };

    try {
      const response = await fetch(endpoint, config);
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || `HTTP error ${response.status}`);
      }

      return data;
    } catch (err) {
      console.warn(`[API] Request to ${endpoint} failed:`, err.message);
      throw err;
    }
  }

  return {
    // 1. Authentication
    async register(payload) {
      const res = await request('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      if (res.session_token) {
        sessionStorage.setItem('waitease_session_token', res.session_token);
        sessionStorage.setItem('waitease_user', JSON.stringify(res.user));
      }
      return res;
    },

    async login(contact, password) {
      const res = await request('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ contact, password })
      });
      if (res.session_token) {
        sessionStorage.setItem('waitease_session_token', res.session_token);
        sessionStorage.setItem('waitease_user', JSON.stringify(res.user));
      }
      return res;
    },

    async getMe() {
      try {
        const res = await request('/api/auth/me');
        if (res.user) {
          sessionStorage.setItem('waitease_user', JSON.stringify(res.user));
        }
        return res.user;
      } catch (e) {
        sessionStorage.removeItem('waitease_session_token');
        sessionStorage.removeItem('waitease_user');
        return null;
      }
    },

    async logout() {
      try {
        await request('/api/auth/logout', { method: 'POST' });
      } catch (e) {}
      sessionStorage.removeItem('waitease_session_token');
      sessionStorage.removeItem('waitease_user');
      window.location.href = '/login.html';
    },

    async forgotPassword(contact) {
      return request('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ contact })
      });
    },

    async resetPassword(token, new_password) {
      return request('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, new_password })
      });
    },

    // 2. User & Health Profile
    async updateProfile(profileData) {
      return request('/api/user/profile', {
        method: 'PUT',
        body: JSON.stringify(profileData)
      });
    },

    async updateLocation(locationData) {
      return request('/api/user/location', {
        method: 'PUT',
        body: JSON.stringify(locationData)
      });
    },

    async getHealthProfile() {
      return request('/api/user/health-profile');
    },

    async saveHealthProfile(healthData) {
      return request('/api/user/health-profile', {
        method: 'PUT',
        body: JSON.stringify(healthData)
      });
    },

    async deleteHealthProfile() {
      return request('/api/user/health-profile', {
        method: 'DELETE'
      });
    },

    // 3. Hospitals Directory
    async getHospitals(params = {}, options = {}) {
      const query = new URLSearchParams();
      Object.entries(params).forEach(([key, val]) => {
        if (val !== undefined && val !== null && val !== '') {
          query.append(key, val);
        }
      });
      return request(`/api/hospitals?${query.toString()}`, options);
    },

    async getHospital(id) {
      return request(`/api/hospitals/${encodeURIComponent(id)}`);
    },

    async getCoverage() {
      return request('/api/coverage');
    },

    // 4. Consultations & Queue
    async createConsultation(consultationData) {
      return request('/api/consultations', {
        method: 'POST',
        body: JSON.stringify(consultationData)
      });
    },

    async getMyConsultations() {
      return request('/api/consultations/my');
    },

    async getConsultation(id) {
      return request(`/api/consultations/${encodeURIComponent(id)}`);
    },

    async checkIn(id) {
      return request(`/api/consultations/${encodeURIComponent(id)}/check-in`, {
        method: 'POST'
      });
    },

    async cancelConsultation(id) {
      return request(`/api/consultations/${encodeURIComponent(id)}/cancel`, {
        method: 'POST'
      });
    },

    async stepOut(id, hold_minutes = 20) {
      return request(`/api/consultations/${encodeURIComponent(id)}/step-out`, {
        method: 'POST',
        body: JSON.stringify({ hold_minutes })
      });
    },

    async rejoinQueue(id) {
      return request(`/api/consultations/${encodeURIComponent(id)}/rejoin`, {
        method: 'POST'
      });
    },

    // 5. In-App Notifications
    async getNotifications() {
      return request('/api/notifications');
    },

    async markNotificationRead(id) {
      return request(`/api/notifications/${encodeURIComponent(id)}/read`, {
        method: 'PATCH'
      });
    },

    async markAllNotificationsRead() {
      return request('/api/notifications/read-all', {
        method: 'POST'
      });
    },

    // 6. Hospital Staff Management
    async getStaffHospital(hospital_id) {
      const q = hospital_id ? `?hospital_id=${encodeURIComponent(hospital_id)}` : '';
      return request(`/api/staff/hospital${q}`);
    },

    async getStaffConsultations(params = {}) {
      const query = new URLSearchParams(params).toString();
      return request(`/api/staff/consultations?${query}`);
    },

    async updateConsultationStatus(id, updateData) {
      return request(`/api/staff/consultations/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        body: JSON.stringify(updateData)
      });
    },

    async updateDoctorStatus(doctorId, updateData) {
      return request(`/api/staff/doctors/${encodeURIComponent(doctorId)}/status`, {
        method: 'PATCH',
        body: JSON.stringify(updateData)
      });
    },

    async updateDepartmentTriageBuffer(departmentId, triage_buffer_min) {
      return request(`/api/staff/departments/${encodeURIComponent(departmentId)}/triage-buffer`, {
        method: 'PATCH',
        body: JSON.stringify({ triage_buffer_min })
      });
    },

    async broadcastDelay(payload) {
      return request('/api/staff/broadcast-delay', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
    },

    async getStaffAnalytics(hospital_id) {
      const q = hospital_id ? `?hospital_id=${encodeURIComponent(hospital_id)}` : '';
      return request(`/api/staff/analytics${q}`);
    },

    // 7. Platform Admin
    async getAdminStats() {
      return request('/api/admin/stats');
    },

    async toggleOnboarding(hospitalId, is_onboarded) {
      return request(`/api/admin/hospitals/${encodeURIComponent(hospitalId)}/onboard`, {
        method: 'PATCH',
        body: JSON.stringify({ is_onboarded })
      });
    },

    async triggerImport() {
      return request('/api/admin/import', {
        method: 'POST'
      });
    },

    // 8. Feature Extensions (Departure Planner, Caregiver Companion, Dynamic Step-Out, ABDM & Lite View)
    async getDeparturePlan(consultationId) {
      return request(`/api/consultations/${encodeURIComponent(consultationId)}/departure-plan`);
    },

    async saveDeparturePlan(consultationId, planData) {
      return request(`/api/consultations/${encodeURIComponent(consultationId)}/departure-plan`, {
        method: 'POST',
        body: JSON.stringify(planData)
      });
    },

    async createCaregiverShare(consultationId, shareData) {
      return request(`/api/consultations/${encodeURIComponent(consultationId)}/caregiver-share`, {
        method: 'POST',
        body: JSON.stringify(shareData)
      });
    },

    async getCaregiverShares(consultationId) {
      return request(`/api/consultations/${encodeURIComponent(consultationId)}/caregiver-shares`);
    },

    async revokeCaregiverShare(consultationId, shareId) {
      return request(`/api/consultations/${encodeURIComponent(consultationId)}/caregiver-share/${encodeURIComponent(shareId)}`, {
        method: 'DELETE'
      });
    },

    async getCompanionView(accessToken) {
      return request(`/api/caregiver-shares/${encodeURIComponent(accessToken)}`);
    },

    async getSafeWindow(consultationId) {
      return request(`/api/consultations/${encodeURIComponent(consultationId)}/safe-window`);
    },

    async dynamicStepOut(consultationId, campusData) {
      return request(`/api/consultations/${encodeURIComponent(consultationId)}/dynamic-step-out`, {
        method: 'POST',
        body: JSON.stringify(campusData)
      });
    },

    async getAbdmFacilityQr(hospitalId) {
      return request(`/api/abdm/facility-qr/${encodeURIComponent(hospitalId)}`);
    },

    async scanAndQueueAbdm(scanData) {
      return request('/api/abdm/scan-and-queue', {
        method: 'POST',
        body: JSON.stringify(scanData)
      });
    },

    async setUserLanguage(language) {
      return request('/api/user/language', {
        method: 'PUT',
        body: JSON.stringify({ language })
      });
    },

    async getLiteView(consultationId) {
      return request(`/api/consultations/${encodeURIComponent(consultationId)}/lite`);
    }
  };
})();

// Expose globally
window.API = API;
