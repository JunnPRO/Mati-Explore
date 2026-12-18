import { escapeHtml, formatPHP, formatStars, buildGoogleMapsDirectionsUrl } from '../utils/formatting.js';
import { findNearbyPlaces } from '../utils/pureLogic.js';

export function renderSelectedLocationPanel(selectedPlace, user) {
  if (!selectedPlace) {
    return `
      <div class="empty-state">
        <p style="margin-top:0;"><strong>Click any pin on the map</strong> (or pick a spot below) to zoom smoothly, preview photos &amp; ratings, and launch Google Maps directions.</p>
        <div class="btn-group" style="justify-content:center;margin-top:0.65rem;">
          <span class="badge badge-teal">● Teal = Destination</span>
          <span class="badge badge-purple">● Purple = Approved Stay</span>
        </div>
      </div>`;
  }

  return `
    <img src="${escapeHtml(selectedPlace.image_url)}" alt="${escapeHtml(selectedPlace.name)}" style="border-radius:10px;margin-bottom:0.85rem;border:1px solid var(--border);width:100%;height:150px;object-fit:cover;" />
    <div class="card-meta" style="margin-bottom:0.35rem;">
      <span class="badge ${selectedPlace.type === 'property' ? 'badge-purple' : 'badge-teal'}">
        ${selectedPlace.type === 'property' ? 'Approved Accommodation' : escapeHtml(selectedPlace.category_name)}
      </span>
      <span>${escapeHtml(selectedPlace.barangay)}</span>
    </div>
    <h3 style="margin:0 0 0.35rem 0;color:var(--navy);font-size:1.15rem;">${escapeHtml(selectedPlace.name)}</h3>
    <div style="margin-bottom:0.5rem;">${formatStars(selectedPlace.avg_rating, selectedPlace.review_count)}</div>
    <p class="muted-small">${escapeHtml(selectedPlace.short_description || selectedPlace.description || '')}</p>
    <p class="muted-small" style="margin-top:0.5rem;">
      <strong>${selectedPlace.type === 'property' ? 'Rates starting at:' : 'Entrance Fee:'}</strong>
      ${
        selectedPlace.type === 'property'
          ? (selectedPlace.min_rate ? `${formatPHP(selectedPlace.min_rate)} / night` : 'View rooms')
          : (selectedPlace.entrance_fee > 0 ? formatPHP(selectedPlace.entrance_fee) : 'Free Admission')
      }
    </p>
    <div class="btn-group" style="margin-top:0.85rem;">
      ${
        selectedPlace.type === 'destination'
          ? `<button type="button" class="btn btn-primary btn-sm" data-action="view-destination" data-id="${selectedPlace.id}">Full Details</button>`
          : `<button type="button" class="btn btn-purple btn-sm" data-action="map-open-property" data-id="${selectedPlace.id}">${user?.role === 'tourist' ? 'View &amp; Reserve' : 'View Stay'}</button>`
      }
      <a href="${buildGoogleMapsDirectionsUrl(selectedPlace.latitude, selectedPlace.longitude)}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">Google Maps Directions ↗</a>
    </div>`;
}

export function renderNearbyStripHtml(selectedPlace, allPlaces) {
  const nearby = selectedPlace ? findNearbyPlaces(selectedPlace, allPlaces, 4) : [];
  if (!nearby.length) {
    return '<p class="muted-small">Choose any destination or accommodation pin to automatically discover nearby Mati City spots and distances.</p>';
  }
  return `<div class="grid-2">${nearby
    .map(
      (p) => `
    <div class="feed-item" style="display:flex;justify-content:space-between;align-items:center;gap:0.75rem;">
      <div>
        <strong>${escapeHtml(p.name)}</strong>
        <div class="muted-small">${p.type === 'property' ? 'Accommodation' : escapeHtml(p.category_name)} • ${escapeHtml(p.barangay)} • <strong>${p.distanceKm} km away</strong></div>
      </div>
      <button type="button" class="btn btn-outline btn-sm" data-action="focus-map-marker" data-place-type="${p.type}" data-id="${p.id}">Fly To</button>
    </div>`
    )
    .join('')}</div>`;
}

export function renderMapView({ categories, filters, selectedPlace, visiblePlaces = [], allPlaces = [], itineraryOverlay, user }) {
  const directoryHtml = visiblePlaces.length
    ? visiblePlaces
        .map((p) => {
          const isSelected = selectedPlace && selectedPlace.type === p.type && selectedPlace.id === p.id;
          return `
          <button type="button" class="map-dir-item ${isSelected ? 'active' : ''}" data-action="focus-map-marker" data-place-type="${p.type}" data-id="${p.id}">
            <span>
              <strong style="font-size:0.86rem;color:var(--navy);">${escapeHtml(p.name)}</strong>
              <span class="muted-small" style="display:block;font-size:0.76rem;">${escapeHtml(p.barangay)}</span>
            </span>
            <span class="badge ${p.type === 'property' ? 'badge-purple' : 'badge-teal'}">${p.type === 'property' ? 'Stay' : escapeHtml(p.category_name)}</span>
          </button>`;
        })
        .join('')
    : '<p class="muted-small">No matching locations.</p>';

  return `
    <div class="page-banner">
      <div>
        <h1>Interactive Mati City Map</h1>
        <p>Switch between Street Map, Satellite Hybrid, and Terrain views, click pins for rich previews, or open turn-by-turn Google Maps directions.</p>
      </div>
    </div>

    ${
      itineraryOverlay
        ? `<div class="alert-box alert-info" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem;">
            <span><strong>Itinerary Route Preview:</strong> Plotting stops for "${escapeHtml(itineraryOverlay.title)}".</span>
            <button type="button" class="btn btn-outline btn-sm" id="clear-itinerary-overlay">Show All Mati Locations</button>
           </div>`
        : ''
    }

    <section class="surface-cyan">
      <div class="filter-bar">
        <input type="search" id="map-search-input" placeholder="Search Mati location or barangay..." value="${escapeHtml(filters.search || '')}" style="flex:1;min-width:200px;" />
        <div class="pill-group" role="group" aria-label="Filter map pins by type">
          <button type="button" class="pill ${filters.type === 'all' ? 'active' : ''}" data-map-type="all">All (${allPlaces.length})</button>
          <button type="button" class="pill ${filters.type === 'destination' ? 'active' : ''}" data-map-type="destination">Destinations</button>
          <button type="button" class="pill ${filters.type === 'property' ? 'active' : ''}" data-map-type="property">Accommodations</button>
        </div>
        <select id="map-cat-select" aria-label="Filter destination markers by category" style="width:auto;min-width:155px;">
          <option value="All">All Categories</option>
          ${categories.map((c) => `<option value="${escapeHtml(c.name)}" ${filters.category === c.name ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('')}
        </select>
      </div>
    </section>

    <div class="grid-map" style="margin-bottom:1.35rem;">
      <section class="surface" style="margin-bottom:0;padding:1rem;">
        <div class="map-toolbar">
          <span class="muted-small" style="margin:0;">Tip: Use the top-right layer icon on the map to switch between <strong>Street</strong>, <strong>Satellite Hybrid</strong>, and <strong>Terrain</strong>.</span>
          <div class="btn-group">
            <button type="button" class="btn btn-outline btn-sm" id="btn-map-locate">◎ My Location</button>
            <button type="button" class="btn btn-outline btn-sm" id="btn-map-fit">⤢ Fit All Pins</button>
          </div>
        </div>
        <div id="mati-map" aria-label="Interactive map of Mati City tourist destinations and approved accommodations"></div>
      </section>

      <aside class="surface" style="margin-bottom:0;">
        <h2 class="section-title" style="margin-bottom:0.85rem;">Location Details</h2>
        <div id="map-selected-body">${renderSelectedLocationPanel(selectedPlace, user)}</div>
        <h3 style="margin:1.1rem 0 0.25rem;font-size:0.88rem;color:var(--navy);">Quick Jump (${visiblePlaces.length})</h3>
        <div class="map-directory-list" id="map-directory-list">${directoryHtml}</div>
      </aside>
    </div>

    <section class="surface-cyan" id="map-nearby-panel">
      <h2 class="section-title" id="map-nearby-title" style="margin-bottom:0.75rem;">Nearby Places ${selectedPlace ? `around ${escapeHtml(selectedPlace.name)}` : ''}</h2>
      <div id="map-nearby-body">${renderNearbyStripHtml(selectedPlace, allPlaces)}</div>
    </section>
  `;
}
