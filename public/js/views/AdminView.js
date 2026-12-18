import { escapeHtml, formatPHP, formatDateTime, formatDate } from '../utils/formatting.js';

export function renderAdminView({
  activeTab,
  overview = {},
  destinations = [],
  users = [],
  properties = [],
  categories = [],
  announcements = [],
  reports = [],
  analytics = {},
  logs = [],
  dateRange = { start: '2026-01-01', end: '2026-12-31' },
  user,
  token
}) {
  if (!user || user.role !== 'admin') {
    return `
      <section class="surface-purple">
        <div class="section-header">
          <h1 class="section-title">Mati City Tourism Admin Console</h1>
          <span class="role-tag">Administrator Only</span>
        </div>
        <p class="muted">This management console and all administrative endpoints are protected by server-side Administrator role verification.</p>
        <a href="#auth" class="btn btn-purple">Sign In as Administrator</a>
      </section>`;
  }

  const navItems = [
    { id: 'overview', label: 'Overview', count: null },
    { id: 'destinations', label: 'Destinations', count: destinations.length },
    { id: 'approvals', label: 'Property Approvals', count: overview.pendingProperties || 0, alert: (overview.pendingProperties || 0) > 0 },
    { id: 'users', label: 'User Accounts', count: users.length },
    { id: 'categories', label: 'Categories', count: categories.length },
    { id: 'announcements', label: 'Announcements', count: announcements.length },
    { id: 'moderation', label: 'Review Moderation', count: overview.openReports || 0, alert: (overview.openReports || 0) > 0 },
    { id: 'reports', label: 'Reports & Export', count: null },
    { id: 'logs', label: 'Activity Log', count: null }
  ];

  let workspaceHtml = '';

  if (activeTab === 'overview') {
    workspaceHtml = `
      <section class="surface">
        <div class="section-header">
          <div>
            <h1 class="section-title" style="font-size:1.35rem;">Mati City Tourism Office — Executive Overview</h1>
            <p class="muted-small">Monitor platform health, pending property verifications, and visitor feedback.</p>
          </div>
          <span class="role-tag">Admin Verified</span>
        </div>
        <div class="grid-stats" style="margin-bottom:1.2rem;">
          <div class="kpi-card"><div class="kpi-value">${overview.totalUsers || 0}</div><div class="kpi-label">Registered Users</div></div>
          <div class="kpi-card"><div class="kpi-value">${overview.totalDestinations || 0}</div><div class="kpi-label">Published Destinations</div></div>
          <div class="kpi-card kpi-success"><div class="kpi-value">${overview.totalAccommodations || 0}</div><div class="kpi-label">Approved Stays</div></div>
          <div class="kpi-card"><div class="kpi-value">${overview.totalReservations || 0}</div><div class="kpi-label">Total Reservations</div></div>
          <div class="kpi-card kpi-warning"><div class="kpi-value">${overview.pendingProperties || 0}</div><div class="kpi-label">Pending Permits</div></div>
          <div class="kpi-card kpi-purple"><div class="kpi-value">${overview.openReports || 0}</div><div class="kpi-label">Flagged Reviews</div></div>
        </div>
        <div class="grid-2">
          <div class="feed-item warning">
            <strong>Pending Property Approvals (${overview.pendingProperties || 0})</strong>
            <p class="muted-small">Verify business permits before newly registered accommodations appear publicly.</p>
            <button type="button" class="btn btn-purple btn-sm" style="margin-top:0.55rem;" data-admin-tab="approvals">Review Approvals →</button>
          </div>
          <div class="feed-item purple">
            <strong>Open Review Reports (${overview.openReports || 0})</strong>
            <p class="muted-small">Moderate reported comments to keep visitor ratings trustworthy.</p>
            <button type="button" class="btn btn-outline btn-sm" style="margin-top:0.55rem;" data-admin-tab="moderation">Open Moderation Queue →</button>
          </div>
        </div>
      </section>`;
  } else if (activeTab === 'destinations') {
    workspaceHtml = `
      <section class="surface">
        <div class="section-header">
          <div>
            <h2 class="section-title">Tourist Destination Records (${destinations.length})</h2>
            <p class="muted-small">Add new Mati spots, update details, hide entries from public search, or archive outdated listings.</p>
          </div>
          <button type="button" class="btn btn-purple btn-sm" id="btn-open-add-dest-modal">+ Add Destination</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Destination</th><th>Category &amp; Barangay</th><th>Entrance Fee</th><th>Rating</th><th>Status</th><th>Controls</th></tr></thead>
            <tbody>
              ${destinations
                .map(
                  (d) => `
                <tr>
                  <td><strong>${escapeHtml(d.name)}</strong>${d.is_featured ? ' <span class="badge badge-teal">Featured</span>' : ''}</td>
                  <td>${escapeHtml(d.category_name)}<br><span class="muted-small">${escapeHtml(d.barangay)}</span></td>
                  <td>${d.entrance_fee > 0 ? formatPHP(d.entrance_fee) : 'Free'}</td>
                  <td>${d.avg_rating ? `${d.avg_rating} ★ (${d.review_count})` : '—'}</td>
                  <td><span class="badge badge-${escapeHtml(d.status)}">${escapeHtml(d.status)}</span></td>
                  <td>
                    <div class="btn-group">
                      <button type="button" class="btn btn-outline btn-sm" data-action="admin-edit-dest" data-id="${d.id}">Edit</button>
                      ${
                        d.status !== 'published'
                          ? `<button type="button" class="btn btn-success btn-sm" data-action="admin-dest-status" data-id="${d.id}" data-status="published">Publish</button>`
                          : `<button type="button" class="btn btn-outline btn-sm" data-action="admin-dest-status" data-id="${d.id}" data-status="hidden">Hide</button>`
                      }
                      <button type="button" class="btn btn-danger btn-sm" data-action="admin-dest-status" data-id="${d.id}" data-status="archived">Archive</button>
                    </div>
                  </td>
                </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </section>`;
  } else if (activeTab === 'approvals') {
    workspaceHtml = `
      <section class="surface">
        <div class="section-header">
          <div>
            <h2 class="section-title">Owner &amp; Property Permit Verification</h2>
            <p class="muted-small">Inspect private business permits and approve or reject listings with mandatory remarks.</p>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Property &amp; Barangay</th><th>Owner</th><th>Business Permit</th><th>Status &amp; Remarks</th><th>Decision</th></tr></thead>
            <tbody>
              ${properties
                .map(
                  (p) => `
                <tr>
                  <td><strong>${escapeHtml(p.name)}</strong><br><span class="muted-small">${escapeHtml(p.barangay)}</span></td>
                  <td>${escapeHtml(p.owner_name)}<br><span class="muted-small">${escapeHtml(p.owner_email)}</span></td>
                  <td>
                    <code>${escapeHtml(p.permit_file || 'None')}</code><br>
                    ${p.permit_file ? `<a href="/api/properties/${p.id}/permit?token=${encodeURIComponent(token || '')}" target="_blank" rel="noopener">Inspect Private Permit ↗</a>` : ''}
                  </td>
                  <td>
                    <span class="badge badge-${escapeHtml(p.approval_status)}">${escapeHtml(p.approval_status)}</span>
                    <div class="muted-small">${escapeHtml(p.approval_remarks || '—')}</div>
                  </td>
                  <td>
                    <div class="btn-group">
                      <button type="button" class="btn btn-success btn-sm" data-action="admin-prop-decide" data-id="${p.id}" data-name="${escapeHtml(p.name)}" data-decision="Approved">Approve</button>
                      <button type="button" class="btn btn-danger btn-sm" data-action="admin-prop-decide" data-id="${p.id}" data-name="${escapeHtml(p.name)}" data-decision="Rejected">Reject</button>
                    </div>
                  </td>
                </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </section>`;
  } else if (activeTab === 'users') {
    workspaceHtml = `
      <section class="surface">
        <div class="section-header">
          <div>
            <h2 class="section-title">User Accounts (${users.length})</h2>
            <p class="muted-small">Verify newly registered accounts directly (alternative to email code verification), or suspend/activate verified accounts.</p>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Name</th><th>Email &amp; Mobile</th><th>Role</th><th>Email Verified</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              ${users
                .map(
                  (u) => `
                <tr>
                  <td><strong>${escapeHtml(u.name)}</strong></td>
                  <td>${escapeHtml(u.email)}<br><span class="muted-small">${escapeHtml(u.mobile)}</span></td>
                  <td><span class="badge ${u.role === 'tourist' ? 'badge-teal' : 'badge-purple'}">${escapeHtml(u.role)}</span></td>
                  <td><span class="badge ${u.email_verified_at ? 'badge-Confirmed' : 'badge-Pending'}">${u.email_verified_at ? 'Verified' : 'Unverified'}</span></td>
                  <td><span class="badge badge-${escapeHtml(u.status)}">${escapeHtml(u.status)}</span></td>
                  <td>
                    ${
                      u.id !== user.id
                        ? !u.email_verified_at
                          ? `<button type="button" class="btn btn-primary btn-sm" data-action="admin-user-verify" data-id="${u.id}">Verify</button>`
                          : u.status === 'active'
                          ? `<button type="button" class="btn btn-danger btn-sm" data-action="admin-user-status" data-id="${u.id}" data-status="suspended">Suspend</button>`
                          : `<button type="button" class="btn btn-success btn-sm" data-action="admin-user-status" data-id="${u.id}" data-status="active">Activate</button>`
                        : '<span class="muted-small">Current session</span>'
                    }
                  </td>
                </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </section>`;
  } else if (activeTab === 'categories') {
    workspaceHtml = `
      <section class="surface">
        <h2 class="section-title" style="margin-bottom:0.85rem;">Destination Categories</h2>
        <form id="admin-add-cat-form" class="filter-bar" style="margin-bottom:1.15rem;">
          <input type="text" name="name" placeholder="Add category (e.g., Island, Eco-Park, Waterfall)" required style="flex:1;" />
          <button type="submit" class="btn btn-purple btn-sm">+ Add Category</button>
        </form>
        <div class="btn-group">
          ${categories
            .map(
              (c) =>
                `<span class="badge badge-teal" style="font-size:0.86rem;padding:0.4rem 0.85rem;">
                  ${escapeHtml(c.name)}
                  <button type="button" data-action="admin-del-cat" data-id="${c.id}" style="border:none;background:none;color:var(--danger);cursor:pointer;font-weight:800;margin-left:0.4rem;" aria-label="Delete category ${escapeHtml(c.name)}">&times;</button>
                 </span>`
            )
            .join('')}
        </div>
      </section>`;
  } else if (activeTab === 'announcements') {
    workspaceHtml = `
      <section class="surface">
        <h2 class="section-title" style="margin-bottom:0.25rem;">Tourism Advisories &amp; In-App Broadcast</h2>
        <p class="muted-small" style="margin-bottom:1rem;">Published advisories appear on the Tourism Dashboard and push an in-app alert to all active users.</p>
        <form id="admin-announcement-form" class="surface-cyan">
          <div class="form-group">
            <label for="ann-title">Advisory Title</label>
            <input type="text" id="ann-title" name="title" required placeholder="e.g., Pujada Bay Festival Schedule" />
          </div>
          <div class="form-group">
            <label for="ann-body">Message</label>
            <textarea id="ann-body" name="body" required placeholder="Write official tourism update or safety notice..."></textarea>
          </div>
          <button type="submit" class="btn btn-purple btn-sm">Publish &amp; Broadcast</button>
        </form>
        <div class="list-stack">
          ${announcements
            .map(
              (a) => `
            <div class="feed-item">
              <div class="section-header" style="margin-bottom:0.25rem;">
                <strong>${escapeHtml(a.title)}</strong>
                <button type="button" class="btn btn-danger btn-sm" data-action="admin-del-ann" data-id="${a.id}">Delete</button>
              </div>
              <p class="muted-small">${escapeHtml(a.body)}</p>
              <div class="muted-small" style="font-size:0.77rem;">${formatDate(a.publish_date)}</div>
            </div>`
            )
            .join('')}
        </div>
      </section>`;
  } else if (activeTab === 'moderation') {
    workspaceHtml = `
      <section class="surface">
        <h2 class="section-title" style="margin-bottom:0.85rem;">Review Moderation Queue</h2>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Place</th><th>Review</th><th>Report Reason</th><th>Status</th><th>Decision</th></tr></thead>
            <tbody>
              ${
                reports.length
                  ? reports
                      .map(
                        (rep) => `
                    <tr>
                      <td><strong>${escapeHtml(rep.place_name || 'Place')}</strong></td>
                      <td><strong>${escapeHtml(rep.author_name)}</strong> (${rep.rating}★)<br>${escapeHtml(rep.comment)}</td>
                      <td>${escapeHtml(rep.reason)}<br><span class="muted-small">by ${escapeHtml(rep.reporter_name)}</span></td>
                      <td><span class="badge badge-${rep.review_status === 'hidden' ? 'hidden' : 'Pending'}">${escapeHtml(rep.review_status)}</span></td>
                      <td>
                        <div class="btn-group">
                          <button type="button" class="btn btn-danger btn-sm" data-action="moderate-review" data-id="${rep.review_id}" data-mod-action="hide">Hide</button>
                          <button type="button" class="btn btn-outline btn-sm" data-action="moderate-review" data-id="${rep.review_id}" data-mod-action="keep">Keep</button>
                        </div>
                      </td>
                    </tr>`
                      )
                      .join('')
                  : '<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:1.25rem;">No reported reviews in queue.</td></tr>'
              }
            </tbody>
          </table>
        </div>
      </section>`;
  } else if (activeTab === 'reports') {
    const csvUrl = `/api/admin/analytics/csv?start_date=${encodeURIComponent(dateRange.start)}&end_date=${encodeURIComponent(dateRange.end)}&token=${encodeURIComponent(token || '')}`;
    const resSummary = analytics.reservationSummary || [];
    const maxResCount = Math.max(1, ...resSummary.map((r) => r.count || 0));
    const ratingTrends = analytics.ratingTrends || [];
    const maxRatingCount = Math.max(1, ...ratingTrends.map((r) => r.count || 0));

    workspaceHtml = `
      <section class="surface">
        <div class="section-header">
          <div>
            <h2 class="section-title">Tourism Reports &amp; Date-Range Analytics</h2>
            <p class="muted-small">Period: ${escapeHtml(dateRange.start)} to ${escapeHtml(dateRange.end)}</p>
          </div>
          <div class="btn-group no-print">
            <a href="${csvUrl}" class="btn btn-primary btn-sm">Export CSV</a>
            <button type="button" class="btn btn-outline btn-sm" id="btn-admin-print">Print / Export PDF</button>
          </div>
        </div>

        <form id="admin-report-filter" class="filter-bar no-print" style="margin-bottom:1.25rem;">
          <label style="display:flex;align-items:center;gap:0.4rem;">From <input type="date" name="start_date" value="${escapeHtml(dateRange.start)}" style="width:auto;" /></label>
          <label style="display:flex;align-items:center;gap:0.4rem;">To <input type="date" name="end_date" value="${escapeHtml(dateRange.end)}" style="width:auto;" /></label>
          <button type="submit" class="btn btn-navy btn-sm">Generate Report</button>
        </form>

        <div class="grid-2" style="margin-bottom:1.25rem;">
          <div class="surface-cyan" style="margin-bottom:0;">
            <h3 style="margin:0 0 0.75rem 0;font-size:0.95rem;color:var(--navy);">Reservations by Status</h3>
            ${
              resSummary.length
                ? resSummary
                    .map(
                      (r) => `
                  <div class="bar-row">
                    <span><strong>${escapeHtml(r.status)}</strong></span>
                    <div class="bar-track light"><div class="bar-fill teal" style="width:${Math.round((r.count / maxResCount) * 100)}%;"></div></div>
                    <span style="text-align:right;font-weight:700;">${r.count}</span>
                  </div>`
                    )
                    .join('')
                : '<p class="muted-small">No reservation records in this period.</p>'
            }
          </div>
          <div class="surface-purple" style="margin-bottom:0;">
            <h3 style="margin:0 0 0.75rem 0;font-size:0.95rem;color:var(--navy);">Visitor Rating Trends</h3>
            ${
              ratingTrends.length
                ? ratingTrends
                    .map(
                      (rt) => `
                  <div class="bar-row">
                    <span><strong>${rt.rating} Stars</strong></span>
                    <div class="bar-track light"><div class="bar-fill purple" style="width:${Math.round((rt.count / maxRatingCount) * 100)}%;"></div></div>
                    <span style="text-align:right;font-weight:700;">${rt.count}</span>
                  </div>`
                    )
                    .join('')
                : '<p class="muted-small">No published ratings in this period.</p>'
            }
          </div>
        </div>

        <h3 style="font-size:0.96rem;color:var(--navy);margin:0 0 0.5rem 0;">Reservation Revenue Breakdown</h3>
        <div class="table-wrap" style="margin-bottom:1.25rem;">
          <table>
            <thead><tr><th>Status</th><th>Count</th><th>Estimated Total (PHP)</th></tr></thead>
            <tbody>
              ${
                resSummary.length
                  ? resSummary.map((r) => `<tr><td><span class="badge badge-${escapeHtml(r.status)}">${escapeHtml(r.status)}</span></td><td>${r.count}</td><td><strong>${formatPHP(r.total_php)}</strong></td></tr>`).join('')
                  : '<tr><td colspan="3" style="text-align:center;color:var(--muted);">No data in selected range.</td></tr>'
              }
            </tbody>
          </table>
        </div>

        <h3 style="font-size:0.96rem;color:var(--navy);margin:0 0 0.5rem 0;">Popular Mati City Destinations</h3>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Destination</th><th>Barangay</th><th>Category</th><th>Avg Rating</th><th>Reviews</th><th>Itinerary Adds</th></tr></thead>
            <tbody>
              ${(analytics.popularDestinations || [])
                .map(
                  (d) =>
                    `<tr><td><strong>${escapeHtml(d.name)}</strong></td><td>${escapeHtml(d.barangay)}</td><td>${escapeHtml(d.category)}</td><td>${d.avg_rating || 'N/A'}</td><td>${d.review_count}</td><td>${d.itinerary_adds}</td></tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </section>`;
  } else if (activeTab === 'logs') {
    workspaceHtml = `
      <section class="surface">
        <div class="section-header">
          <div>
            <h2 class="section-title">Administrative Activity Log</h2>
            <p class="muted-small">Immutable audit trail recording every moderation, approval, and governance action.</p>
          </div>
          <span class="role-tag">Audit Trail</span>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Timestamp</th><th>Staff Account</th><th>Action</th><th>Target</th><th>Details</th></tr></thead>
            <tbody>
              ${logs
                .map(
                  (l) =>
                    `<tr><td>${formatDateTime(l.created_at)}</td><td>${escapeHtml(l.actor_name)}</td><td><code>${escapeHtml(l.action)}</code></td><td>${escapeHtml(l.target_type)} #${l.target_id || '—'}</td><td>${escapeHtml(l.details)}</td></tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </section>`;
  }

  return `
    <div class="grid-admin">
      <aside class="admin-sidebar no-print">
        <div class="admin-sidebar-head">
          <strong>Admin Console</strong>
          <small>Mati City Tourism Office</small>
        </div>
        ${navItems
          .map(
            (item) =>
              `<button type="button" class="admin-nav-btn ${activeTab === item.id ? 'active' : ''}" data-admin-tab="${item.id}">
                <span>${escapeHtml(item.label)}</span>
                ${item.count !== null ? `<span class="admin-count-pill ${item.alert ? 'alert' : ''}">${item.count}</span>` : ''}
               </button>`
          )
          .join('')}
      </aside>
      <div>${workspaceHtml}</div>
    </div>
  `;
}
