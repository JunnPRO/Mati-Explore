import { escapeHtml, formatPHP, formatDate } from '../utils/formatting.js';
import { getRemainingHours } from '../utils/pureLogic.js';

export function renderOwnerView({ activeTab = 'requests', properties, reservations, user, token }) {
  if (!user || user.role !== 'owner') {
    return `
      <section class="surface-purple">
        <div class="section-header">
          <h1 class="section-title">Accommodation Owner Studio</h1>
          <span class="role-tag">Owner Access Only</span>
        </div>
        <p class="muted">This workspace is restricted to authenticated Accommodation Owners.</p>
        <a href="#auth" class="btn btn-purple">Sign In as Accommodation Owner</a>
      </section>`;
  }

  const pendingResCount = reservations.filter((r) => r.status === 'Pending').length;
  const confirmedResCount = reservations.filter((r) => r.status === 'Confirmed').length;
  const approvedPropCount = properties.filter((p) => p.approval_status === 'Approved').length;
  const allRooms = properties.flatMap((p) =>
    (p.rooms || []).map((rm) => ({ ...rm, property_name: p.name, property_status: p.approval_status }))
  );
  const allBlocks = properties.flatMap((p) =>
    (p.blocks || []).map((b) => ({ ...b, property_name: p.name }))
  );

  let tabContentHtml = '';

  if (activeTab === 'requests') {
    const queueRows = reservations.length
      ? reservations
          .map((r) => {
            const hrs = r.status === 'Pending' ? getRemainingHours(r.expires_at) : null;
            return `
          <tr>
            <td><strong>${escapeHtml(r.reference_no)}</strong></td>
            <td><strong>${escapeHtml(r.property_name)}</strong><br><span class="muted-small">${escapeHtml(r.room_name)}</span></td>
            <td>${escapeHtml(r.tourist_name)}<br><span class="muted-small">${escapeHtml(r.tourist_mobile)}</span></td>
            <td>${formatDate(r.check_in)} → ${formatDate(r.check_out)}<br><span class="muted-small">${r.guests} guest(s), ${r.units} unit(s)</span></td>
            <td><strong>${formatPHP(r.total)}</strong></td>
            <td>
              <span class="badge badge-${escapeHtml(r.status)}">${escapeHtml(r.status)}</span>
              ${hrs !== null ? `<div class="muted-small" style="color:var(--warning);font-weight:700;">Expires in ${hrs}h</div>` : ''}
            </td>
            <td>
              <div class="btn-group">
                ${
                  r.status === 'Pending'
                    ? `<button type="button" class="btn btn-success btn-sm" data-action="owner-decide-res" data-id="${r.id}" data-decision="Confirmed">Confirm</button>
                       <button type="button" class="btn btn-danger btn-sm" data-action="owner-decide-res" data-id="${r.id}" data-decision="Declined">Decline</button>`
                    : ''
                }
                ${
                  r.status === 'Confirmed'
                    ? `<button type="button" class="btn btn-primary btn-sm" data-action="owner-decide-res" data-id="${r.id}" data-decision="Completed">Mark Completed</button>`
                    : ''
                }
                ${!['Pending', 'Confirmed'].includes(r.status) ? '<span class="muted-small">—</span>' : ''}
              </div>
            </td>
          </tr>`;
          })
          .join('')
      : '<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:1.5rem;">No incoming reservation requests yet.</td></tr>';

    tabContentHtml = `
      <section class="surface">
        <div class="section-header">
          <div>
            <h2 class="section-title">Incoming Reservation Requests</h2>
            <p class="muted-small">Unanswered Pending requests expire automatically after 24 hours to free up room inventory.</p>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Reference</th><th>Property &amp; Room</th><th>Guest</th><th>Stay &amp; Party</th><th>Total (PHP)</th><th>Status</th><th>Action</th></tr>
            </thead>
            <tbody>${queueRows}</tbody>
          </table>
        </div>
      </section>`;
  } else if (activeTab === 'properties') {
    const propCards = properties.length
      ? properties
          .map(
            (p) => `
          <div class="feed-item ${p.approval_status === 'Approved' ? '' : 'warning'}">
            <div class="section-header" style="margin-bottom:0.35rem;">
              <div>
                <strong style="font-size:1.05rem;">${escapeHtml(p.name)}</strong>
                <span class="badge badge-${escapeHtml(p.approval_status)}" style="margin-left:0.4rem;">${escapeHtml(p.approval_status)}</span>
              </div>
              <div class="btn-group">
                <button type="button" class="btn btn-outline btn-sm" data-action="owner-edit-property" data-id="${p.id}">Edit Property</button>
                ${
                  p.permit_file
                    ? `<a href="/api/properties/${p.id}/permit?token=${encodeURIComponent(token || '')}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">View Permit ↗</a>`
                    : ''
                }
              </div>
            </div>
            <div class="muted-small">${escapeHtml(p.address)} • ${escapeHtml(p.barangay)} • ${escapeHtml(p.contact)}</div>
            <p class="muted-small" style="margin-top:0.35rem;">${escapeHtml(p.description)}</p>
            ${p.approval_remarks ? `<div class="muted-small" style="margin-top:0.4rem;"><strong>Tourism Office Remarks:</strong> ${escapeHtml(p.approval_remarks)}</div>` : ''}
            <div class="muted-small" style="margin-top:0.35rem;"><strong>Policy:</strong> ${escapeHtml(p.policy)}</div>
          </div>`
          )
          .join('')
      : '<div class="empty-state">You have not registered any properties yet.</div>';

    tabContentHtml = `
      <div class="grid-2" style="align-items:start;">
        <section class="surface" style="margin-bottom:0;">
          <h2 class="section-title" style="margin-bottom:0.85rem;">My Registered Properties (${properties.length})</h2>
          <div class="list-stack">${propCards}</div>
          <div class="alert-box alert-info" style="margin-top:1rem;margin-bottom:0;">
            <strong>Public Visibility Safeguard:</strong> Only Administrator-approved properties appear in public listings and on the interactive map. Uploaded business permits remain private to you and Tourism Staff.
          </div>
        </section>

        <section class="surface-cyan" style="margin-bottom:0;">
          <h2 class="section-title" style="margin-bottom:0.25rem;">Register a New Property</h2>
          <p class="muted-small" style="margin-bottom:0.9rem;">Submit property information and business permit proof for Mati City Tourism verification.</p>
          <form id="owner-property-form" enctype="multipart/form-data">
            <div class="form-grid">
              <div class="form-group full">
                <label for="prop-name">Property Name</label>
                <input type="text" id="prop-name" name="name" required placeholder="e.g., Dahican Palm Cottages" />
              </div>
              <div class="form-group">
                <label for="prop-brgy">Barangay</label>
                <input type="text" id="prop-brgy" name="barangay" required placeholder="e.g., Brgy. Dahican" />
              </div>
              <div class="form-group">
                <label for="prop-contact">Contact Number</label>
                <input type="tel" id="prop-contact" name="contact" required value="${escapeHtml(user.mobile)}" />
              </div>
              <div class="form-group full">
                <label for="prop-address">Complete Street Address</label>
                <input type="text" id="prop-address" name="address" required placeholder="Purok / Street, Mati City" />
              </div>
              <div class="form-group">
                <label for="prop-lat">Latitude</label>
                <input type="number" id="prop-lat" name="latitude" step="0.0001" value="6.9150" required />
              </div>
              <div class="form-group">
                <label for="prop-lng">Longitude</label>
                <input type="number" id="prop-lng" name="longitude" step="0.0001" value="126.2800" required />
              </div>
              <div class="form-group full">
                <label for="prop-desc">Description</label>
                <textarea id="prop-desc" name="description" required placeholder="Describe rooms, scenery, and guest amenities..."></textarea>
              </div>
              <div class="form-group full">
                <label for="prop-amenities">Amenities (comma-separated)</label>
                <input type="text" id="prop-amenities" name="amenities" placeholder="Beachfront, Free Wi-Fi, Parking, Breakfast" />
              </div>
              <div class="form-group full">
                <label for="prop-policy">House &amp; Cancellation Policy</label>
                <textarea id="prop-policy" name="policy" required>Free cancellation up to 48 hours before check-in. Guests settle payment directly at property reception.</textarea>
              </div>
              <div class="form-group full">
                <label for="prop-photo">Property Cover Photo (JPG, PNG, WEBP — max 5MB)</label>
                <input type="file" id="prop-photo" name="photo" accept="image/jpeg,image/png,image/webp" />
              </div>
              <div class="form-group full">
                <label for="prop-permit">Business Permit / Proof of Ownership (PDF, JPG, PNG, WEBP — max 5MB)</label>
                <input type="file" id="prop-permit" name="permit" accept=".pdf,.jpg,.jpeg,.png,.webp" />
              </div>
              <div class="form-group full">
                <button type="submit" class="btn btn-purple">Submit for Admin Approval</button>
              </div>
            </div>
          </form>
        </section>
      </div>`;
  } else if (activeTab === 'rooms') {
    const roomRows = allRooms.length
      ? allRooms
          .map(
            (rm) => `
          <tr>
            <td><strong>${escapeHtml(rm.property_name)}</strong><br><span class="badge badge-${escapeHtml(rm.property_status)}">${escapeHtml(rm.property_status)}</span></td>
            <td><strong>${escapeHtml(rm.name)}</strong><br><span class="muted-small">${escapeHtml(rm.amenities || 'Standard')}</span></td>
            <td>${rm.capacity} guest(s)</td>
            <td><strong>${formatPHP(rm.price_per_night)}</strong> / night</td>
            <td>${rm.quantity} unit(s)</td>
            <td><span class="badge badge-${escapeHtml(rm.status)}">${escapeHtml(rm.status)}</span></td>
            <td><button type="button" class="btn btn-outline btn-sm" data-action="owner-edit-room" data-id="${rm.id}">Edit Room</button></td>
          </tr>`
          )
          .join('')
      : '<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:1.25rem;">No room types configured yet.</td></tr>';

    tabContentHtml = `
      <section class="surface">
        <h2 class="section-title" style="margin-bottom:0.85rem;">Configured Room Types (${allRooms.length})</h2>
        <div class="table-wrap" style="margin-bottom:1.25rem;">
          <table>
            <thead><tr><th>Property</th><th>Room Type &amp; Amenities</th><th>Capacity</th><th>Rate</th><th>Units</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>${roomRows}</tbody>
          </table>
        </div>

        <form id="owner-room-form" class="surface-cyan" style="margin-bottom:0;">
          <h3 style="margin:0 0 0.75rem 0;font-size:1rem;color:var(--navy);">+ Add New Room Type</h3>
          <div class="form-grid">
            <div class="form-group">
              <label for="rm-prop">Property</label>
              <select id="rm-prop" name="property_id" required>
                ${properties.map((p) => `<option value="${p.id}">${escapeHtml(p.name)} (${escapeHtml(p.approval_status)})</option>`).join('')}
              </select>
            </div>
            <div class="form-group">
              <label for="rm-name">Room Name</label>
              <input type="text" id="rm-name" name="name" required placeholder="e.g., Sunset Ocean Suite" />
            </div>
            <div class="form-group">
              <label for="rm-cap">Guest Capacity</label>
              <input type="number" id="rm-cap" name="capacity" min="1" value="2" required />
            </div>
            <div class="form-group">
              <label for="rm-rate">Nightly Rate (PHP)</label>
              <input type="number" id="rm-rate" name="price_per_night" min="100" step="50" value="2200" required />
            </div>
            <div class="form-group">
              <label for="rm-qty">Available Units</label>
              <input type="number" id="rm-qty" name="quantity" min="1" value="2" required />
            </div>
            <div class="form-group">
              <label for="rm-amen">Room Amenities</label>
              <input type="text" id="rm-amen" name="amenities" placeholder="AC, Queen Bed, Hot Shower, Balcony" />
            </div>
            <div class="form-group full">
              <button type="submit" class="btn btn-primary btn-sm" ${properties.length === 0 ? 'disabled' : ''}>Save Room Type</button>
            </div>
          </div>
        </form>
      </section>`;
  } else if (activeTab === 'calendar') {
    const blockRows = allBlocks.length
      ? allBlocks
          .map(
            (b) => `
          <tr>
            <td><strong>${escapeHtml(b.property_name)}</strong></td>
            <td>${escapeHtml(b.room_name)}</td>
            <td>${formatDate(b.start_date)} → ${formatDate(b.end_date)}</td>
            <td>${b.units_blocked} unit(s)</td>
            <td>${escapeHtml(b.reason || 'Maintenance')}</td>
            <td><button type="button" class="btn btn-danger btn-sm" data-action="delete-block" data-id="${b.id}">Unblock</button></td>
          </tr>`
          )
          .join('')
      : '<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:1.25rem;">No blocked dates scheduled.</td></tr>';

    tabContentHtml = `
      <div class="grid-2" style="align-items:start;">
        <section class="surface" style="margin-bottom:0;">
          <h2 class="section-title" style="margin-bottom:0.85rem;">Active Unavailable Date Blocks</h2>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Property</th><th>Room</th><th>Dates</th><th>Units</th><th>Reason</th><th>Action</th></tr></thead>
              <tbody>${blockRows}</tbody>
            </table>
          </div>
        </section>

        <section class="surface-cyan" style="margin-bottom:0;">
          <h2 class="section-title" style="margin-bottom:0.25rem;">Block Unavailable Dates</h2>
          <p class="muted-small" style="margin-bottom:0.9rem;">Prevent online bookings during room maintenance or walk-in occupancy.</p>
          <form id="owner-block-form">
            <div class="form-group">
              <label for="blk-room">Select Room Type</label>
              <select id="blk-room" name="room_id" required>
                ${allRooms.map((rm) => `<option value="${rm.id}">${escapeHtml(rm.property_name)} — ${escapeHtml(rm.name)} (${rm.quantity} units)</option>`).join('')}
              </select>
            </div>
            <div class="form-grid">
              <div class="form-group"><label for="blk-start">Start Date</label><input type="date" id="blk-start" name="start_date" required /></div>
              <div class="form-group"><label for="blk-end">End Date</label><input type="date" id="blk-end" name="end_date" required /></div>
              <div class="form-group"><label for="blk-units">Units Blocked</label><input type="number" id="blk-units" name="units_blocked" min="1" value="1" required /></div>
              <div class="form-group"><label for="blk-reason">Reason</label><input type="text" id="blk-reason" name="reason" value="Walk-in / Maintenance" /></div>
            </div>
            <button type="submit" class="btn btn-navy btn-sm" ${allRooms.length === 0 ? 'disabled' : ''}>Block Dates</button>
          </form>
        </section>
      </div>`;
  }

  return `
    <section class="surface-owner-hero">
      <div class="section-header" style="margin-bottom:0.85rem;">
        <div>
          <span class="eyebrow" style="background:rgba(255,255,255,0.18);color:#EDE9FE;">Accommodation Owner Studio</span>
          <h1 style="margin:0;font-size:1.65rem;">Welcome, ${escapeHtml(user.name)}</h1>
          <p style="margin:0.25rem 0 0 0;color:#DDD6FE;font-size:0.92rem;">Manage your verified Mati City properties, room rates, availability blocks, and reservation queue.</p>
        </div>
      </div>
      <div class="grid-stats">
        <div class="kpi-card kpi-warning"><div class="kpi-value">${pendingResCount}</div><div class="kpi-label">Pending Requests</div></div>
        <div class="kpi-card kpi-success"><div class="kpi-value">${confirmedResCount}</div><div class="kpi-label">Confirmed Stays</div></div>
        <div class="kpi-card kpi-purple"><div class="kpi-value">${approvedPropCount} / ${properties.length}</div><div class="kpi-label">Approved Properties</div></div>
        <div class="kpi-card"><div class="kpi-value">${allRooms.length}</div><div class="kpi-label">Room Types</div></div>
      </div>
    </section>

    <div class="tab-bar" role="tablist">
      <button type="button" class="tab-btn tab-purple ${activeTab === 'requests' ? 'active' : ''}" data-owner-tab="requests">Reservation Requests (${pendingResCount})</button>
      <button type="button" class="tab-btn tab-purple ${activeTab === 'properties' ? 'active' : ''}" data-owner-tab="properties">My Properties (${properties.length})</button>
      <button type="button" class="tab-btn tab-purple ${activeTab === 'rooms' ? 'active' : ''}" data-owner-tab="rooms">Rooms &amp; Rates (${allRooms.length})</button>
      <button type="button" class="tab-btn tab-purple ${activeTab === 'calendar' ? 'active' : ''}" data-owner-tab="calendar">Availability Calendar (${allBlocks.length})</button>
    </div>

    ${tabContentHtml}
  `;
}
