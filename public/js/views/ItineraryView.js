import { escapeHtml, formatPHP, formatDate } from '../utils/formatting.js';
import { calculateItineraryBudget } from '../utils/pureLogic.js';

export function renderItineraryView({ itineraries, selectedTripId, destinations, properties, user }) {
  if (!user || user.role !== 'tourist') {
    return `
      <section class="cta-gate">
        <div>
          <h1 class="section-title" style="font-size:1.3rem;">Travel Itinerary Planner</h1>
          <p class="muted-small">Sign in with a Tourist account to build, save, map, and export day-by-day Mati City itineraries.</p>
        </div>
        <a href="#auth" class="btn btn-primary">Sign In as Tourist</a>
      </section>`;
  }

  const activeTrip =
    itineraries.find((t) => String(t.id) === String(selectedTripId)) || itineraries[0] || null;
  const items = activeTrip ? activeTrip.items || [] : [];
  const budget = calculateItineraryBudget(items);

  // Group items cleanly by day_no for timeline display
  let scheduleHtml = '<div class="empty-state">No stops added to this trip yet. Add destinations or approved accommodations below.</div>';
  if (items.length) {
    const byDay = new Map();
    items.forEach((item, globalIdx) => {
      const day = Number(item.day_no) || 1;
      if (!byDay.has(day)) byDay.set(day, []);
      byDay.get(day).push({ item, globalIdx });
    });

    scheduleHtml = Array.from(byDay.entries())
      .sort((a, b) => a[0] - b[0])
      .map(
        ([dayNo, entries]) => `
        <div class="day-group">
          <h3 class="day-heading">Day ${dayNo}</h3>
          <div class="list-stack">
            ${entries
              .map(({ item, globalIdx }) => {
                const isDest = Boolean(item.destination_id);
                const name = isDest ? item.destination_name : item.property_name;
                return `
              <div class="feed-item ${isDest ? '' : 'purple'}" style="display:flex;justify-content:space-between;align-items:flex-start;gap:0.75rem;flex-wrap:wrap;">
                <div>
                  <div style="display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap;">
                    <span class="badge badge-teal">${escapeHtml(item.start_time)}</span>
                    <strong>${escapeHtml(name || 'Stop')}</strong>
                    <span class="badge ${isDest ? 'badge-teal' : 'badge-purple'}">${isDest ? 'Entrance' : 'Lodging'}: ${formatPHP(item.estimated_cost)}</span>
                  </div>
                  <div class="muted-small" style="margin-top:0.3rem;">${escapeHtml(item.notes || 'No personal notes added')}</div>
                </div>
                <div class="btn-group no-print">
                  ${globalIdx > 0 ? `<button type="button" class="btn btn-outline btn-sm" data-action="move-itin-item" data-trip="${activeTrip.id}" data-idx="${globalIdx}" data-dir="-1" title="Move up">↑</button>` : ''}
                  ${globalIdx < items.length - 1 ? `<button type="button" class="btn btn-outline btn-sm" data-action="move-itin-item" data-trip="${activeTrip.id}" data-idx="${globalIdx}" data-dir="1" title="Move down">↓</button>` : ''}
                  <button type="button" class="btn btn-outline btn-sm" data-action="edit-itin-item" data-id="${item.id}" data-day="${item.day_no}" data-time="${escapeHtml(item.start_time)}" data-notes="${escapeHtml(item.notes || '')}" data-cost="${item.estimated_cost}">Edit</button>
                  <button type="button" class="btn btn-danger btn-sm" data-action="delete-itin-item" data-id="${item.id}">Remove</button>
                </div>
              </div>`;
              })
              .join('')}
          </div>
        </div>`
      )
      .join('');
  }

  const today = new Date().toISOString().slice(0, 10);

  return `
    <div class="page-banner no-print">
      <div>
        <h1>Travel Itinerary Planner</h1>
        <p>Organize Mati City destinations and accommodations into a day-by-day schedule with automatic cost estimates.</p>
      </div>
      ${
        itineraries.length
          ? `<div class="filter-bar">
              <select id="itin-trip-select" aria-label="Select saved trip" style="width:auto;min-width:250px;">
                ${itineraries.map((t) => `<option value="${t.id}" ${activeTrip && t.id === activeTrip.id ? 'selected' : ''}>${escapeHtml(t.title)} (${formatDate(t.start_date)})</option>`).join('')}
              </select>
              ${activeTrip ? `<button type="button" class="btn btn-danger btn-sm" data-action="delete-trip" data-id="${activeTrip.id}" data-title="${escapeHtml(activeTrip.title)}">Delete Trip</button>` : ''}
             </div>`
          : ''
      }
    </div>

    <section class="surface-cyan no-print">
      <h2 class="section-title" style="margin-bottom:0.7rem;">Create a New Trip</h2>
      <form id="create-trip-form" class="filter-bar">
        <div class="trip-suggest-wrap">
          <input type="text" id="create-trip-title" name="title" autocomplete="off" placeholder="Type or choose a Mati City place (e.g., Dahican Beach)..." required />
          <div id="trip-suggest-menu" class="suggest-menu hidden" role="listbox" aria-label="Suggested Mati City places"></div>
        </div>
        <input type="date" name="start_date" value="${today}" required style="width:auto;" aria-label="Start date" />
        <input type="date" name="end_date" value="${today}" required style="width:auto;" aria-label="End date" />
        <button type="submit" class="btn btn-primary">+ Create Trip</button>
      </form>
    </section>

    ${
      activeTrip
        ? `
      <div class="grid-map" style="margin-bottom:1.35rem;">
        <section class="surface" style="margin-bottom:0;">
          <div class="section-header">
            <div>
              <h2 class="section-title">${escapeHtml(activeTrip.title)}</h2>
              <div class="muted-small">${formatDate(activeTrip.start_date)} to ${formatDate(activeTrip.end_date)}</div>
            </div>
            <div class="btn-group no-print">
              <button type="button" class="btn btn-primary btn-sm" id="btn-itin-map" data-trip-id="${activeTrip.id}">View Route on Map</button>
              <button type="button" class="btn btn-outline btn-sm" id="btn-itin-print">Print / Export PDF</button>
            </div>
          </div>

          <div style="margin-bottom:1.25rem;">${scheduleHtml}</div>

          <form id="add-itin-item-form" class="surface-cyan no-print" style="margin-bottom:0;">
            <h3 style="margin:0 0 0.75rem 0;font-size:0.96rem;color:var(--navy);">Add Stop to Schedule</h3>
            <input type="hidden" name="itinerary_id" value="${activeTrip.id}" />
            <div class="form-grid">
              <div class="form-group">
                <label for="itin-stop-type">Stop Type</label>
                <select id="itin-stop-type" name="stop_type">
                  <option value="destination">Tourist Destination</option>
                  <option value="property">Approved Accommodation</option>
                </select>
              </div>
              <div class="form-group">
                <label for="itin-place-select">Place in Mati City</label>
                <select id="itin-place-select" name="place_id" required>
                  ${destinations.map((d) => `<option value="dest:${d.id}" data-cost="${d.entrance_fee}">${escapeHtml(d.name)} (Entrance ${formatPHP(d.entrance_fee)})</option>`).join('')}
                </select>
              </div>
              <div class="form-group">
                <label for="itin-day">Day Number</label>
                <input type="number" id="itin-day" name="day_no" min="1" max="30" value="1" required />
              </div>
              <div class="form-group">
                <label for="itin-time">Start Time</label>
                <input type="time" id="itin-time" name="start_time" value="09:00" required />
              </div>
              <div class="form-group">
                <label for="itin-notes">Notes</label>
                <input type="text" id="itin-notes" name="notes" placeholder="e.g., Sunrise surfing & breakfast" />
              </div>
              <div class="form-group">
                <label for="itin-cost">Estimated Cost (PHP)</label>
                <input type="number" id="itin-cost" name="estimated_cost" min="0" step="10" value="${destinations[0] ? destinations[0].entrance_fee : 0}" />
              </div>
              <div class="form-group full">
                <button type="submit" class="btn btn-primary btn-sm">+ Add to Itinerary</button>
              </div>
            </div>
          </form>
        </section>

        <aside class="surface-navy" style="margin-bottom:0;padding:1.45rem;">
          <h2 class="section-title" style="margin-bottom:1rem;">Estimated Trip Budget</h2>
          <div class="list-stack" style="color:#E0F2FE;">
            <div style="display:flex;justify-content:space-between;padding-bottom:0.55rem;border-bottom:1px solid rgba(255,255,255,0.14);">
              <span>Destination Entrance Fees</span>
              <strong>${formatPHP(budget.entranceSubtotal)}</strong>
            </div>
            <div style="display:flex;justify-content:space-between;padding-bottom:0.55rem;border-bottom:1px solid rgba(255,255,255,0.14);">
              <span>Estimated Lodging Costs</span>
              <strong>${formatPHP(budget.lodgingSubtotal)}</strong>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:baseline;padding-top:0.25rem;">
              <span style="font-weight:700;color:#FFFFFF;">Total Estimated Cost</span>
              <strong style="font-size:1.55rem;color:#67E8F9;">${formatPHP(budget.total)}</strong>
            </div>
          </div>
          <p style="margin:1rem 0 0 0;font-size:0.8rem;color:#BAE6FD;">
            Costs auto-update whenever stops are added, edited, or removed. Figures serve as planning guides based on published entrance fees and room rates.
          </p>
        </aside>
      </div>`
        : '<div class="empty-state">Create a new trip above to start planning your day-by-day Mati City schedule.</div>'
    }
  `;
}
