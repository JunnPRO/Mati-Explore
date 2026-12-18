/**
 * MatiExplore Intl Formatting & Safe Rendering Helpers (Activity 2)
 */

const phpFormatter = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  minimumFractionDigits: 2
});

const dateFormatter = new Intl.DateTimeFormat('en-PH', {
  year: 'numeric',
  month: 'short',
  day: 'numeric'
});

const dateTimeFormatter = new Intl.DateTimeFormat('en-PH', {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit'
});

export function formatPHP(amount) {
  const num = Number(amount);
  return phpFormatter.format(Number.isFinite(num) ? num : 0);
}

export function formatDate(dateStr) {
  if (!dateStr) return '—';
  const normalized = dateStr.includes('T') ? dateStr : `${dateStr}T00:00:00`;
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? String(dateStr) : dateFormatter.format(parsed);
}

export function formatDateTime(isoStr) {
  if (!isoStr) return '—';
  const normalized = isoStr.includes('T') ? isoStr : isoStr.replace(' ', 'T') + 'Z';
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? String(isoStr) : dateTimeFormatter.format(parsed);
}

export function formatStars(avgRating, reviewCount = 0) {
  if (avgRating === null || avgRating === undefined || Number(reviewCount) === 0) {
    return '<span class="muted">No ratings yet</span>';
  }
  const rounded = Math.round(Number(avgRating));
  const stars = '★'.repeat(Math.max(1, Math.min(5, rounded))) + '☆'.repeat(5 - Math.max(1, Math.min(5, rounded)));
  return `<span class="star-rating" aria-label="${avgRating} out of 5 stars">${Number(avgRating).toFixed(1)} ${stars}</span> <span class="muted">(${reviewCount})</span>`;
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildGoogleMapsDirectionsUrl(lat, lng) {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${lat},${lng}`)}`;
}
