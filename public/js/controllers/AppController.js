import { renderDashboardView, renderDashboardCards } from '../views/DashboardView.js';
import { renderDestinationsView } from '../views/DestinationsView.js';
import { renderMapView, renderSelectedLocationPanel, renderNearbyStripHtml } from '../views/MapView.js';
import { renderOwnerView } from '../views/OwnerView.js';
import { renderReservationsView, renderAvailabilitySummaryHtml } from '../views/ReservationsView.js';
import { renderItineraryView } from '../views/ItineraryView.js';
import { renderReviewsView } from '../views/ReviewsView.js';
import { renderAdminView } from '../views/AdminView.js';
import { renderAuthView } from '../views/AuthView.js';
import { renderNotificationsView } from '../views/NotificationsView.js';
import {
  validateRegistration,
  validateReservationInput,
  validateReviewInput,
  validateItineraryInput
} from '../utils/validation.js';
import { escapeHtml, formatPHP, buildGoogleMapsDirectionsUrl } from '../utils/formatting.js';

export class AppController {
  constructor(model) {
    this.model = model;
    this.mainEl = document.getElementById('main-content');
    this.sessionStripEl = document.getElementById('session-strip');
    this.toastRoot = document.getElementById('toast-root');
    this.modalRoot = document.getElementById('modal-root');
    this.modalTitle = document.getElementById('modal-title');
    this.modalBody = document.getElementById('modal-body');

    this.currentRoute = 'dashboard';
    this.leafletMap = null;

    this.dashState = { search: '', category: 'All' };
    this.destState = { search: '', category: 'All', barangay: 'All', minRating: '', selectedDetail: null, categories: [] };
    this.mapState = { search: '', type: 'all', category: 'All', selectedPlace: null };
    this.resState = { propertyId: '', roomId: '', checkIn: '', checkOut: '', guests: 2, units: 1, notes: '', availability: null };
    this.itinState = { selectedTripId: null, trips: [], destinations: [], properties: [] };
    this.revState = { placeType: 'destination', placeId: null };
    this.ownerState = { activeTab: 'requests', properties: [] };
    this.adminState = { activeTab: 'overview', dateRange: { start: '2026-01-01', end: '2026-12-31' }, categories: [] };
    this.authState = { tab: 'login' };
    this.notifState = { filter: 'all' };
  }

  async init() {
    this.bindGlobalEvents();
    await this.model.restoreSession();
    this.updateNavigationUI();
    window.addEventListener('hashchange', () => this.handleRouteChange());
    await this.handleRouteChange();
  }

  bindGlobalEvents() {
    const mobileBtn = document.getElementById('mobile-menu-btn');
    const nav = document.getElementById('primary-nav');
    mobileBtn?.addEventListener('click', () => {
      const open = nav.classList.toggle('open');
      mobileBtn.setAttribute('aria-expanded', String(open));
    });

    nav?.addEventListener('click', (e) => {
      if (e.target.closest('a, button')) {
        nav.classList.remove('open');
        mobileBtn?.setAttribute('aria-expanded', 'false');
      }
    });

    document.getElementById('nav-logout-btn')?.addEventListener('click', () => this.performLogout());

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.trip-suggest-wrap')) {
        document.getElementById('trip-suggest-menu')?.classList.add('hidden');
      }
    });

    document.getElementById('modal-close-btn')?.addEventListener('click', () => this.closeModal());
    this.modalRoot?.addEventListener('click', (e) => {
      if (e.target === this.modalRoot) this.closeModal();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !this.modalRoot.classList.contains('hidden')) this.closeModal();
    });

    document.getElementById('footer-privacy-link')?.addEventListener('click', (e) => {
      e.preventDefault();
      this.openPrivacyModal();
    });

    this.mainEl.addEventListener('click', (e) => this.handleMainClick(e));
    this.mainEl.addEventListener('submit', (e) => this.handleMainSubmit(e));
    this.mainEl.addEventListener('change', (e) => this.handleMainChange(e));
    this.mainEl.addEventListener('input', (e) => this.handleMainInput(e));
    this.mainEl.addEventListener('focusin', (e) => {
      if (e.target.id === 'create-trip-title') this.renderTripSuggestions(e.target.value);
    });
  }

  showToast(message, type = 'info') {
    const el = document.createElement('div');
    el.className = `toast ${type === 'error' ? 'toast-error' : type === 'success' ? 'toast-success' : ''}`;
    el.textContent = message;
    this.toastRoot.appendChild(el);
    setTimeout(() => el.remove(), 4200);
  }

  openModal(title, html) {
    this.modalTitle.textContent = title;
    this.modalBody.innerHTML = html;
    this.modalRoot.classList.remove('hidden');
  }

  closeModal() {
    this.modalRoot.classList.add('hidden');
    this.modalBody.innerHTML = '';
  }

  openConfirmModal({ title, message, confirmLabel = 'Confirm', confirmClass = 'btn-danger', onConfirm }) {
    this.openModal(
      title,
      `<p style="margin-top:0;color:var(--ink-soft);">${escapeHtml(message)}</p>
       <div class="btn-group" style="justify-content:flex-end;margin-top:1.25rem;">
         <button type="button" class="btn btn-outline btn-sm" id="modal-cancel-btn">Cancel</button>
         <button type="button" class="btn ${confirmClass} btn-sm" id="modal-confirm-btn">${escapeHtml(confirmLabel)}</button>
       </div>`
    );
    document.getElementById('modal-cancel-btn')?.addEventListener('click', () => this.closeModal());
    document.getElementById('modal-confirm-btn')?.addEventListener('click', async () => {
      this.closeModal();
      await onConfirm();
    });
  }

  openPrivacyModal() {
    this.openModal(
      'MatiExplore Data Privacy Notice (Republic Act No. 10173)',
      `<p style="margin-top:0;"><strong>Mati City Tourism Office — Data Privacy Commitment</strong></p>
       <p>In compliance with the Philippine Data Privacy Act of 2012 (Republic Act No. 10173), MatiExplore collects only the minimum personal information necessary to operate local tourism discovery and accommodation reservation requests: full name, email address, mobile number, and booking or itinerary preferences.</p>
       <ul>
         <li><strong>Security:</strong> Passwords are protected with salted bcrypt hashing; owner business permits are stored privately and restricted to the submitting owner and authorized Tourism Office administrators.</li>
         <li><strong>Consent Tracking:</strong> Account creation records your explicit privacy consent timestamp.</li>
         <li><strong>Account Control:</strong> You may edit your personal information or submit a formal account deletion request at any time in Profile &amp; Account Settings.</li>
       </ul>
       <p class="muted-small">Version 1.0 • No online payment card numbers are collected; guests pay directly at properties.</p>`
    );
  }

  updateNavigationUI() {
    const user = this.model.user;
    document.querySelectorAll('.nav-auth-only').forEach((el) => el.classList.toggle('hidden', !user));
    document.querySelectorAll('.nav-tourist-only').forEach((el) => el.classList.toggle('hidden', !user || user.role !== 'tourist'));
    document.querySelectorAll('.nav-owner-only').forEach((el) => el.classList.toggle('hidden', !user || user.role !== 'owner'));
    document.querySelectorAll('.nav-admin-only').forEach((el) => el.classList.toggle('hidden', !user || user.role !== 'admin'));

    const authLink = document.getElementById('nav-auth-link');
    if (authLink) {
      authLink.textContent = user ? user.name.split(' ')[0] : 'Sign In';
    }

    const badge = document.getElementById('nav-unread-badge');
    if (badge) {
      badge.textContent = String(this.model.unreadCount || 0);
      badge.classList.toggle('hidden', !user || !this.model.unreadCount);
    }

    if (user) {
      this.sessionStripEl.className = `session-strip role-${user.role}`;
      this.sessionStripEl.innerHTML = `
        <div class="container session-strip-inner">
          <div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;">
            <span>Signed in as <strong>${escapeHtml(user.name)}</strong></span>
            <span class="badge ${user.role === 'tourist' ? 'badge-teal' : 'badge-purple'}">${escapeHtml(user.role.toUpperCase())}</span>
            ${!user.email_verified_at ? '<span class="badge badge-Pending">Email Unverified</span>' : ''}
          </div>
          <div class="btn-group">
            <a href="#auth" class="btn btn-outline btn-sm">Account Settings</a>
          </div>
        </div>`;
    } else {
      this.sessionStripEl.className = 'session-strip hidden';
      this.sessionStripEl.innerHTML = '';
    }
  }

  setActiveNavLink(route) {
    document.querySelectorAll('.primary-nav .nav-link').forEach((a) => {
      a.classList.toggle('active', a.dataset.route === route);
    });
  }

  destroyMap() {
    if (this.leafletMap) {
      this.leafletMap.remove();
      this.leafletMap = null;
    }
  }

  async handleRouteChange() {
    this.destroyMap();

    const hash = (window.location.hash || '#dashboard').replace('#', '').split('?')[0] || 'dashboard';
    const validRoutes = ['dashboard', 'destinations', 'map', 'owner', 'reservations', 'itinerary', 'reviews', 'admin', 'auth', 'notifications'];
    this.currentRoute = validRoutes.includes(hash) ? hash : 'dashboard';

    this.setActiveNavLink(this.currentRoute);
    this.mainEl.innerHTML = '<div class="loading-state"><div class="spinner"></div><p>Loading...</p></div>';

    try {
      if (this.model.token) {
        await this.model.refreshUnreadCount();
        this.updateNavigationUI();
      }
      switch (this.currentRoute) {
        case 'dashboard': await this.loadDashboard(); break;
        case 'destinations': await this.loadDestinations(); break;
        case 'map': await this.loadMap(); break;
        case 'owner': await this.loadOwnerPortal(); break;
        case 'reservations': await this.loadReservations(); break;
        case 'itinerary': await this.loadItineraries(); break;
        case 'reviews': await this.loadReviews(); break;
        case 'admin': await this.loadAdmin(); break;
        case 'auth': this.loadAuth(); break;
        case 'notifications': await this.loadNotifications(); break;
      }
    } catch (err) {
      this.mainEl.innerHTML = `<div class="alert-box alert-danger"><strong>Unable to load page:</strong> ${escapeHtml(err.message)}</div>`;
    }
  }

  // ==================== VIEW LOADERS ====================
  async loadDashboard() {
    const data = await this.model.fetchDashboard();
    this.mainEl.innerHTML = renderDashboardView({
      data,
      user: this.model.user,
      search: this.dashState.search,
      category: this.dashState.category
    });
  }

  async loadDestinations() {
    const isAdmin = this.model.user && this.model.user.role === 'admin';
    const params = {
      search: this.destState.search,
      category: this.destState.category,
      barangay: this.destState.barangay,
      minRating: this.destState.minRating
    };
    if (isAdmin) params.includeAll = 'true';

    const data = await this.model.fetchDestinations(params);
    this.destState.categories = data.categories || [];
    this.mainEl.innerHTML = renderDestinationsView({
      destinations: data.destinations,
      categories: data.categories,
      barangays: data.barangays,
      filters: this.destState,
      selectedDetail: this.destState.selectedDetail,
      user: this.model.user
    });
  }

  async loadMap() {
    const [destRes, propRes] = await Promise.all([
      this.model.fetchDestinations(),
      this.model.fetchProperties()
    ]);

    const destPlaces = destRes.destinations.map((d) => ({ ...d, type: 'destination' }));
    const propPlaces = propRes.properties.map((p) => ({ ...p, type: 'property', category_name: 'Accommodation' }));
    let allPlaces = [...destPlaces, ...propPlaces];

    if (this.model.selectedItineraryForMap) {
      const stopDestIds = new Set(this.model.selectedItineraryForMap.items.map((i) => i.destination_id).filter(Boolean));
      const stopPropIds = new Set(this.model.selectedItineraryForMap.items.map((i) => i.property_id).filter(Boolean));
      allPlaces = allPlaces.filter((p) => (p.type === 'destination' ? stopDestIds.has(p.id) : stopPropIds.has(p.id)));
    }

    const q = this.mapState.search.trim().toLowerCase();
    const visiblePlaces = allPlaces.filter((p) => {
      if (this.mapState.type !== 'all' && p.type !== this.mapState.type) return false;
      if (this.mapState.category !== 'All' && p.type === 'destination' && p.category_name !== this.mapState.category) return false;
      if (this.mapState.category !== 'All' && p.type === 'property') return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.barangay.toLowerCase().includes(q)) return false;
      return true;
    });

    this.mapAllPlaces = allPlaces;

    this.mainEl.innerHTML = renderMapView({
      categories: destRes.categories,
      filters: this.mapState,
      selectedPlace: this.mapState.selectedPlace,
      visiblePlaces,
      allPlaces,
      itineraryOverlay: this.model.selectedItineraryForMap,
      user: this.model.user
    });

    this.mountLeafletMap(visiblePlaces);
  }

  selectMapPlace(place, fly = true) {
    this.mapState.selectedPlace = place;
    const selectedBody = document.getElementById('map-selected-body');
    const nearbyTitle = document.getElementById('map-nearby-title');
    const nearbyBody = document.getElementById('map-nearby-body');

    if (selectedBody) selectedBody.innerHTML = renderSelectedLocationPanel(place, this.model.user);
    if (nearbyTitle) nearbyTitle.textContent = `Nearby Places around ${place.name}`;
    if (nearbyBody) nearbyBody.innerHTML = renderNearbyStripHtml(place, this.mapAllPlaces || []);

    document.querySelectorAll('.map-dir-item').forEach((btn) => {
      const match = btn.dataset.placeType === place.type && String(btn.dataset.id) === String(place.id);
      btn.classList.toggle('active', match);
    });

    const key = `${place.type}:${place.id}`;
    const marker = this.mapMarkers && this.mapMarkers.get(key);
    if (this.leafletMap && fly) {
      this.leafletMap.flyTo([Number(place.latitude), Number(place.longitude)], 14, { duration: 0.75 });
      if (marker) marker.openPopup();
    }
  }

  mountLeafletMap(places) {
    const container = document.getElementById('mati-map');
    if (!container || typeof window.L === 'undefined') {
      if (container) container.innerHTML = '<div class="empty-state">Interactive map requires internet access to load map tiles.</div>';
      return;
    }

    this.destroyMap();
    this.mapMarkers = new Map();

    const center = this.mapState.selectedPlace
      ? [Number(this.mapState.selectedPlace.latitude), Number(this.mapState.selectedPlace.longitude)]
      : [6.925, 126.225];

    const map = window.L.map(container, { scrollWheelZoom: true }).setView(center, this.mapState.selectedPlace ? 14 : 11);

    // 100% Free, Keyless Tile Layers (Zero API keys required!)
    const streetLayer = window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      referrerPolicy: 'strict-origin-when-cross-origin',
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    });

    const satelliteBase = window.L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 19,
        attribution: 'Imagery &copy; Esri, Maxar, Earthstar Geographics'
      }
    );

    const satelliteLabels = window.L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 19,
        attribution: 'Labels &copy; Esri'
      }
    );

    const satelliteHybrid = window.L.layerGroup([satelliteBase, satelliteLabels]);

    const terrainLayer = window.L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 19,
        attribution: 'Map &copy; Esri, USGS, NOAA'
      }
    );

    streetLayer.addTo(map);
    window.L.control.scale({ imperial: false }).addTo(map);
    window.L.control
      .layers(
        {
          'Street Map (OSM)': streetLayer,
          'Satellite Hybrid (Esri)': satelliteHybrid,
          'Terrain / Topo (Esri)': terrainLayer
        },
        null,
        { position: 'topright' }
      )
      .addTo(map);

    // Automatic fallback to Esri Terrain if OpenStreetMap is blocked on a restricted Wi-Fi network
    let osmErrors = 0;
    streetLayer.on('tileerror', () => {
      osmErrors += 1;
      if (osmErrors === 3 && map.hasLayer(streetLayer)) {
        map.removeLayer(streetLayer);
        terrainLayer.addTo(map);
      }
    });

    const iconForPlace = (place) => {
      const symbol = place.type === 'property' ? '⌂' : place.category_name === 'Beach' ? '≈' : place.category_name === 'Heritage' ? '🏛' : place.category_name === 'Nature' ? '▲' : '★';
      return window.L.divIcon({
        className: 'custom-mati-pin',
        html: `<div class="map-pin ${place.type === 'property' ? 'map-pin-prop' : 'map-pin-dest'}"><span>${symbol}</span></div>`,
        iconSize: [34, 34],
        iconAnchor: [17, 34],
        popupAnchor: [0, -34]
      });
    };

    const bounds = [];
    places.forEach((place) => {
      const latLng = [Number(place.latitude), Number(place.longitude)];
      bounds.push(latLng);

      const marker = window.L.marker(latLng, { icon: iconForPlace(place) }).addTo(map);
      const priceText =
        place.type === 'property'
          ? (place.min_rate ? `From ${formatPHP(place.min_rate)}/night` : 'Approved Stay')
          : (place.entrance_fee > 0 ? `Entrance: ${formatPHP(place.entrance_fee)}` : 'Free Admission');

      const popupHtml = `
        <div class="map-popup-card">
          <img src="${escapeHtml(place.image_url)}" alt="${escapeHtml(place.name)}" />
          <div class="map-popup-body">
            <span class="badge ${place.type === 'property' ? 'badge-purple' : 'badge-teal'}">${place.type === 'property' ? 'Verified Stay' : escapeHtml(place.category_name)}</span>
            <h4>${escapeHtml(place.name)}</h4>
            <div class="muted-small" style="margin:0;">${escapeHtml(place.barangay)} • ${priceText}</div>
            <div class="map-popup-actions">
              <a href="${buildGoogleMapsDirectionsUrl(place.latitude, place.longitude)}" target="_blank" rel="noopener" class="btn btn-primary btn-sm">Directions ↗</a>
              <button type="button" class="btn btn-outline btn-sm" data-popup-action="${place.type}" data-id="${place.id}">Details</button>
            </div>
          </div>
        </div>`;

      marker.bindTooltip(`${place.name} (${place.barangay})`, { direction: 'top', offset: [0, -28] });
      marker.bindPopup(popupHtml);
      marker.on('click', () => this.selectMapPlace(place, false));
      marker.on('popupopen', (ev) => {
        const btn = ev.popup.getElement()?.querySelector('[data-popup-action]');
        btn?.addEventListener('click', () => {
          if (place.type === 'destination') {
            this.model.fetchDestinationById(place.id).then((detail) => {
              this.destState.selectedDetail = detail;
              window.location.hash = '#destinations';
            });
          } else {
            this.resState.propertyId = String(place.id);
            this.resState.availability = null;
            window.location.hash = '#reservations';
          }
        });
      });

      this.mapMarkers.set(`${place.type}:${place.id}`, marker);
    });

    if (this.model.selectedItineraryForMap && places.length > 1) {
      window.L.polyline(bounds, { color: '#7C3AED', weight: 3.5, dashArray: '7 7' }).addTo(map);
    }

    if (!this.mapState.selectedPlace && bounds.length > 1) {
      map.fitBounds(bounds, { padding: [36, 36] });
    } else if (this.mapState.selectedPlace) {
      const activeMarker = this.mapMarkers.get(`${this.mapState.selectedPlace.type}:${this.mapState.selectedPlace.id}`);
      if (activeMarker) activeMarker.openPopup();
    }

    this.mapBounds = bounds;
    this.leafletMap = map;
  }

  async loadOwnerPortal() {
    if (!this.model.user || this.model.user.role !== 'owner') {
      this.mainEl.innerHTML = renderOwnerView({ activeTab: 'requests', properties: [], reservations: [], user: this.model.user, token: this.model.token });
      return;
    }
    const [propRes, resQueue] = await Promise.all([
      this.model.fetchOwnerProperties(),
      this.model.fetchOwnerReservations()
    ]);
    this.ownerState.properties = propRes.properties || [];
    this.mainEl.innerHTML = renderOwnerView({
      activeTab: this.ownerState.activeTab,
      properties: propRes.properties,
      reservations: resQueue.reservations,
      user: this.model.user,
      token: this.model.token
    });
  }

  async loadReservations() {
    const propRes = await this.model.fetchProperties();
    const properties = propRes.properties || [];
    if (!this.resState.propertyId && properties[0]) {
      this.resState.propertyId = String(properties[0].id);
      if (properties[0].rooms && properties[0].rooms[0]) {
        this.resState.roomId = String(properties[0].rooms[0].id);
      }
    }

    let myReservations = [];
    if (this.model.user?.role === 'tourist') {
      const r = await this.model.fetchMyReservations();
      myReservations = r.reservations;
    }

    this.mainEl.innerHTML = renderReservationsView({
      properties,
      myReservations,
      availability: this.resState.availability,
      formState: this.resState,
      user: this.model.user
    });

    // Auto-calculate availability for verified tourists when booking form mounts
    if (this.model.user?.role === 'tourist' && this.model.user.email_verified_at && !this.resState.availability && properties.length) {
      await this.runAvailabilityCheck();
    }
  }

  async loadItineraries() {
    if (!this.model.user || this.model.user.role !== 'tourist') {
      this.mainEl.innerHTML = renderItineraryView({
        itineraries: [],
        selectedTripId: null,
        destinations: [],
        properties: [],
        user: this.model.user
      });
      return;
    }
    const [itinRes, destRes, propRes] = await Promise.all([
      this.model.fetchItineraries(),
      this.model.fetchDestinations(),
      this.model.fetchProperties()
    ]);
    this.itinState.trips = itinRes.itineraries;
    this.itinState.destinations = destRes.destinations;
    this.itinState.properties = propRes.properties;
    if (!this.itinState.selectedTripId && itinRes.itineraries[0]) {
      this.itinState.selectedTripId = itinRes.itineraries[0].id;
    }

    this.mainEl.innerHTML = renderItineraryView({
      itineraries: itinRes.itineraries,
      selectedTripId: this.itinState.selectedTripId,
      destinations: destRes.destinations,
      properties: propRes.properties,
      user: this.model.user
    });
  }

  async loadReviews() {
    const [destRes, propRes] = await Promise.all([
      this.model.fetchDestinations(),
      this.model.fetchProperties()
    ]);
    const destinations = destRes.destinations;
    const properties = propRes.properties;

    if (!this.revState.placeId) {
      this.revState.placeId = this.revState.placeType === 'property'
        ? (properties[0]?.id || null)
        : (destinations[0]?.id || null);
    }

    const query = this.revState.placeType === 'property'
      ? { property_id: this.revState.placeId }
      : { destination_id: this.revState.placeId };

    const reviewData = this.revState.placeId
      ? await this.model.fetchReviews(query)
      : { reviews: [], count: 0, averageRating: null, breakdown: {}, canReview: false };

    let adminReports = [];
    if (this.model.user?.role === 'admin') {
      const rep = await this.model.fetchReportsQueue();
      adminReports = rep.reports;
    }

    this.mainEl.innerHTML = renderReviewsView({
      destinations,
      properties,
      selectedPlaceType: this.revState.placeType,
      selectedPlaceId: this.revState.placeId,
      reviewData,
      adminReports,
      user: this.model.user
    });
  }

  async loadAdmin() {
    if (!this.model.user || this.model.user.role !== 'admin') {
      this.mainEl.innerHTML = renderAdminView({ activeTab: 'overview', user: this.model.user });
      return;
    }
    const [overview, destRes, usersRes, propsRes, catsRes, annsRes, repsRes, analytics, logsRes] = await Promise.all([
      this.model.fetchAdminOverview(),
      this.model.fetchDestinations({ includeAll: 'true' }),
      this.model.fetchAdminUsers(),
      this.model.fetchAdminProperties(),
      this.model.fetchAdminCategories(),
      this.model.fetchAdminAnnouncements(),
      this.model.fetchReportsQueue(),
      this.model.fetchAnalytics(this.adminState.dateRange.start, this.adminState.dateRange.end),
      this.model.fetchActivityLogs()
    ]);
    this.adminState.categories = catsRes.categories || [];
    this.destState.categories = catsRes.categories || [];

    this.mainEl.innerHTML = renderAdminView({
      activeTab: this.adminState.activeTab,
      overview,
      destinations: destRes.destinations,
      users: usersRes.users,
      properties: propsRes.properties,
      categories: catsRes.categories,
      announcements: annsRes.announcements,
      reports: repsRes.reports,
      analytics,
      logs: logsRes.logs,
      dateRange: this.adminState.dateRange,
      user: this.model.user,
      token: this.model.token
    });
  }

  loadAuth() {
    this.mainEl.innerHTML = renderAuthView({
      user: this.model.user,
      authTab: this.authState.tab
    });
  }

  async loadNotifications() {
    if (!this.model.user) {
      this.mainEl.innerHTML = renderNotificationsView({ notifications: [], unreadCount: 0, filter: 'all', user: null });
      return;
    }
    const data = await this.model.fetchNotifications(this.notifState.filter);
    this.updateNavigationUI();
    this.mainEl.innerHTML = renderNotificationsView({
      notifications: data.notifications,
      unreadCount: data.unreadCount,
      filter: this.notifState.filter,
      user: this.model.user
    });
  }

  // ==================== MODALS FOR CLEAN INTERACTION ====================
  renderTripSuggestions(query = '') {
    const menu = document.getElementById('trip-suggest-menu');
    if (!menu) return;
    const allServices = [
      ...(this.itinState.destinations || []).map((d) => ({
        name: d.name,
        barangay: d.barangay,
        badge: d.category_name || 'Destination',
        isStay: false
      })),
      ...(this.itinState.properties || []).map((p) => ({
        name: p.name,
        barangay: p.barangay,
        badge: 'Accommodation',
        isStay: true
      }))
    ];

    const q = String(query || '').trim().toLowerCase();
    const matches = q
      ? allServices.filter(
          (item) =>
            item.name.toLowerCase().includes(q) ||
            item.barangay.toLowerCase().includes(q) ||
            item.badge.toLowerCase().includes(q)
        )
      : allServices;

    if (!matches.length) {
      menu.innerHTML = '<div class="muted-small" style="padding:0.5rem 0.7rem;">No matching place — you can still type any custom trip title.</div>';
    } else {
      menu.innerHTML = matches
        .map(
          (item) => `
        <button type="button" class="suggest-item" role="option" data-pick-trip-place="${escapeHtml(item.name)}">
          <span>
            <strong>${escapeHtml(item.name)}</strong>
            <small>${escapeHtml(item.barangay)}</small>
          </span>
          <span class="badge ${item.isStay ? 'badge-purple' : 'badge-teal'}">${escapeHtml(item.badge)}</span>
        </button>`
        )
        .join('');
    }
    menu.classList.remove('hidden');
  }

  openAddDestinationModal() {
    const cats = this.adminState.categories.length ? this.adminState.categories : this.destState.categories;
    this.openModal(
      'Add New Mati City Destination',
      `<form id="modal-add-dest-form" class="form-grid" enctype="multipart/form-data">
        <div class="form-group"><label>Destination Name</label><input type="text" name="name" required placeholder="e.g., Waniban Island" /></div>
        <div class="form-group"><label>Category</label>
          <select name="category_id" required>
            ${cats.map((c) => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join('')}
          </select>
        </div>
        <div class="form-group"><label>Barangay</label><input type="text" name="barangay" required placeholder="e.g., Brgy. Dahican" /></div>
        <div class="form-group"><label>Entrance Fee (PHP)</label><input type="number" name="entrance_fee" min="0" value="0" required /></div>
        <div class="form-group"><label>Latitude</label><input type="number" name="latitude" step="0.0001" value="6.9550" required /></div>
        <div class="form-group"><label>Longitude</label><input type="number" name="longitude" step="0.0001" value="126.2160" required /></div>
        <div class="form-group"><label>Opening Hours</label><input type="text" name="hours" value="6:00 AM – 6:00 PM daily" required /></div>
        <div class="form-group"><label>Contact Details</label><input type="text" name="contact" value="(087) 388-3000" required /></div>
        <div class="form-group full"><label>Short Summary</label><input type="text" name="short_description" required placeholder="1–2 sentence card overview" /></div>
        <div class="form-group full"><label>Full Description</label><textarea name="description" required></textarea></div>
        <div class="form-group full"><label>Visitor Safety Reminders</label><input type="text" name="safety_notes" value="Follow posted local advisories and keep Mati clean." required /></div>
        <div class="form-group full">
          <label for="add-dest-photo">Upload Destination Photo (JPG, PNG, WEBP — max 5MB)</label>
          <input type="file" id="add-dest-photo" name="photo" accept="image/jpeg,image/png,image/webp" required />
          <div id="add-dest-photo-preview" class="photo-preview-box hidden"></div>
        </div>
        <div class="form-group full">
          <label class="checkbox-row"><input type="checkbox" name="is_featured" value="1" /> Feature on Home Dashboard</label>
        </div>
        <div class="form-group full"><button type="submit" class="btn btn-purple">Publish Destination</button></div>
      </form>`
    );

    const fileInp = document.getElementById('add-dest-photo');
    const previewBox = document.getElementById('add-dest-photo-preview');
    fileInp?.addEventListener('change', () => {
      const f = fileInp.files && fileInp.files[0];
      if (f && previewBox) {
        const url = URL.createObjectURL(f);
        previewBox.innerHTML = `<img src="${url}" alt="Selected destination preview" />`;
        previewBox.classList.remove('hidden');
      } else if (previewBox) {
        previewBox.classList.add('hidden');
        previewBox.innerHTML = '';
      }
    });

    document.getElementById('modal-add-dest-form')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      try {
        const res = await this.model.createDestination(new FormData(ev.target));
        this.closeModal();
        this.showToast(res.message, 'success');
        if (this.currentRoute === 'admin') await this.loadAdmin();
        else await this.loadDestinations();
      } catch (err) {
        this.showToast(err.message, 'error');
      }
    });
  }

  openPropertyDetailsModal(propId) {
    const prop = this.model.properties.find((p) => String(p.id) === String(propId));
    if (!prop) return;
    const isVerifiedTourist = this.model.user?.role === 'tourist' && Boolean(this.model.user.email_verified_at);
    const roomsHtml = (prop.rooms || []).length
      ? prop.rooms
          .map(
            (rm) => `
          <div class="feed-item">
            <div class="section-header" style="margin-bottom:0.2rem;">
              <strong>${escapeHtml(rm.name)}</strong>
              <strong>${formatPHP(rm.price_per_night)} / night</strong>
            </div>
            <div class="muted-small">Capacity: up to ${rm.capacity} guest(s) • ${rm.quantity} unit(s) • ${escapeHtml(rm.amenities || 'Standard')}</div>
          </div>`
          )
          .join('')
      : '<p class="muted-small">No active rooms listed.</p>';

    this.openModal(
      prop.name,
      `<img src="${escapeHtml(prop.image_url)}" alt="${escapeHtml(prop.name)}" style="border-radius:10px;margin-bottom:0.9rem;border:1px solid var(--border);" />
       <p style="margin:0 0 0.5rem;"><strong>Address:</strong> ${escapeHtml(prop.address)} (${escapeHtml(prop.barangay)})</p>
       <p style="margin:0 0 0.75rem;color:var(--ink-soft);">${escapeHtml(prop.description)}</p>
       <p class="muted-small" style="margin-bottom:0.9rem;"><strong>Amenities:</strong> ${escapeHtml(prop.amenities || '—')}<br><strong>Cancellation &amp; Payment Policy:</strong> ${escapeHtml(prop.policy)}</p>
       <h4 style="margin:0 0 0.55rem;color:var(--navy);">Available Room Types</h4>
       <div class="list-stack" style="margin-bottom:1rem;">${roomsHtml}</div>
       <div class="btn-group" style="justify-content:flex-end;">
         <button type="button" class="btn btn-outline btn-sm" id="modal-prop-reviews-btn">Read Reviews</button>
         ${
           isVerifiedTourist
             ? `<button type="button" class="btn btn-primary btn-sm" id="modal-prop-book-btn">Reserve at This Property →</button>`
             : !this.model.user
             ? `<a href="#auth" class="btn btn-primary btn-sm" id="modal-prop-signin">Sign In as Tourist to Reserve</a>`
             : ''
         }
       </div>`
    );

    document.getElementById('modal-prop-reviews-btn')?.addEventListener('click', () => {
      this.closeModal();
      this.revState.placeType = 'property';
      this.revState.placeId = prop.id;
      window.location.hash = '#reviews';
    });
    document.getElementById('modal-prop-signin')?.addEventListener('click', () => this.closeModal());
    document.getElementById('modal-prop-book-btn')?.addEventListener('click', async () => {
      this.closeModal();
      this.resState.propertyId = String(prop.id);
      this.resState.roomId = prop.rooms?.[0] ? String(prop.rooms[0].id) : '';
      this.resState.availability = null;
      await this.loadReservations();
      document.getElementById('booking-section')?.scrollIntoView({ behavior: 'smooth' });
    });
  }

  // ==================== EVENT HANDLERS ====================
  async handleMainClick(e) {
    const target = e.target.closest('button, a');
    if (!target) return;

    // Password show/hide toggle
    if (target.dataset.togglePw) {
      const inp = document.getElementById(target.dataset.togglePw);
      if (inp) {
        const isPw = inp.type === 'password';
        inp.type = isPw ? 'text' : 'password';
        target.textContent = isPw ? 'Hide' : 'Show';
      }
      return;
    }

    // Itinerary Create New Trip auto-suggest selection
    if (target.dataset.pickTripPlace) {
      const titleInput = document.getElementById('create-trip-title');
      if (titleInput) {
        titleInput.value = target.dataset.pickTripPlace;
        titleInput.focus();
      }
      document.getElementById('trip-suggest-menu')?.classList.add('hidden');
      return;
    }

    // Interactive star picker
    if (target.dataset.pickStar) {
      const val = Number(target.dataset.pickStar);
      const hidden = document.getElementById('rev-rating-input');
      const lbl = document.getElementById('rev-rating-label');
      if (hidden) hidden.value = String(val);
      if (lbl) lbl.textContent = `${val} / 5`;
      document.querySelectorAll('.star-pick-btn').forEach((btn) => {
        btn.classList.toggle('filled', Number(btn.dataset.pickStar) <= val);
      });
      return;
    }

    // Auth tab switcher
    if (target.dataset.authTab) {
      this.authState.tab = target.dataset.authTab;
      this.loadAuth();
      return;
    }

    // Owner tab switcher
    if (target.dataset.ownerTab) {
      this.ownerState.activeTab = target.dataset.ownerTab;
      await this.loadOwnerPortal();
      return;
    }

    // Dashboard category pills
    if (target.dataset.dashCat) {
      this.dashState.category = target.dataset.dashCat;
      await this.loadDashboard();
      return;
    }

    // Destinations actions
    if (target.id === 'btn-open-add-dest-modal') {
      this.openAddDestinationModal();
      return;
    }

    if (target.id === 'btn-close-dest-detail') {
      this.destState.selectedDetail = null;
      await this.loadDestinations();
      return;
    }

    if (target.dataset.action === 'view-destination') {
      const detail = await this.model.fetchDestinationById(target.dataset.id);
      this.destState.selectedDetail = detail;
      window.location.hash = '#destinations';
      if (this.currentRoute === 'destinations') await this.loadDestinations();
      setTimeout(() => document.getElementById('destination-detail-box')?.scrollIntoView({ behavior: 'smooth' }), 150);
      return;
    }

    if (target.dataset.action === 'select-dest-detail') {
      this.destState.selectedDetail = await this.model.fetchDestinationById(target.dataset.id);
      await this.loadDestinations();
      document.getElementById('destination-detail-box')?.scrollIntoView({ behavior: 'smooth' });
      return;
    }

    if (target.id === 'dest-reset-btn') {
      this.destState = { ...this.destState, search: '', category: 'All', barangay: 'All', minRating: '', selectedDetail: null };
      await this.loadDestinations();
      return;
    }

    if (target.dataset.action === 'admin-dest-status') {
      try {
        const res = await this.model.setDestinationStatus(target.dataset.id, target.dataset.status);
        this.showToast(res.message, 'success');
        if (this.currentRoute === 'admin') await this.loadAdmin();
        else await this.loadDestinations();
      } catch (err) {
        this.showToast(err.message, 'error');
      }
      return;
    }

    if (target.dataset.action === 'admin-edit-dest') {
      const { destination } = await this.model.fetchDestinationById(target.dataset.id);
      this.openModal(
        `Edit Destination: ${destination.name}`,
        `<form id="modal-edit-dest-form" data-id="${destination.id}" enctype="multipart/form-data">
          <div class="form-group"><label>Name</label><input type="text" name="name" value="${escapeHtml(destination.name)}" required /></div>
          <div class="form-group"><label>Barangay</label><input type="text" name="barangay" value="${escapeHtml(destination.barangay)}" required /></div>
          <div class="form-group"><label>Entrance Fee (PHP)</label><input type="number" name="entrance_fee" value="${destination.entrance_fee}" min="0" required /></div>
          <div class="form-group"><label>Opening Hours</label><input type="text" name="hours" value="${escapeHtml(destination.hours)}" required /></div>
          <div class="form-group"><label>Short Summary</label><input type="text" name="short_description" value="${escapeHtml(destination.short_description)}" required /></div>
          <div class="form-group">
            <label for="edit-dest-photo">Replace Destination Photo (optional — JPG, PNG, WEBP, max 5MB)</label>
            <input type="file" id="edit-dest-photo" name="photo" accept="image/jpeg,image/png,image/webp" />
            <div id="edit-dest-photo-preview" class="photo-preview-box"><img src="${escapeHtml(destination.image_url)}" alt="${escapeHtml(destination.name)}" /></div>
          </div>
          <div class="form-group"><label>Safety Reminders</label><textarea name="safety_notes" required>${escapeHtml(destination.safety_notes)}</textarea></div>
          <button type="submit" class="btn btn-purple">Save Destination Changes</button>
        </form>`
      );
      const editFileInp = document.getElementById('edit-dest-photo');
      const editPreview = document.getElementById('edit-dest-photo-preview');
      editFileInp?.addEventListener('change', () => {
        const f = editFileInp.files && editFileInp.files[0];
        if (f && editPreview) {
          editPreview.innerHTML = `<img src="${URL.createObjectURL(f)}" alt="Updated photo preview" />`;
        }
      });
      document.getElementById('modal-edit-dest-form')?.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        try {
          await this.model.updateDestination(ev.target.dataset.id, new FormData(ev.target));
          this.closeModal();
          this.showToast('Destination record updated.', 'success');
          if (this.currentRoute === 'admin') await this.loadAdmin();
          else await this.loadDestinations();
        } catch (err) {
          this.showToast(err.message, 'error');
        }
      });
      return;
    }

    // Map interactions
    if (target.dataset.mapType) {
      this.mapState.type = target.dataset.mapType;
      await this.loadMap();
      return;
    }

    if (target.dataset.action === 'focus-map-marker') {
      const found = (this.mapAllPlaces || []).find(
        (p) => p.type === target.dataset.placeType && String(p.id) === String(target.dataset.id)
      );
      if (found) {
        this.selectMapPlace(found, true);
      }
      return;
    }

    if (target.id === 'btn-map-fit') {
      if (this.leafletMap && this.mapBounds && this.mapBounds.length) {
        this.leafletMap.fitBounds(this.mapBounds, { padding: [36, 36] });
      }
      return;
    }

    if (target.id === 'btn-map-locate') {
      if (!navigator.geolocation) {
        this.showToast('Geolocation is not supported by your browser.', 'error');
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const { latitude, longitude } = pos.coords;
          if (this.leafletMap && typeof window.L !== 'undefined') {
            if (this.userLocationMarker) this.leafletMap.removeLayer(this.userLocationMarker);
            this.userLocationMarker = window.L.marker([latitude, longitude], {
              icon: window.L.divIcon({ className: '', html: '<div class="map-pin-user"></div>', iconSize: [18, 18] })
            })
              .addTo(this.leafletMap)
              .bindPopup('<strong>Your Current Location</strong>')
              .openPopup();
            this.leafletMap.flyTo([latitude, longitude], 14, { duration: 0.8 });
          }
        },
        () => this.showToast('Location permission denied or unavailable.', 'error')
      );
      return;
    }

    if (target.dataset.action === 'map-open-property') {
      this.resState.propertyId = String(target.dataset.id);
      this.resState.availability = null;
      window.location.hash = '#reservations';
      return;
    }

    if (target.id === 'clear-itinerary-overlay') {
      this.model.selectedItineraryForMap = null;
      await this.loadMap();
      return;
    }

    // Reservations actions
    if (target.dataset.action === 'view-property-modal') {
      this.openPropertyDetailsModal(target.dataset.id);
      return;
    }

    if (target.dataset.action === 'pick-property-book') {
      this.resState.propertyId = target.dataset.id;
      const prop = this.model.properties.find((p) => String(p.id) === String(target.dataset.id));
      this.resState.roomId = prop?.rooms?.[0] ? String(prop.rooms[0].id) : '';
      this.resState.availability = null;
      await this.loadReservations();
      document.getElementById('booking-section')?.scrollIntoView({ behavior: 'smooth' });
      return;
    }

    if (target.id === 'btn-check-avail') {
      await this.runAvailabilityCheck();
      return;
    }

    if (target.dataset.action === 'cancel-reservation') {
      const resId = target.dataset.id;
      const refNo = target.dataset.ref || '';
      this.openConfirmModal({
        title: 'Cancel Reservation Request',
        message: `Are you sure you want to cancel reservation ${refNo}? The property owner will be notified immediately.`,
        confirmLabel: 'Yes, Cancel Reservation',
        onConfirm: async () => {
          try {
            const res = await this.model.cancelReservation(resId);
            this.showToast(res.message, 'success');
            await this.loadReservations();
          } catch (err) {
            this.showToast(err.message, 'error');
          }
        }
      });
      return;
    }

    // Owner actions
    if (target.dataset.action === 'owner-decide-res') {
      try {
        const res = await this.model.decideReservation(target.dataset.id, target.dataset.decision);
        this.showToast(res.message, 'success');
        if (this.currentRoute === 'owner') await this.loadOwnerPortal();
        else if (this.currentRoute === 'dashboard') await this.loadDashboard();
      } catch (err) {
        this.showToast(err.message, 'error');
      }
      return;
    }

    if (target.dataset.action === 'owner-edit-property') {
      const prop = this.ownerState.properties.find((p) => String(p.id) === String(target.dataset.id));
      if (!prop) return;
      this.openModal(
        `Edit Property: ${prop.name}`,
        `<form id="modal-edit-prop-form" data-id="${prop.id}" enctype="multipart/form-data">
          <div class="form-group"><label>Property Name</label><input type="text" name="name" value="${escapeHtml(prop.name)}" required /></div>
          <div class="form-group"><label>Barangay</label><input type="text" name="barangay" value="${escapeHtml(prop.barangay)}" required /></div>
          <div class="form-group"><label>Address</label><input type="text" name="address" value="${escapeHtml(prop.address)}" required /></div>
          <div class="form-group"><label>Contact</label><input type="tel" name="contact" value="${escapeHtml(prop.contact)}" required /></div>
          <div class="form-group"><label>Amenities</label><input type="text" name="amenities" value="${escapeHtml(prop.amenities || '')}" /></div>
          <div class="form-group"><label>Description</label><textarea name="description" required>${escapeHtml(prop.description)}</textarea></div>
          <div class="form-group"><label>Cancellation &amp; House Policy</label><textarea name="policy" required>${escapeHtml(prop.policy)}</textarea></div>
          <div class="form-group"><label>Replace Cover Photo (optional — JPG, PNG, WEBP)</label><input type="file" name="photo" accept="image/jpeg,image/png,image/webp" /></div>
          <div class="form-group"><label>Replace Business Permit (optional)</label><input type="file" name="permit" accept=".pdf,.jpg,.jpeg,.png,.webp" /></div>
          <button type="submit" class="btn btn-purple">Save Property Changes</button>
        </form>`
      );
      document.getElementById('modal-edit-prop-form')?.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        try {
          const res = await this.model.updateProperty(ev.target.dataset.id, new FormData(ev.target));
          this.closeModal();
          this.showToast(res.message, 'success');
          await this.loadOwnerPortal();
        } catch (err) {
          this.showToast(err.message, 'error');
        }
      });
      return;
    }

    if (target.dataset.action === 'owner-edit-room') {
      const allRooms = this.ownerState.properties.flatMap((p) => p.rooms || []);
      const room = allRooms.find((r) => String(r.id) === String(target.dataset.id));
      if (!room) return;
      this.openModal(
        `Edit Room: ${room.name}`,
        `<form id="modal-edit-room-form" data-id="${room.id}" class="form-grid">
          <div class="form-group full"><label>Room Name</label><input type="text" name="name" value="${escapeHtml(room.name)}" required /></div>
          <div class="form-group"><label>Capacity (Guests)</label><input type="number" name="capacity" min="1" value="${room.capacity}" required /></div>
          <div class="form-group"><label>Nightly Rate (PHP)</label><input type="number" name="price_per_night" min="0" step="50" value="${room.price_per_night}" required /></div>
          <div class="form-group"><label>Total Units</label><input type="number" name="quantity" min="1" value="${room.quantity}" required /></div>
          <div class="form-group"><label>Status</label>
            <select name="status">
              <option value="active" ${room.status === 'active' ? 'selected' : ''}>Active</option>
              <option value="inactive" ${room.status === 'inactive' ? 'selected' : ''}>Inactive</option>
            </select>
          </div>
          <div class="form-group full"><label>Amenities</label><input type="text" name="amenities" value="${escapeHtml(room.amenities || '')}" /></div>
          <div class="form-group full"><button type="submit" class="btn btn-purple">Save Room Changes</button></div>
        </form>`
      );
      document.getElementById('modal-edit-room-form')?.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        try {
          const res = await this.model.updateRoom(ev.target.dataset.id, Object.fromEntries(new FormData(ev.target).entries()));
          this.closeModal();
          this.showToast(res.message, 'success');
          await this.loadOwnerPortal();
        } catch (err) {
          this.showToast(err.message, 'error');
        }
      });
      return;
    }

    if (target.dataset.action === 'delete-block') {
      try {
        await this.model.deleteRoomBlock(target.dataset.id);
        this.showToast('Date block removed.', 'success');
        await this.loadOwnerPortal();
      } catch (err) {
        this.showToast(err.message, 'error');
      }
      return;
    }

    // Itinerary actions
    if (target.dataset.action === 'delete-trip') {
      const tripId = target.dataset.id;
      const tripTitle = target.dataset.title || 'this trip';
      this.openConfirmModal({
        title: 'Delete Itinerary',
        message: `Delete "${tripTitle}" and all of its planned stops?`,
        confirmLabel: 'Delete Trip',
        onConfirm: async () => {
          await this.model.deleteItinerary(tripId);
          this.itinState.selectedTripId = null;
          this.showToast('Trip deleted.', 'success');
          await this.loadItineraries();
        }
      });
      return;
    }

    if (target.dataset.action === 'delete-itin-item') {
      await this.model.deleteItineraryItem(target.dataset.id);
      this.showToast('Stop removed.', 'success');
      await this.loadItineraries();
      return;
    }

    if (target.dataset.action === 'move-itin-item') {
      const trip = this.itinState.trips.find((t) => String(t.id) === String(target.dataset.trip));
      if (!trip) return;
      const idx = Number(target.dataset.idx);
      const dir = Number(target.dataset.dir);
      const ids = trip.items.map((i) => i.id);
      [ids[idx], ids[idx + dir]] = [ids[idx + dir], ids[idx]];
      await this.model.reorderItinerary(trip.id, ids);
      await this.loadItineraries();
      return;
    }

    if (target.dataset.action === 'edit-itin-item') {
      this.openModal(
        'Edit Itinerary Stop',
        `<form id="modal-edit-itin-form" data-id="${target.dataset.id}">
          <div class="form-group"><label>Day Number</label><input type="number" name="day_no" min="1" value="${escapeHtml(target.dataset.day)}" required /></div>
          <div class="form-group"><label>Start Time</label><input type="time" name="start_time" value="${escapeHtml(target.dataset.time)}" required /></div>
          <div class="form-group"><label>Notes</label><input type="text" name="notes" value="${escapeHtml(target.dataset.notes)}" /></div>
          <div class="form-group"><label>Estimated Cost (PHP)</label><input type="number" name="estimated_cost" min="0" value="${escapeHtml(target.dataset.cost)}" required /></div>
          <button type="submit" class="btn btn-primary">Save Stop</button>
        </form>`
      );
      document.getElementById('modal-edit-itin-form')?.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        await this.model.updateItineraryItem(ev.target.dataset.id, Object.fromEntries(new FormData(ev.target).entries()));
        this.closeModal();
        this.showToast('Itinerary stop updated.', 'success');
        await this.loadItineraries();
      });
      return;
    }

    if (target.id === 'btn-itin-map') {
      const trip = this.itinState.trips.find((t) => String(t.id) === String(target.dataset.tripId));
      if (trip) {
        this.model.selectedItineraryForMap = trip;
        this.mapState.selectedPlace = null;
        window.location.hash = '#map';
      }
      return;
    }

    if (target.id === 'btn-itin-print' || target.id === 'btn-admin-print') {
      window.print();
      return;
    }

    // Reviews actions
    if (target.dataset.action === 'open-place-reviews') {
      this.revState.placeType = target.dataset.placeType;
      this.revState.placeId = target.dataset.id;
      window.location.hash = '#reviews';
      if (this.currentRoute === 'reviews') await this.loadReviews();
      return;
    }

    if (target.dataset.action === 'report-review') {
      const reviewId = target.dataset.id;
      this.openModal(
        'Report Unsuitable Review',
        `<form id="modal-report-review-form" data-id="${reviewId}">
          <div class="form-group">
            <label for="rep-reason">Reason for reporting</label>
            <textarea id="rep-reason" name="reason" required minlength="5" placeholder="Describe why this review violates community guidelines (e.g., spam, abusive content, unrelated promotion)..."></textarea>
          </div>
          <button type="submit" class="btn btn-danger btn-sm">Submit Report</button>
        </form>`
      );
      document.getElementById('modal-report-review-form')?.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const { reason } = Object.fromEntries(new FormData(ev.target).entries());
        try {
          const res = await this.model.reportReview(ev.target.dataset.id, reason);
          this.closeModal();
          this.showToast(res.message, 'success');
        } catch (err) {
          this.showToast(err.message, 'error');
        }
      });
      return;
    }

    if (target.dataset.action === 'moderate-review') {
      try {
        const res = await this.model.moderateReview(target.dataset.id, target.dataset.modAction);
        this.showToast(res.message, 'success');
        if (this.currentRoute === 'admin') await this.loadAdmin();
        else await this.loadReviews();
      } catch (err) {
        this.showToast(err.message, 'error');
      }
      return;
    }

    // Admin actions
    if (target.dataset.adminTab) {
      this.adminState.activeTab = target.dataset.adminTab;
      await this.loadAdmin();
      return;
    }

    if (target.dataset.action === 'admin-user-verify') {
      try {
        const res = await this.model.verifyUserByAdmin(target.dataset.id);
        this.showToast(res.message, 'success');
        await this.loadAdmin();
      } catch (err) {
        this.showToast(err.message, 'error');
      }
      return;
    }

    if (target.dataset.action === 'admin-user-status') {
      try {
        const res = await this.model.setUserStatus(target.dataset.id, target.dataset.status);
        this.showToast(res.message, 'success');
        await this.loadAdmin();
      } catch (err) {
        this.showToast(err.message, 'error');
      }
      return;
    }

    if (target.dataset.action === 'admin-prop-decide') {
      const propId = target.dataset.id;
      const propName = target.dataset.name || 'Property';
      const decision = target.dataset.decision;
      const defaultMsg = decision === 'Approved'
        ? 'Verified Mati City business permit and property details.'
        : 'Incomplete or unreadable business permit document.';
      this.openModal(
        `${decision} Property: ${propName}`,
        `<form id="modal-prop-decision-form" data-id="${propId}" data-decision="${decision}">
          <div class="form-group">
            <label for="dec-reason">Administrator Remarks (sent to the owner &amp; logged)</label>
            <textarea id="dec-reason" name="reason" required minlength="4">${escapeHtml(defaultMsg)}</textarea>
          </div>
          <button type="submit" class="btn ${decision === 'Approved' ? 'btn-success' : 'btn-danger'} btn-sm">Confirm ${escapeHtml(decision)}</button>
        </form>`
      );
      document.getElementById('modal-prop-decision-form')?.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const { reason } = Object.fromEntries(new FormData(ev.target).entries());
        try {
          const res = await this.model.decidePropertyApproval(ev.target.dataset.id, ev.target.dataset.decision, reason);
          this.closeModal();
          this.showToast(res.message, 'success');
          await this.loadAdmin();
        } catch (err) {
          this.showToast(err.message, 'error');
        }
      });
      return;
    }

    if (target.dataset.action === 'admin-del-cat') {
      try {
        await this.model.deleteCategory(target.dataset.id);
        this.showToast('Category deleted.', 'success');
        await this.loadAdmin();
      } catch (err) {
        this.showToast(err.message, 'error');
      }
      return;
    }

    if (target.dataset.action === 'admin-del-ann') {
      await this.model.deleteAnnouncement(target.dataset.id);
      this.showToast('Announcement deleted.', 'success');
      await this.loadAdmin();
      return;
    }

    // Auth actions
    if (target.id === 'toggle-forgot-btn') {
      document.getElementById('forgot-password-box')?.classList.toggle('hidden');
      return;
    }

    if (target.id === 'inline-privacy-link') {
      e.preventDefault();
      this.openPrivacyModal();
      return;
    }

    if (target.id === 'btn-resend-code') {
      try {
        const res = await this.model.resendVerification();
        this.showToast(res.message, 'success');
      } catch (err) {
        this.showToast(err.message, 'error');
      }
      return;
    }

    if (target.id === 'btn-request-deletion') {
      this.openModal(
        'Request Account Deletion (RA 10173)',
        `<form id="modal-delete-account-form">
          <p style="margin-top:0;color:var(--ink-soft);">Submit a formal account deletion request under the Philippine Data Privacy Act of 2012. Mati City Tourism administrators will review and process your request.</p>
          <div class="form-group">
            <label for="del-reason">Optional Reason</label>
            <input type="text" id="del-reason" name="reason" placeholder="e.g., No longer using the platform" />
          </div>
          <button type="submit" class="btn btn-danger btn-sm">Submit Deletion Request</button>
        </form>`
      );
      document.getElementById('modal-delete-account-form')?.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const { reason } = Object.fromEntries(new FormData(ev.target).entries());
        try {
          const res = await this.model.requestAccountDeletion(reason);
          this.closeModal();
          this.showToast(res.message, 'success');
        } catch (err) {
          this.showToast(err.message, 'error');
        }
      });
      return;
    }

    // Notifications actions
    if (target.dataset.notifFilter) {
      this.notifState.filter = target.dataset.notifFilter;
      await this.loadNotifications();
      return;
    }

    if (target.dataset.action === 'mark-notif-read') {
      await this.model.markNotificationRead(target.dataset.id);
      await this.loadNotifications();
      return;
    }

    if (target.id === 'btn-mark-all-read') {
      await this.model.markAllNotificationsRead();
      this.showToast('All notifications marked as read.', 'success');
      await this.loadNotifications();
    }
  }

  async handleMainSubmit(e) {
    const form = e.target;
    e.preventDefault();

    try {
      if (form.id === 'dest-filter-form') {
        const fd = new FormData(form);
        this.destState.search = fd.get('search') || '';
        this.destState.category = fd.get('category') || 'All';
        this.destState.barangay = fd.get('barangay') || 'All';
        this.destState.minRating = fd.get('minRating') || '';
        await this.loadDestinations();
        return;
      }

      if (form.id === 'owner-property-form') {
        const res = await this.model.createProperty(new FormData(form));
        this.showToast(res.message, 'success');
        form.reset();
        await this.loadOwnerPortal();
        return;
      }

      if (form.id === 'owner-room-form') {
        const data = Object.fromEntries(new FormData(form).entries());
        const res = await this.model.createRoom(data.property_id, data);
        this.showToast(res.message, 'success');
        form.reset();
        await this.loadOwnerPortal();
        return;
      }

      if (form.id === 'owner-block-form') {
        const data = Object.fromEntries(new FormData(form).entries());
        const res = await this.model.createRoomBlock(data.room_id, data);
        this.showToast(res.message, 'success');
        form.reset();
        await this.loadOwnerPortal();
        return;
      }

      if (form.id === 'reservation-form') {
        const data = Object.fromEntries(new FormData(form).entries());
        const check = validateReservationInput({
          roomId: data.room_id,
          checkIn: data.check_in,
          checkOut: data.check_out,
          guests: Number(data.guests),
          units: Number(data.units)
        });
        if (!check.valid) {
          this.showToast(check.errors[0], 'error');
          return;
        }
        const res = await this.model.createReservation(data);
        this.showToast(res.message, 'success');
        this.resState.availability = null;
        this.resState.notes = '';
        await this.loadReservations();
        return;
      }

      if (form.id === 'create-trip-form') {
        const data = Object.fromEntries(new FormData(form).entries());
        const check = validateItineraryInput({ title: data.title, startDate: data.start_date, endDate: data.end_date });
        if (!check.valid) {
          this.showToast(check.errors[0], 'error');
          return;
        }
        const res = await this.model.createItinerary(data);
        this.itinState.selectedTripId = res.itinerary.id;
        this.showToast('New Mati City trip created!', 'success');
        await this.loadItineraries();
        return;
      }

      if (form.id === 'add-itin-item-form') {
        const data = Object.fromEntries(new FormData(form).entries());
        const [kind, idVal] = String(data.place_id || '').split(':');
        const res = await this.model.addItineraryItem(data.itinerary_id, {
          destination_id: kind === 'dest' ? Number(idVal) : null,
          property_id: kind === 'prop' ? Number(idVal) : null,
          day_no: Number(data.day_no),
          start_time: data.start_time,
          notes: data.notes,
          estimated_cost: Number(data.estimated_cost)
        });
        this.showToast(res.message, 'success');
        await this.loadItineraries();
        return;
      }

      if (form.id === 'review-form') {
        const data = Object.fromEntries(new FormData(form).entries());
        const check = validateReviewInput({ rating: Number(data.rating), comment: data.comment });
        if (!check.valid) {
          this.showToast(check.errors[0], 'error');
          return;
        }
        const res = await this.model.submitReview({
          rating: Number(data.rating),
          comment: data.comment,
          destination_id: data.place_type === 'destination' ? Number(data.place_id) : null,
          property_id: data.place_type === 'property' ? Number(data.place_id) : null
        });
        this.showToast(res.message, 'success');
        await this.loadReviews();
        return;
      }

      if (form.id === 'admin-add-cat-form') {
        const { name } = Object.fromEntries(new FormData(form).entries());
        const res = await this.model.createCategory(name);
        this.showToast(res.message, 'success');
        await this.loadAdmin();
        return;
      }

      if (form.id === 'admin-announcement-form') {
        const res = await this.model.createAnnouncement(Object.fromEntries(new FormData(form).entries()));
        this.showToast(res.message, 'success');
        await this.loadAdmin();
        return;
      }

      if (form.id === 'admin-report-filter') {
        const data = Object.fromEntries(new FormData(form).entries());
        this.adminState.dateRange = { start: data.start_date, end: data.end_date };
        await this.loadAdmin();
        return;
      }

      if (form.id === 'register-form') {
        const fd = new FormData(form);
        const payload = {
          name: fd.get('name'),
          email: fd.get('email'),
          mobile: fd.get('mobile'),
          password: fd.get('password'),
          role: fd.get('role'),
          privacyConsent: fd.get('privacyConsent') === 'on'
        };
        const check = validateRegistration(payload);
        if (!check.valid) {
          this.showToast(check.errors[0], 'error');
          return;
        }
        const res = await this.model.register(payload);
        this.updateNavigationUI();
        this.showToast(res.message, 'success');
        this.loadAuth();
        return;
      }

      if (form.id === 'login-form') {
        const res = await this.model.login(Object.fromEntries(new FormData(form).entries()));
        this.updateNavigationUI();
        this.showToast(`Welcome back, ${res.user.name}!`, 'success');
        if (res.user.role === 'admin') window.location.hash = '#admin';
        else if (res.user.role === 'owner') window.location.hash = '#owner';
        else window.location.hash = '#dashboard';
        return;
      }

      if (form.id === 'forgot-form') {
        const { email } = Object.fromEntries(new FormData(form).entries());
        const res = await this.model.forgotPassword(email);
        this.showToast(res.message, 'success');
        return;
      }

      if (form.id === 'reset-form') {
        const res = await this.model.resetPassword(Object.fromEntries(new FormData(form).entries()));
        this.showToast(res.message, 'success');
        form.reset();
        return;
      }

      if (form.id === 'verify-email-form') {
        const { verificationToken } = Object.fromEntries(new FormData(form).entries());
        const res = await this.model.verifyEmail(verificationToken);
        this.showToast(res.message, 'success');
        this.updateNavigationUI();
        this.loadAuth();
        return;
      }

      if (form.id === 'profile-form') {
        const res = await this.model.updateProfile(Object.fromEntries(new FormData(form).entries()));
        this.updateNavigationUI();
        this.showToast(res.message, 'success');
        this.loadAuth();
      }
    } catch (err) {
      this.showToast(err.message, 'error');
    }
  }

  async handleMainChange(e) {
    const el = e.target;

    if (el.id === 'map-cat-select') {
      this.mapState.category = el.value;
      await this.loadMap();
      return;
    }

    if (el.id === 'res-property') {
      const notesEl = document.getElementById('res-notes');
      if (notesEl) this.resState.notes = notesEl.value;
      this.resState.propertyId = el.value;
      const prop = this.model.properties.find((p) => String(p.id) === String(el.value));
      this.resState.roomId = prop?.rooms?.[0] ? String(prop.rooms[0].id) : '';
      this.resState.availability = null;
      await this.loadReservations();
      return;
    }

    if (['res-room', 'res-checkin', 'res-checkout', 'res-units', 'res-guests'].includes(el.id)) {
      await this.runAvailabilityCheck();
      return;
    }

    if (el.id === 'itin-trip-select') {
      this.itinState.selectedTripId = el.value;
      await this.loadItineraries();
      return;
    }

    if (el.id === 'itin-stop-type') {
      const placeSelect = document.getElementById('itin-place-select');
      const costInput = document.getElementById('itin-cost');
      if (!placeSelect) return;
      if (el.value === 'property') {
        const props = this.itinState.properties || [];
        placeSelect.innerHTML = props
          .map((p) => `<option value="prop:${p.id}" data-cost="${p.min_rate || 0}">${escapeHtml(p.name)} (${formatPHP(p.min_rate || 0)}/night)</option>`)
          .join('');
        if (costInput) costInput.value = props[0] ? String(props[0].min_rate || 0) : '0';
      } else {
        const dests = this.itinState.destinations || [];
        placeSelect.innerHTML = dests
          .map((d) => `<option value="dest:${d.id}" data-cost="${d.entrance_fee}">${escapeHtml(d.name)} (Entrance ${formatPHP(d.entrance_fee)})</option>`)
          .join('');
        if (costInput) costInput.value = dests[0] ? String(dests[0].entrance_fee || 0) : '0';
      }
      return;
    }

    if (el.id === 'itin-place-select') {
      const opt = el.options[el.selectedIndex];
      const costInput = document.getElementById('itin-cost');
      if (opt && costInput) costInput.value = opt.dataset.cost || '0';
      return;
    }

    if (el.id === 'rev-place-type') {
      this.revState.placeType = el.value;
      this.revState.placeId = null;
      await this.loadReviews();
      return;
    }

    if (el.id === 'rev-place-id') {
      this.revState.placeId = el.value;
      await this.loadReviews();
    }
  }

  handleMainInput(e) {
    if (e.target.id === 'create-trip-title') {
      this.renderTripSuggestions(e.target.value);
      return;
    }

    if (e.target.id === 'dash-search-input') {
      this.dashState.search = e.target.value;
      const data = this.model.dashboardCache;
      const grid = document.getElementById('dash-destinations-grid');
      if (data && grid) {
        grid.innerHTML = renderDashboardCards(data.featuredDestinations || [], {
          search: this.dashState.search,
          category: this.dashState.category
        });
      }
    }

    if (e.target.id === 'map-search-input') {
      this.mapState.search = e.target.value;
      clearTimeout(this._mapSearchDebounce);
      this._mapSearchDebounce = setTimeout(async () => {
        await this.loadMap();
        const input = document.getElementById('map-search-input');
        if (input) {
          input.focus();
          input.setSelectionRange(input.value.length, input.value.length);
        }
      }, 280);
    }
  }

  async runAvailabilityCheck() {
    const form = document.getElementById('reservation-form');
    if (!form) return;
    const fd = new FormData(form);
    this.resState.propertyId = fd.get('property_id');
    this.resState.roomId = fd.get('room_id');
    this.resState.checkIn = fd.get('check_in');
    this.resState.checkOut = fd.get('check_out');
    this.resState.guests = Number(fd.get('guests') || 1);
    this.resState.units = Number(fd.get('units') || 1);
    this.resState.notes = fd.get('notes') || '';

    if (!this.resState.roomId || !this.resState.checkIn || !this.resState.checkOut) return;
    try {
      this.resState.availability = await this.model.checkAvailability({
        room_id: this.resState.roomId,
        check_in: this.resState.checkIn,
        check_out: this.resState.checkOut,
        units: this.resState.units
      });
      const summaryEl = document.getElementById('res-summary-body');
      if (summaryEl) {
        summaryEl.innerHTML = renderAvailabilitySummaryHtml(this.resState.availability, this.resState.units);
      }
    } catch (err) {
      this.showToast(err.message, 'error');
    }
  }

  performLogout() {
    this.model.logout();
    this.resState.availability = null;
    this.updateNavigationUI();
    this.showToast('You have been signed out.', 'info');
    window.location.hash = '#dashboard';
    if (this.currentRoute === 'dashboard') this.loadDashboard();
  }
}
