import { escapeHtml, formatPHP, formatDate, formatStars } from '../utils/formatting.js';
import { filterDestinations } from '../utils/pureLogic.js';

export function renderDashboardCards(destinations = [], { search = '', category = 'All' } = {}) {
  const filtered = filterDestinations(destinations, { search, category });
  return filtered.length
    ? filtered
        .map(
          (d) => `
      <article class="card">
        <div class="card-media">
          <img src="${escapeHtml(d.image_url)}" alt="${escapeHtml(d.name)} in ${escapeHtml(d.barangay)}, Mati City" class="card-img" loading="lazy" />
          <span class="card-chip-top">${escapeHtml(d.category_name)}</span>
          <span class="card-chip-price">${d.entrance_fee > 0 ? formatPHP(d.entrance_fee) : 'Free Entry'}</span>
        </div>
        <div class="card-body">
          <div class="card-meta"><span>${escapeHtml(d.barangay)}</span></div>
          <h3 class="card-title">${escapeHtml(d.name)}</h3>
          <p class="muted-small">${escapeHtml(d.short_description)}</p>
          <div class="card-footer">
            <div>${formatStars(d.avg_rating, d.review_count)}</div>
            <button type="button" class="btn btn-outline btn-sm" data-action="view-destination" data-id="${d.id}">Explore →</button>
          </div>
        </div>
      </article>`
        )
        .join('')
    : '<div class="empty-state">No destinations found.</div>';
}

export function renderDashboardView({ data, user, search = '', category = 'All' }) {
  const categories = ['All', ...(data.categories || []).map((c) => c.name)];
  const destCount = (data.featuredDestinations || []).length;
  const destCardsHtml = renderDashboardCards(data.featuredDestinations || [], { search, category });

  const announcementsHtml =
    data.announcements && data.announcements.length
      ? data.announcements
          .map(
            (a) => `
        <div class="feed-item">
          <div class="section-header" style="margin-bottom:0.25rem;">
            <strong>${escapeHtml(a.title)}</strong>
            <span class="badge badge-teal">${formatDate(a.publish_date)}</span>
          </div>
          <p class="muted-small">${escapeHtml(a.body)}</p>
          <div class="muted-small" style="margin-top:0.3rem;font-size:0.77rem;">Issued by ${escapeHtml(a.posted_by)}</div>
        </div>`
          )
          .join('')
      : '<div class="empty-state">No announcements.</div>';

  // Role-specific dashboard hub (rendered ONLY for the matching authenticated role)
  let roleSectionHtml = '';

  if (user && user.role === 'tourist' && data.touristSummary) {
    const resList = data.touristSummary.reservations.length
      ? data.touristSummary.reservations
          .map(
            (r) => `
          <div class="feed-item">
            <div class="section-header" style="margin-bottom:0.2rem;">
              <strong>${escapeHtml(r.property_name)} — ${escapeHtml(r.room_name)}</strong>
              <span class="badge badge-${escapeHtml(r.status)}">${escapeHtml(r.status)}</span>
            </div>
            <div class="muted-small">Ref <strong>${escapeHtml(r.reference_no)}</strong> • ${formatDate(r.check_in)} to ${formatDate(r.check_out)} • ${r.guests} guest(s)</div>
            <div class="muted-small">Estimated Total: <strong>${formatPHP(r.total)}</strong></div>
          </div>`
          )
          .join('')
      : '<div class="empty-state">You have no upcoming reservations yet. <a href="#reservations">Browse approved stays →</a></div>';

    const itinList = data.touristSummary.itineraries.length
      ? data.touristSummary.itineraries
          .map(
            (i) => `
          <div class="feed-item">
            <strong>${escapeHtml(i.title)}</strong>
            <div class="muted-small">${formatDate(i.start_date)} – ${formatDate(i.end_date)} • ${i.stop_count} planned stop(s) • Est. ${formatPHP(i.estimated_total)}</div>
          </div>`
          )
          .join('')
      : '<div class="empty-state">No saved itineraries yet. <a href="#itinerary">Start planning a trip →</a></div>';

    roleSectionHtml = `
      <section class="surface-cyan">
        <div class="section-header">
          <div>
            <h2 class="section-title">My Travel Hub</h2>
            <p class="muted-small">Your latest Mati City accommodation requests and trip schedules.</p>
          </div>
          <div class="btn-group">
            <a href="#reservations" class="btn btn-outline btn-sm">All Reservations</a>
            <a href="#itinerary" class="btn btn-primary btn-sm">Open Itinerary Planner</a>
          </div>
        </div>
        <div class="grid-2">
          <div>
            <h3 style="margin:0 0 0.65rem 0;font-size:0.92rem;color:var(--navy);">Upcoming Reservations</h3>
            <div class="list-stack">${resList}</div>
          </div>
          <div>
            <h3 style="margin:0 0 0.65rem 0;font-size:0.92rem;color:var(--navy);">Saved Itineraries</h3>
            <div class="list-stack">${itinList}</div>
          </div>
        </div>
      </section>`;
  } else if (user && user.role === 'owner' && data.ownerSummary) {
    const pendingList = data.ownerSummary.reservations.length
      ? data.ownerSummary.reservations
          .map(
            (r) => `
          <div class="feed-item purple">
            <div class="section-header" style="margin-bottom:0.25rem;">
              <strong>#${escapeHtml(r.reference_no)} • ${escapeHtml(r.property_name)}</strong>
              <span class="badge badge-${escapeHtml(r.status)}">${escapeHtml(r.status)}</span>
            </div>
            <div class="muted-small">Guest: ${escapeHtml(r.tourist_name)} • ${escapeHtml(r.room_name)} • ${formatDate(r.check_in)} to ${formatDate(r.check_out)} • <strong>${formatPHP(r.total)}</strong></div>
            ${
              r.status === 'Pending'
                ? `<div class="btn-group" style="margin-top:0.55rem;">
                    <button type="button" class="btn btn-success btn-sm" data-action="owner-decide-res" data-id="${r.id}" data-decision="Confirmed">Confirm Booking</button>
                    <button type="button" class="btn btn-danger btn-sm" data-action="owner-decide-res" data-id="${r.id}" data-decision="Declined">Decline</button>
                   </div>`
                : ''
            }
          </div>`
          )
          .join('')
      : '<div class="empty-state">No pending or upcoming reservation requests at the moment.</div>';

    roleSectionHtml = `
      <section class="surface-purple">
        <div class="section-header">
          <div>
            <h2 class="section-title">Accommodation Owner Overview</h2>
            <p class="muted-small">Monitor incoming reservation requests and property approval status.</p>
          </div>
          <div class="btn-group">
            <span class="role-tag">Owner</span>
            <a href="#owner" class="btn btn-purple btn-sm">Open Owner Studio →</a>
          </div>
        </div>
        <div class="grid-stats" style="margin-bottom:1rem;">
          <div class="kpi-card kpi-warning"><div class="kpi-value">${data.ownerSummary.pendingCount}</div><div class="kpi-label">Pending Requests (24h window)</div></div>
          <div class="kpi-card kpi-success"><div class="kpi-value">${data.ownerSummary.upcomingCount}</div><div class="kpi-label">Confirmed Upcoming Stays</div></div>
          <div class="kpi-card kpi-purple"><div class="kpi-value">${(data.ownerSummary.properties || []).length}</div><div class="kpi-label">Registered Properties</div></div>
        </div>
        <div class="list-stack">${pendingList}</div>
      </section>`;
  } else if (user && user.role === 'admin' && data.adminSummary) {
    roleSectionHtml = `
      <section class="surface-purple">
        <div class="section-header">
          <div>
            <h2 class="section-title">Mati City Tourism Office — Live Overview</h2>
            <p class="muted-small">Real-time operational metrics verified by the server.</p>
          </div>
          <div class="btn-group">
            <span class="role-tag">Administrator</span>
            <a href="#admin" class="btn btn-purple btn-sm">Open Admin Console →</a>
          </div>
        </div>
        <div class="grid-stats">
          <div class="kpi-card"><div class="kpi-value">${data.adminSummary.totalUsers}</div><div class="kpi-label">Registered Accounts</div></div>
          <div class="kpi-card"><div class="kpi-value">${data.adminSummary.totalDestinations}</div><div class="kpi-label">Published Destinations</div></div>
          <div class="kpi-card kpi-success"><div class="kpi-value">${data.adminSummary.totalAccommodations}</div><div class="kpi-label">Approved Accommodations</div></div>
          <div class="kpi-card"><div class="kpi-value">${data.adminSummary.totalReservations}</div><div class="kpi-label">Total Reservations</div></div>
          <div class="kpi-card kpi-warning"><div class="kpi-value">${data.adminSummary.pendingProperties}</div><div class="kpi-label">Properties Awaiting Review</div></div>
          <div class="kpi-card kpi-purple"><div class="kpi-value">${data.adminSummary.openReports}</div><div class="kpi-label">Open Review Reports</div></div>
        </div>
      </section>`;
  }

  return `
    <!-- Welcome Hero Banner -->
    <section class="hero-banner" aria-label="Discover Mati City">
      <div class="hero-content">
        <span class="eyebrow">Official Local Tourism Portal • Davao Oriental</span>
        <h1 class="hero-title">Discover Mati</h1>
        <p class="hero-subtitle">
          Experience Pacific surf breaks at Dahican Beach, panoramic views of the Sleeping Dinosaur peninsula, rich Mandaya heritage at Subangan Museum, and verified local accommodations.
        </p>
        <div class="btn-group">
          <a href="#destinations" class="btn btn-primary">Explore Destinations</a>
          <a href="#reservations" class="btn btn-ghost-light">Browse Accommodations</a>
        </div>
        <div class="hero-metrics">
          <div class="hero-metric"><strong>${destCount}</strong><span>Verified Spots</span></div>
          <div class="hero-metric"><strong>OpenStreetMap</strong><span>Interactive Guide</span></div>
          <div class="hero-metric"><strong>Pay at Property</strong><span>Direct Local Stays</span></div>
        </div>
      </div>
    </section>

    <!-- Role-Specific Hub (Only shown when logged in) -->
    ${roleSectionHtml}

    <!-- Search & Category Filter Bar -->
    <section class="surface-cyan" aria-label="Search and filter destinations">
      <div class="filter-bar">
        <input type="search" id="dash-search-input" placeholder="Search Mati destinations by name, barangay, or activity..." value="${escapeHtml(search)}" style="flex:1;min-width:220px;" aria-label="Search destinations" />
        <div class="pill-group" role="group" aria-label="Filter destinations by category">
          ${categories
            .map(
              (cat) =>
                `<button type="button" class="pill ${cat === category ? 'active' : ''}" data-dash-cat="${escapeHtml(cat)}">${escapeHtml(cat)}</button>`
            )
            .join('')}
        </div>
      </div>
    </section>

    <!-- Featured Destinations -->
    <section class="surface">
      <div class="section-header">
        <div>
          <h2 class="section-title">Featured Mati City Destinations</h2>
          <p class="muted-small">Curated beaches, viewpoints, nature trails, and provincial heritage sites.</p>
        </div>
        <a href="#destinations" class="btn btn-outline btn-sm">View Full Directory →</a>
      </div>
      <div class="grid-3" id="dash-destinations-grid">
        ${destCardsHtml}
      </div>
    </section>

    <!-- Official Announcements & Map Callout -->
    <div class="grid-map">
      <section class="surface" style="margin-bottom:0;">
        <div class="section-header">
          <div>
            <h2 class="section-title">Tourism Office Announcements</h2>
            <p class="muted-small">Official advisories, schedules, and safety updates from Mati City.</p>
          </div>
        </div>
        <div class="list-stack">${announcementsHtml}</div>
      </section>

      <aside class="surface-cyan" style="margin-bottom:0;">
        <h2 class="section-title" style="margin-bottom:0.45rem;">Plan Your Mati City Visit</h2>
        <p class="muted-small" style="margin-bottom:1rem;">
          Use our interactive OpenStreetMap guide to locate beaches and approved resorts, check distances between stops, and open turn-by-turn directions.
        </p>
        <div class="list-stack" style="margin-bottom:1.1rem;">
          <div class="feed-item"><strong>Interactive Map</strong><div class="muted-small">Filter markers by category and inspect nearby places.</div></div>
          <div class="feed-item"><strong>Verified Stays Only</strong><div class="muted-small">Every listed resort is permit-checked by Tourism Staff.</div></div>
        </div>
        <div class="btn-group">
          <a href="#map" class="btn btn-primary btn-sm">Open Interactive Map</a>
          ${!user ? '<a href="#auth" class="btn btn-outline btn-sm">Create Free Account</a>' : ''}
        </div>
      </aside>
    </div>
  `;
}
