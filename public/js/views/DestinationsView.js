import { escapeHtml, formatPHP, formatStars, buildGoogleMapsDirectionsUrl } from '../utils/formatting.js';

export function renderDestinationsView({ destinations, categories, barangays, filters, selectedDetail, user }) {
  const isAdmin = user && user.role === 'admin';

  const cardsHtml = destinations.length
    ? destinations
        .map(
          (d) => `
      <article class="card">
        <div class="card-media">
          <img src="${escapeHtml(d.image_url)}" alt="${escapeHtml(d.name)} in ${escapeHtml(d.barangay)}" class="card-img" loading="lazy" />
          <span class="card-chip-top">${escapeHtml(d.category_name)}</span>
          <span class="card-chip-price">${d.entrance_fee > 0 ? formatPHP(d.entrance_fee) : 'Free Entry'}</span>
        </div>
        <div class="card-body">
          <div class="card-meta">
            <span>${escapeHtml(d.barangay)}</span>
            ${isAdmin ? `<span class="badge badge-${escapeHtml(d.status)}">${escapeHtml(d.status)}</span>` : ''}
          </div>
          <h3 class="card-title">${escapeHtml(d.name)}</h3>
          <p class="muted-small">${escapeHtml(d.short_description)}</p>
          <div class="card-footer">
            <div>${formatStars(d.avg_rating, d.review_count)}</div>
            <button type="button" class="btn btn-primary btn-sm" data-action="select-dest-detail" data-id="${d.id}">View Details</button>
          </div>
          ${
            isAdmin
              ? `<div class="btn-group" style="margin-top:0.55rem;padding-top:0.55rem;border-top:1px solid #F1F5F9;">
                  <button type="button" class="btn btn-outline btn-sm" data-action="admin-edit-dest" data-id="${d.id}">Edit</button>
                  ${
                    d.status !== 'published'
                      ? `<button type="button" class="btn btn-success btn-sm" data-action="admin-dest-status" data-id="${d.id}" data-status="published">Publish</button>`
                      : `<button type="button" class="btn btn-outline btn-sm" data-action="admin-dest-status" data-id="${d.id}" data-status="hidden">Hide</button>`
                  }
                  <button type="button" class="btn btn-danger btn-sm" data-action="admin-dest-status" data-id="${d.id}" data-status="archived">Archive</button>
                 </div>`
              : ''
          }
        </div>
      </article>`
        )
        .join('')
    : '<div class="empty-state">No destinations match your current filters.</div>';

  let detailHtml = '';
  if (selectedDetail && selectedDetail.destination) {
    const d = selectedDetail.destination;
    const reviews = selectedDetail.reviews || [];
    detailHtml = `
      <section class="surface-cyan" id="destination-detail-box">
        <div class="section-header">
          <div>
            <span class="badge badge-teal" style="margin-bottom:0.3rem;">${escapeHtml(d.category_name)} • ${escapeHtml(d.barangay)}</span>
            <h2 class="section-title" style="font-size:1.35rem;">${escapeHtml(d.name)}</h2>
          </div>
          <div class="btn-group">
            <a href="${buildGoogleMapsDirectionsUrl(d.latitude, d.longitude)}" target="_blank" rel="noopener" class="btn btn-primary btn-sm">Google Maps Directions ↗</a>
            <button type="button" class="btn btn-outline btn-sm" data-action="open-place-reviews" data-place-type="destination" data-id="${d.id}">Reviews (${reviews.length})</button>
            <button type="button" class="btn btn-outline btn-sm" id="btn-close-dest-detail">Close</button>
          </div>
        </div>
        <div class="grid-2" style="align-items:start;">
          <div>
            <img src="${escapeHtml(d.image_url)}" alt="${escapeHtml(d.name)}" style="border-radius:12px;border:1px solid var(--border);margin-bottom:0.9rem;" />
            <p style="margin:0;color:var(--ink-soft);">${escapeHtml(d.description)}</p>
          </div>
          <div class="list-stack">
            <div class="feed-item"><strong>Opening Hours</strong><div class="muted-small">${escapeHtml(d.hours)}</div></div>
            <div class="feed-item"><strong>Entrance Fee</strong><div class="muted-small">${d.entrance_fee > 0 ? formatPHP(d.entrance_fee) : 'Free Admission'}</div></div>
            <div class="feed-item"><strong>Location &amp; GPS Coordinates</strong><div class="muted-small">${escapeHtml(d.barangay)}, Mati City (${d.latitude}, ${d.longitude})</div></div>
            <div class="feed-item"><strong>Contact Information</strong><div class="muted-small">${escapeHtml(d.contact)}</div></div>
            <div class="feed-item warning"><strong>Visitor Safety Reminders</strong><div class="muted-small">${escapeHtml(d.safety_notes)}</div></div>
            <div class="feed-item"><strong>Visitor Rating</strong><div class="muted-small">${formatStars(d.avg_rating, d.review_count)}</div></div>
          </div>
        </div>
      </section>`;
  }

  return `
    <div class="page-banner">
      <div>
        <h1>Mati City Destinations</h1>
        <p>Filter published tourist attractions across Mati City by category, barangay, and visitor rating.</p>
      </div>
      ${
        isAdmin
          ? `<div class="btn-group">
              <span class="role-tag">Admin View</span>
              <button type="button" class="btn btn-purple btn-sm" id="btn-open-add-dest-modal">+ Add Destination</button>
             </div>`
          : ''
      }
    </div>

    <section class="surface-cyan">
      <form id="dest-filter-form" class="filter-bar">
        <input type="search" name="search" placeholder="Search destination name..." value="${escapeHtml(filters.search || '')}" style="flex:1;min-width:190px;" />
        <select name="category" aria-label="Filter by category" style="width:auto;min-width:145px;">
          <option value="All">All Categories</option>
          ${categories.map((c) => `<option value="${escapeHtml(c.name)}" ${filters.category === c.name ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('')}
        </select>
        <select name="barangay" aria-label="Filter by barangay" style="width:auto;min-width:155px;">
          <option value="All">All Barangays</option>
          ${barangays.map((b) => `<option value="${escapeHtml(b)}" ${filters.barangay === b ? 'selected' : ''}>${escapeHtml(b)}</option>`).join('')}
        </select>
        <select name="minRating" aria-label="Filter by minimum rating" style="width:auto;min-width:140px;">
          <option value="">Any Rating</option>
          <option value="4.5" ${filters.minRating === '4.5' ? 'selected' : ''}>4.5★ &amp; above</option>
          <option value="4" ${filters.minRating === '4' ? 'selected' : ''}>4.0★ &amp; above</option>
          <option value="3" ${filters.minRating === '3' ? 'selected' : ''}>3.0★ &amp; above</option>
        </select>
        <button type="submit" class="btn btn-primary btn-sm">Apply Filters</button>
        <button type="button" class="btn btn-outline btn-sm" id="dest-reset-btn">Reset</button>
      </form>
    </section>

    ${detailHtml}

    <section class="surface">
      <div class="section-header">
        <h2 class="section-title">Showing ${destinations.length} Destination${destinations.length === 1 ? '' : 's'}</h2>
        ${isAdmin ? '<span class="badge badge-purple">Including hidden &amp; archived records</span>' : ''}
      </div>
      <div class="grid-3">${cardsHtml}</div>
    </section>
  `;
}
