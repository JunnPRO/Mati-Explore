import { escapeHtml, formatPHP, formatDate, formatStars } from '../utils/formatting.js';

export function renderAvailabilitySummaryHtml(availability, units = 1) {
  if (!availability) {
    return `<p style="color:#BAE6FD;margin:0;">Choose a property, room type, and dates to check real-time availability and calculate your estimated PHP total.</p>`;
  }
  return `
    <div class="list-stack" style="color:#E0F2FE;">
      <div>
        ${
          availability.available
            ? `<span class="badge badge-Confirmed">Available • ${availability.availableUnits} of ${availability.totalUnits} unit(s) open</span>`
            : `<span class="badge badge-Declined">Unavailable • Only ${availability.availableUnits} unit(s) left</span>`
        }
      </div>
      <div style="font-size:0.9rem;">
        ${formatPHP(availability.pricePerNight)} × ${availability.nights} night(s) × ${units || 1} unit(s)
      </div>
      <div style="font-size:1.55rem;font-weight:800;color:#FFFFFF;letter-spacing:-0.02em;">
        ${formatPHP(availability.estimatedTotal)}
      </div>
      <div style="font-size:0.82rem;color:#BAE6FD;line-height:1.6;">
        • Unique reference number issued immediately<br>
        • Pending request holds the room for 24 hours<br>
        • Pay directly at the property upon arrival
      </div>
      <div style="font-size:0.8rem;background:rgba(255,255,255,0.1);padding:0.7rem 0.85rem;border-radius:10px;">
        <strong>Property Policy:</strong> ${escapeHtml(availability.policy || '')}
      </div>
    </div>`;
}

export function renderReservationsView({ properties, myReservations, availability, formState, user }) {
  const isTourist = user && user.role === 'tourist';
  const isVerifiedTourist = isTourist && Boolean(user.email_verified_at);

  const selectedProp =
    properties.find((p) => String(p.id) === String(formState.propertyId)) || properties[0] || null;
  const rooms = selectedProp ? selectedProp.rooms || [] : [];
  const selectedRoom =
    rooms.find((r) => String(r.id) === String(formState.roomId)) || rooms[0] || null;

  const today = new Date();
  const defaultIn = formState.checkIn || new Date(today.getTime() + 2 * 86400000).toISOString().slice(0, 10);
  const defaultOut = formState.checkOut || new Date(today.getTime() + 4 * 86400000).toISOString().slice(0, 10);

  // Approved Accommodations Catalog (visible to all roles)
  const catalogHtml = properties.length
    ? properties
        .map((p) => {
          const isSelected = isVerifiedTourist && selectedProp && p.id === selectedProp.id;
          return `
        <article class="card" style="${isSelected ? 'border-color:var(--teal);box-shadow:0 0 0 2px rgba(8,145,178,0.2);' : ''}">
          <div class="card-media">
            <img src="${escapeHtml(p.image_url)}" alt="${escapeHtml(p.name)}" class="card-img" loading="lazy" />
            <span class="card-chip-top">Verified Stay</span>
            <span class="card-chip-price">${p.min_rate ? `From ${formatPHP(p.min_rate)}/night` : 'View Rooms'}</span>
          </div>
          <div class="card-body">
            <div class="card-meta">
              <span>${escapeHtml(p.barangay)}</span>
              <span>•</span>
              <span>${(p.rooms || []).length} room type(s)</span>
            </div>
            <h3 class="card-title">${escapeHtml(p.name)}</h3>
            <p class="muted-small">${escapeHtml(p.description.slice(0, 115))}${p.description.length > 115 ? '...' : ''}</p>
            <div class="muted-small" style="font-size:0.78rem;">${escapeHtml(p.amenities || '')}</div>
            <div class="card-footer">
              <div>${formatStars(p.avg_rating, p.review_count)}</div>
              <div class="btn-group">
                <button type="button" class="btn btn-outline btn-sm" data-action="view-property-modal" data-id="${p.id}">Rooms</button>
                ${
                  isVerifiedTourist
                    ? `<button type="button" class="btn btn-primary btn-sm" data-action="pick-property-book" data-id="${p.id}">Reserve</button>`
                    : !user
                    ? `<a href="#auth" class="btn btn-primary btn-sm">Sign in to Book</a>`
                    : ''
                }
              </div>
            </div>
          </div>
        </article>`;
        })
        .join('')
    : '<div class="empty-state">No approved accommodations are currently listed.</div>';

  // Role-specific booking block: NEVER show booking form to Guests, Owners, Admins, or unverified tourists!
  let bookingSectionHtml = '';

  if (!user) {
    bookingSectionHtml = `
      <section class="cta-gate">
        <div>
          <h2 class="section-title" style="margin-bottom:0.2rem;">Ready to reserve a room in Mati City?</h2>
          <p class="muted-small">Sign in or register a free Tourist account to check real-time availability and send direct reservation requests with zero online payment fees.</p>
        </div>
        <a href="#auth" class="btn btn-primary">Sign In / Register as Tourist →</a>
      </section>`;
  } else if (user.role === 'owner') {
    bookingSectionHtml = `
      <section class="cta-gate">
        <div>
          <h2 class="section-title" style="margin-bottom:0.2rem;">Signed in as Accommodation Owner</h2>
          <p class="muted-small">Manage your property listings, nightly rates, blocked dates, and incoming tourist booking requests in your Owner Studio.</p>
        </div>
        <a href="#owner" class="btn btn-purple">Open Owner Studio →</a>
      </section>`;
  } else if (user.role === 'admin') {
    bookingSectionHtml = `
      <section class="cta-gate">
        <div>
          <h2 class="section-title" style="margin-bottom:0.2rem;">Signed in as Mati City Tourism Administrator</h2>
          <p class="muted-small">Review pending property permits, monitor reservations, and export tourism analytics inside the Admin Console.</p>
        </div>
        <a href="#admin" class="btn btn-purple">Open Admin Console →</a>
      </section>`;
  } else if (!user.email_verified_at) {
    bookingSectionHtml = `
      <section class="alert-box alert-warning" style="display:flex;justify-content:space-between;align-items:center;gap:1rem;flex-wrap:wrap;">
        <div>
          <strong>Verify Your Email to Unlock Reservations</strong>
          <div class="muted-small">Before submitting your first booking request, please confirm your email address in your Profile settings.</div>
        </div>
        <a href="#auth" class="btn btn-primary btn-sm">Verify Email in Profile →</a>
      </section>`;
  } else {
    // Verified Tourist ONLY: Render the interactive Reservation Request Form + Availability Summary + My Reservations
    const myResRows = (myReservations || []).length
      ? myReservations
          .map(
            (r) => `
        <tr>
          <td><strong>${escapeHtml(r.reference_no)}</strong></td>
          <td><strong>${escapeHtml(r.property_name)}</strong><br><span class="muted-small">${escapeHtml(r.room_name)}</span></td>
          <td>${formatDate(r.check_in)} → ${formatDate(r.check_out)}</td>
          <td>${r.guests} guest(s), ${r.units} unit(s)</td>
          <td><strong>${formatPHP(r.total)}</strong></td>
          <td><span class="badge badge-${escapeHtml(r.status)}">${escapeHtml(r.status)}</span></td>
          <td>
            ${
              ['Pending', 'Confirmed'].includes(r.status)
                ? `<button type="button" class="btn btn-danger btn-sm" data-action="cancel-reservation" data-id="${r.id}" data-ref="${escapeHtml(r.reference_no)}">Cancel</button>`
                : r.status === 'Completed'
                ? `<button type="button" class="btn btn-outline btn-sm" data-action="open-place-reviews" data-place-type="property" data-id="${r.property_id}">Write Verified Review</button>`
                : '<span class="muted-small">—</span>'
            }
          </td>
        </tr>`
          )
          .join('')
      : '<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:1.5rem;">You have not submitted any reservation requests yet.</td></tr>';

    bookingSectionHtml = `
      <div class="grid-map" style="margin-bottom:1.35rem;" id="booking-section">
        <section class="surface-cyan" style="margin-bottom:0;">
          <h2 class="section-title" style="margin-bottom:0.25rem;">Request a Reservation</h2>
          <p class="muted-small" style="margin-bottom:1rem;">Availability is verified in real time against active holds and blocked dates to prevent double bookings.</p>
          <form id="reservation-form">
            <div class="form-grid">
              <div class="form-group full">
                <label for="res-property">Approved Accommodation</label>
                <select id="res-property" name="property_id" required>
                  ${properties.map((p) => `<option value="${p.id}" ${selectedProp && p.id === selectedProp.id ? 'selected' : ''}>${escapeHtml(p.name)} — ${escapeHtml(p.barangay)}</option>`).join('')}
                </select>
              </div>
              <div class="form-group full">
                <label for="res-room">Room Type</label>
                <select id="res-room" name="room_id" required>
                  ${rooms.map((rm) => `<option value="${rm.id}" ${selectedRoom && rm.id === selectedRoom.id ? 'selected' : ''}>${escapeHtml(rm.name)} — ${formatPHP(rm.price_per_night)}/night (Up to ${rm.capacity} guests)</option>`).join('')}
                </select>
              </div>
              <div class="form-group">
                <label for="res-checkin">Check-in Date</label>
                <input type="date" id="res-checkin" name="check_in" value="${escapeHtml(defaultIn)}" required />
              </div>
              <div class="form-group">
                <label for="res-checkout">Check-out Date</label>
                <input type="date" id="res-checkout" name="check_out" value="${escapeHtml(defaultOut)}" required />
              </div>
              <div class="form-group">
                <label for="res-guests">Guests</label>
                <input type="number" id="res-guests" name="guests" min="1" value="${formState.guests || 2}" required />
              </div>
              <div class="form-group">
                <label for="res-units">Room Units</label>
                <input type="number" id="res-units" name="units" min="1" value="${formState.units || 1}" required />
              </div>
              <div class="form-group full">
                <label for="res-notes">Special Requests / Estimated Arrival (optional)</label>
                <input type="text" id="res-notes" name="notes" value="${escapeHtml(formState.notes || '')}" placeholder="e.g., Arriving around 2:00 PM from Davao City" />
              </div>
              <div class="form-group full btn-group">
                <button type="button" class="btn btn-outline" id="btn-check-avail">Refresh Availability</button>
                <button type="submit" class="btn btn-primary">Submit Reservation Request →</button>
              </div>
            </div>
          </form>
        </section>

        <aside class="surface-navy" style="margin-bottom:0;padding:1.45rem;" id="res-summary-card">
          <h2 class="section-title" style="margin-bottom:0.85rem;">Availability &amp; Cost Summary</h2>
          <div id="res-summary-body">${renderAvailabilitySummaryHtml(availability, formState.units || 1)}</div>
        </aside>
      </div>

      <section class="surface">
        <div class="section-header">
          <div>
            <h2 class="section-title">My Reservations</h2>
            <p class="muted-small">Track status updates from accommodation owners in real time.</p>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Reference No.</th>
                <th>Property &amp; Room</th>
                <th>Stay Dates</th>
                <th>Guests / Units</th>
                <th>Total (PHP)</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>${myResRows}</tbody>
          </table>
        </div>
      </section>`;
  }

  return `
    <div class="page-banner">
      <div>
        <h1>Approved Accommodations &amp; Reservations</h1>
        <p>Every property listed below has been permit-verified by the Mati City Tourism Office. Guests pay directly at the property.</p>
      </div>
    </div>

    <section class="surface">
      <div class="section-header">
        <h2 class="section-title">Verified Local Stays (${properties.length})</h2>
      </div>
      <div class="grid-3">${catalogHtml}</div>
    </section>

    ${bookingSectionHtml}
  `;
}
