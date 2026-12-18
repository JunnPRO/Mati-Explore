import { escapeHtml, formatDateTime } from '../utils/formatting.js';

export function renderNotificationsView({ notifications, unreadCount, filter, user }) {
  if (!user) {
    return `
      <section class="cta-gate">
        <div>
          <h1 class="section-title">Notification Center</h1>
          <p class="muted-small">Sign in to view reservation alerts, 1-day check-in reminders, property approvals, and city advisories.</p>
        </div>
        <a href="#auth" class="btn btn-primary">Sign In</a>
      </section>`;
  }

  const listHtml = notifications.length
    ? notifications
        .map(
          (n) => `
      <article class="feed-item ${n.read_at ? '' : 'unread'}">
        <div class="section-header" style="margin-bottom:0.3rem;">
          <div class="btn-group">
            <span class="badge ${n.read_at ? 'badge-Cancelled' : 'badge-purple'}">${n.read_at ? 'Read' : 'Unread'}</span>
            <span class="badge badge-teal">${escapeHtml(n.type)}</span>
          </div>
          <span class="muted-small">${formatDateTime(n.created_at)}</span>
        </div>
        <p style="margin:0.35rem 0 0.65rem;color:var(--ink-soft);">${escapeHtml(n.message)}</p>
        <div class="btn-group">
          <a href="${escapeHtml(n.link || '#dashboard')}" class="btn btn-outline btn-sm">Open Related Page</a>
          ${!n.read_at ? `<button type="button" class="btn btn-primary btn-sm" data-action="mark-notif-read" data-id="${n.id}">Mark as Read</button>` : ''}
        </div>
      </article>`
        )
        .join('')
    : '<div class="empty-state">You have no notifications matching this filter.</div>';

  return `
    <div class="page-banner">
      <div>
        <h1>Notification Center</h1>
        <p>${unreadCount} unread alert${unreadCount === 1 ? '' : 's'} • Delivered in-app and via SMTP email.</p>
      </div>
      <div class="btn-group">
        <button type="button" class="pill ${filter === 'all' ? 'active' : ''}" data-notif-filter="all">All</button>
        <button type="button" class="pill ${filter === 'unread' ? 'active' : ''}" data-notif-filter="unread">Unread (${unreadCount})</button>
        <button type="button" class="btn btn-primary btn-sm" id="btn-mark-all-read" ${unreadCount === 0 ? 'disabled' : ''}>Mark All as Read</button>
      </div>
    </div>

    <section class="surface">
      <div class="list-stack">${listHtml}</div>
    </section>
  `;
}
