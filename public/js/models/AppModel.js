/**
 * MatiExplore MVC Model
 * Manages authentication session and REST API communication with the Express backend.
 */

const TOKEN_KEY = 'matiexplore_token';

export class AppModel {
  constructor() {
    this.token = localStorage.getItem(TOKEN_KEY) || null;
    this.user = null;
    this.unreadCount = 0;
    this.dashboardCache = null;
    this.destinations = [];
    this.properties = [];
    this.selectedItineraryForMap = null;
  }

  setToken(token) {
    this.token = token;
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  }

  logout() {
    this.setToken(null);
    this.user = null;
    this.unreadCount = 0;
  }

  async request(path, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (!(options.body instanceof FormData) && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    if (this.token) {
      headers.Authorization = `Bearer ${this.token}`;
    }

    const res = await fetch(path, {
      ...options,
      headers,
      body:
        options.body && !(options.body instanceof FormData) && typeof options.body !== 'string'
          ? JSON.stringify(options.body)
          : options.body
    });

    const isJson = (res.headers.get('content-type') || '').includes('application/json');
    const data = isJson ? await res.json() : await res.text();
    if (!res.ok) {
      throw new Error((data && data.error) || `Request failed (${res.status})`);
    }
    return data;
  }

  // Auth & Account
  async restoreSession() {
    if (!this.token) return null;
    try {
      const { user } = await this.request('/api/auth/me');
      this.user = user;
      await this.refreshUnreadCount();
      return user;
    } catch {
      this.logout();
      return null;
    }
  }

  async login(credentials) {
    const data = await this.request('/api/auth/login', { method: 'POST', body: credentials });
    this.setToken(data.token);
    this.user = data.user;
    await this.refreshUnreadCount();
    return data;
  }

  async register(payload) {
    const data = await this.request('/api/auth/register', { method: 'POST', body: payload });
    this.setToken(data.token);
    this.user = data.user;
    await this.refreshUnreadCount();
    return data;
  }

  resendVerification() {
    return this.request('/api/auth/resend-verification', { method: 'POST' });
  }

  async verifyEmail(verificationToken) {
    const data = await this.request('/api/auth/verify-email', {
      method: 'POST',
      body: { verificationToken }
    });
    if (this.user) this.user.email_verified_at = data.email_verified_at;
    return data;
  }

  forgotPassword(email) {
    return this.request('/api/auth/forgot-password', { method: 'POST', body: { email } });
  }

  resetPassword(payload) {
    return this.request('/api/auth/reset-password', { method: 'POST', body: payload });
  }

  async updateProfile(payload) {
    const data = await this.request('/api/auth/profile', { method: 'PUT', body: payload });
    this.user = data.user;
    return data;
  }

  requestAccountDeletion(reason) {
    return this.request('/api/auth/delete-request', { method: 'POST', body: { reason } });
  }

  // Dashboard
  async fetchDashboard() {
    const data = await this.request('/api/dashboard');
    this.dashboardCache = data;
    return data;
  }

  // Destinations
  async fetchDestinations(params = {}) {
    const qs = new URLSearchParams(params).toString();
    const data = await this.request(`/api/destinations${qs ? `?${qs}` : ''}`);
    this.destinations = data.destinations;
    return data;
  }

  fetchDestinationById(id) {
    return this.request(`/api/destinations/${id}`);
  }

  createDestination(payload) {
    return this.request('/api/destinations', { method: 'POST', body: payload });
  }

  updateDestination(id, payload) {
    return this.request(`/api/destinations/${id}`, { method: 'PUT', body: payload });
  }

  setDestinationStatus(id, status) {
    return this.request(`/api/destinations/${id}/status`, { method: 'PATCH', body: { status } });
  }

  // Properties & Rooms
  async fetchProperties(params = {}) {
    const qs = new URLSearchParams(params).toString();
    const data = await this.request(`/api/properties${qs ? `?${qs}` : ''}`);
    this.properties = data.properties;
    return data;
  }

  fetchPropertyById(id) {
    return this.request(`/api/properties/${id}`);
  }

  fetchOwnerProperties() {
    return this.request('/api/properties/mine');
  }

  createProperty(formData) {
    return this.request('/api/properties', { method: 'POST', body: formData });
  }

  updateProperty(id, formData) {
    return this.request(`/api/properties/${id}`, { method: 'PUT', body: formData });
  }

  createRoom(propertyId, payload) {
    return this.request(`/api/properties/${propertyId}/rooms`, { method: 'POST', body: payload });
  }

  updateRoom(roomId, payload) {
    return this.request(`/api/properties/rooms/${roomId}`, { method: 'PUT', body: payload });
  }

  createRoomBlock(roomId, payload) {
    return this.request(`/api/properties/rooms/${roomId}/blocks`, { method: 'POST', body: payload });
  }

  deleteRoomBlock(blockId) {
    return this.request(`/api/properties/blocks/${blockId}`, { method: 'DELETE' });
  }

  // Reservations
  checkAvailability(params) {
    const qs = new URLSearchParams(params).toString();
    return this.request(`/api/reservations/availability?${qs}`);
  }

  createReservation(payload) {
    return this.request('/api/reservations', { method: 'POST', body: payload });
  }

  fetchMyReservations() {
    return this.request('/api/reservations/mine');
  }

  fetchOwnerReservations() {
    return this.request('/api/reservations/owner-queue');
  }

  cancelReservation(id) {
    return this.request(`/api/reservations/${id}/cancel`, { method: 'PATCH' });
  }

  decideReservation(id, status) {
    return this.request(`/api/reservations/${id}/decision`, { method: 'PATCH', body: { status } });
  }

  // Itineraries
  fetchItineraries() {
    return this.request('/api/itineraries');
  }

  createItinerary(payload) {
    return this.request('/api/itineraries', { method: 'POST', body: payload });
  }

  deleteItinerary(id) {
    return this.request(`/api/itineraries/${id}`, { method: 'DELETE' });
  }

  addItineraryItem(itineraryId, payload) {
    return this.request(`/api/itineraries/${itineraryId}/items`, { method: 'POST', body: payload });
  }

  updateItineraryItem(itemId, payload) {
    return this.request(`/api/itineraries/items/${itemId}`, { method: 'PUT', body: payload });
  }

  reorderItinerary(itineraryId, orderedIds) {
    return this.request(`/api/itineraries/${itineraryId}/reorder`, { method: 'PATCH', body: { orderedIds } });
  }

  deleteItineraryItem(itemId) {
    return this.request(`/api/itineraries/items/${itemId}`, { method: 'DELETE' });
  }

  // Reviews
  fetchReviews(params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request(`/api/reviews${qs ? `?${qs}` : ''}`);
  }

  submitReview(payload) {
    return this.request('/api/reviews', { method: 'POST', body: payload });
  }

  reportReview(reviewId, reason) {
    return this.request(`/api/reviews/${reviewId}/report`, { method: 'POST', body: { reason } });
  }

  // Admin
  fetchAdminOverview() { return this.request('/api/admin/overview'); }
  fetchAdminUsers() { return this.request('/api/admin/users'); }
  verifyUserByAdmin(id) { return this.request(`/api/admin/users/${id}/verify`, { method: 'PATCH' }); }
  setUserStatus(id, status) { return this.request(`/api/admin/users/${id}/status`, { method: 'PATCH', body: { status } }); }
  fetchAdminProperties() { return this.request('/api/admin/properties'); }
  decidePropertyApproval(id, decision, reason) {
    return this.request(`/api/admin/properties/${id}/approval`, { method: 'PATCH', body: { decision, reason } });
  }
  fetchAdminCategories() { return this.request('/api/admin/categories'); }
  createCategory(name) { return this.request('/api/admin/categories', { method: 'POST', body: { name } }); }
  deleteCategory(id) { return this.request(`/api/admin/categories/${id}`, { method: 'DELETE' }); }
  fetchAdminAnnouncements() { return this.request('/api/admin/announcements'); }
  createAnnouncement(payload) { return this.request('/api/admin/announcements', { method: 'POST', body: payload }); }
  deleteAnnouncement(id) { return this.request(`/api/admin/announcements/${id}`, { method: 'DELETE' }); }
  fetchReportsQueue() { return this.request('/api/admin/reports-queue'); }
  moderateReview(reviewId, action) { return this.request(`/api/admin/reviews/${reviewId}/moderate`, { method: 'PATCH', body: { action } }); }
  fetchAnalytics(startDate, endDate) {
    const qs = new URLSearchParams({ start_date: startDate, end_date: endDate }).toString();
    return this.request(`/api/admin/analytics?${qs}`);
  }
  fetchActivityLogs() { return this.request('/api/admin/activity-logs'); }

  // Notifications
  async fetchNotifications(filter = 'all') {
    const data = await this.request(`/api/notifications?filter=${encodeURIComponent(filter)}`);
    this.unreadCount = data.unreadCount;
    return data;
  }

  async refreshUnreadCount() {
    if (!this.token) {
      this.unreadCount = 0;
      return 0;
    }
    try {
      const data = await this.request('/api/notifications?filter=unread');
      this.unreadCount = data.unreadCount;
      return this.unreadCount;
    } catch {
      return 0;
    }
  }

  markNotificationRead(id) {
    return this.request(`/api/notifications/${id}/read`, { method: 'PATCH' });
  }

  markAllNotificationsRead() {
    return this.request('/api/notifications/read-all', { method: 'PATCH' });
  }
}
