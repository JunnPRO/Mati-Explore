import { escapeHtml, formatDate, formatStars } from '../utils/formatting.js';

export function renderReviewsView({ destinations, properties, selectedPlaceType, selectedPlaceId, reviewData, adminReports, user }) {
  const isAdmin = user && user.role === 'admin';

  const currentPlace =
    selectedPlaceType === 'property'
      ? properties.find((p) => String(p.id) === String(selectedPlaceId)) || properties[0]
      : destinations.find((d) => String(d.id) === String(selectedPlaceId)) || destinations[0];

  const reviews = reviewData.reviews || [];
  const breakdown = reviewData.breakdown || { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  const totalCount = reviewData.count || 0;
  const existingUserReview = user ? reviews.find((r) => r.user_id === user.id) : null;
  const initialRating = existingUserReview ? existingUserReview.rating : 5;

  const breakdownHtml = [5, 4, 3, 2, 1]
    .map((star) => {
      const cnt = breakdown[star] || 0;
      const pct = totalCount > 0 ? Math.round((cnt / totalCount) * 100) : 0;
      return `
      <div class="bar-row">
        <span>${star} Star${star > 1 ? 's' : ''}</span>
        <div class="bar-track"><div class="bar-fill" style="width:${pct}%;"></div></div>
        <span style="text-align:right;">${cnt}</span>
      </div>`;
    })
    .join('');

  // Write Review Box — ONLY shown when server confirms eligibility!
  let writeBlockHtml = '';
  if (!user) {
    writeBlockHtml = `
      <section class="cta-gate">
        <div>
          <h2 class="section-title" style="margin-bottom:0.15rem;">Have you visited ${escapeHtml(currentPlace ? currentPlace.name : 'Mati City')}?</h2>
          <p class="muted-small">Sign in with a Tourist account to share a verified rating and review with fellow travelers.</p>
        </div>
        <a href="#auth" class="btn btn-primary btn-sm">Sign In to Review</a>
      </section>`;
  } else if (user.role === 'tourist') {
    if (reviewData.canReview) {
      writeBlockHtml = `
        <section class="surface-cyan">
          <div class="section-header" style="margin-bottom:0.5rem;">
            <div>
              <h2 class="section-title">${existingUserReview ? 'Update Your Review' : 'Write a Visitor Review'}</h2>
              <p class="muted-small">
                One review per traveler per place. Submitting again updates your published feedback.
                ${selectedPlaceType === 'property' ? '<span class="badge badge-Confirmed" style="margin-left:0.35rem;">Verified Stay Eligible</span>' : ''}
              </p>
            </div>
          </div>
          <form id="review-form">
            <input type="hidden" name="place_type" value="${escapeHtml(selectedPlaceType)}" />
            <input type="hidden" name="place_id" value="${currentPlace ? currentPlace.id : ''}" />
            <input type="hidden" id="rev-rating-input" name="rating" value="${initialRating}" />
            <div class="form-group">
              <label>Your Rating</label>
              <div class="star-picker" role="radiogroup" aria-label="Star rating">
                ${[1, 2, 3, 4, 5]
                  .map(
                    (n) =>
                      `<button type="button" class="star-pick-btn ${n <= initialRating ? 'filled' : ''}" data-pick-star="${n}" aria-label="${n} star${n > 1 ? 's' : ''}">★</button>`
                  )
                  .join('')}
                <span id="rev-rating-label" class="muted-small" style="margin-left:0.5rem;font-weight:700;">${initialRating} / 5</span>
              </div>
            </div>
            <div class="form-group">
              <label for="rev-comment">Your Experience</label>
              <textarea id="rev-comment" name="comment" required placeholder="Tell future Mati City visitors what stood out...">${existingUserReview ? escapeHtml(existingUserReview.comment) : ''}</textarea>
            </div>
            <button type="submit" class="btn btn-primary">${existingUserReview ? 'Save Updated Review' : 'Publish Review'}</button>
          </form>
        </section>`;
    } else {
      writeBlockHtml = `
        <section class="alert-box alert-info">
          <strong>Verified Stay Required:</strong> ${escapeHtml(reviewData.eligibilityReason || 'Complete a confirmed reservation at this accommodation to unlock review submission.')}
        </section>`;
    }
  }

  const reviewsListHtml = reviews.length
    ? reviews
        .map(
          (r) => `
      <article class="feed-item">
        <div class="section-header" style="margin-bottom:0.3rem;">
          <div>
            <strong>${escapeHtml(r.reviewer_name)}</strong>
            ${r.reservation_id ? '<span class="badge badge-Confirmed" style="margin-left:0.4rem;">Verified Completed Stay</span>' : ''}
          </div>
          <span class="star-rating">${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)} (${r.rating}/5)</span>
        </div>
        <p style="margin:0.35rem 0 0.55rem;color:var(--ink-soft);">${escapeHtml(r.comment)}</p>
        <div class="section-header" style="margin-bottom:0;">
          <span class="muted-small">Posted ${formatDate(r.updated_at || r.created_at)}</span>
          ${
            user && user.id !== r.user_id
              ? `<button type="button" class="btn btn-outline btn-sm" data-action="report-review" data-id="${r.id}">Report</button>`
              : ''
          }
        </div>
      </article>`
        )
        .join('')
    : '<div class="empty-state">No visitor reviews published for this place yet.</div>';

  const adminModerationHtml = isAdmin
    ? `
    <section class="surface-purple">
      <div class="section-header">
        <div>
          <h2 class="section-title">Flagged Review Moderation Queue</h2>
          <p class="muted-small">Inspect user-reported reviews and hide inappropriate entries with full audit logging.</p>
        </div>
        <span class="role-tag">Administrator</span>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Place</th><th>Reviewer</th><th>Comment</th><th>Report Reason</th><th>Status</th><th>Decision</th></tr></thead>
          <tbody>
            ${
              (adminReports || []).length
                ? adminReports
                    .map(
                      (rep) => `
                  <tr>
                    <td><strong>${escapeHtml(rep.place_name || 'Place')}</strong></td>
                    <td>${escapeHtml(rep.author_name)}<br><span class="star-rating">${rep.rating} ★</span></td>
                    <td>${escapeHtml(rep.comment)}</td>
                    <td>${escapeHtml(rep.reason)}<br><span class="muted-small">Reported by ${escapeHtml(rep.reporter_name)}</span></td>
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
                : '<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:1.25rem;">No reported reviews awaiting moderation.</td></tr>'
            }
          </tbody>
        </table>
      </div>
    </section>`
    : '';

  return `
    <div class="page-banner">
      <div>
        <h1>Visitor Reviews &amp; Ratings</h1>
        <p>Authentic ratings from travelers exploring Mati City destinations and verified completed stays.</p>
      </div>
    </div>

    <div class="grid-map" style="margin-bottom:1.35rem;">
      <section class="surface" style="margin-bottom:0;">
        <div class="filter-bar" style="margin-bottom:1rem;">
          <select id="rev-place-type" aria-label="Category of place" style="width:auto;">
            <option value="destination" ${selectedPlaceType === 'destination' ? 'selected' : ''}>Tourist Destinations</option>
            <option value="property" ${selectedPlaceType === 'property' ? 'selected' : ''}>Approved Accommodations</option>
          </select>
          <select id="rev-place-id" aria-label="Select place" style="flex:1;min-width:220px;">
            ${
              selectedPlaceType === 'property'
                ? properties.map((p) => `<option value="${p.id}" ${currentPlace && p.id === currentPlace.id ? 'selected' : ''}>${escapeHtml(p.name)} (${escapeHtml(p.barangay)})</option>`).join('')
                : destinations.map((d) => `<option value="${d.id}" ${currentPlace && d.id === currentPlace.id ? 'selected' : ''}>${escapeHtml(d.name)} (${escapeHtml(d.barangay)})</option>`).join('')
            }
          </select>
        </div>
        ${
          currentPlace
            ? `<div style="display:flex;gap:1.1rem;align-items:center;flex-wrap:wrap;">
                <img src="${escapeHtml(currentPlace.image_url)}" alt="${escapeHtml(currentPlace.name)}" style="width:170px;height:110px;object-fit:cover;border-radius:10px;border:1px solid var(--border);" />
                <div style="flex:1;">
                  <span class="badge ${selectedPlaceType === 'property' ? 'badge-purple' : 'badge-teal'}" style="margin-bottom:0.35rem;">
                    ${selectedPlaceType === 'property' ? 'Verified Accommodation' : escapeHtml(currentPlace.category_name)}
                  </span>
                  <h2 style="margin:0;color:var(--navy);font-size:1.25rem;">${escapeHtml(currentPlace.name)}</h2>
                  <div class="muted-small">${escapeHtml(currentPlace.barangay)}, Mati City</div>
                  <p class="muted-small" style="margin-top:0.35rem;">${escapeHtml((currentPlace.short_description || currentPlace.description || '').slice(0, 155))}</p>
                </div>
               </div>`
            : ''
        }
      </section>

      <aside class="surface-navy" style="margin-bottom:0;padding:1.4rem;">
        <div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:0.75rem;">
          <div>
            <div style="font-size:2.1rem;font-weight:800;line-height:1;">
              ${reviewData.averageRating !== null ? reviewData.averageRating.toFixed(1) : '—'}
              <span style="font-size:0.95rem;font-weight:500;color:#BAE6FD;">/ 5.0</span>
            </div>
            <div style="margin-top:0.25rem;">${formatStars(reviewData.averageRating, totalCount)}</div>
          </div>
          <span class="badge badge-teal">${totalCount} review${totalCount === 1 ? '' : 's'}</span>
        </div>
        ${breakdownHtml}
      </aside>
    </div>

    ${writeBlockHtml}

    <section class="surface">
      <h2 class="section-title" style="margin-bottom:0.9rem;">Published Visitor Feedback (${reviews.length})</h2>
      <div class="list-stack">${reviewsListHtml}</div>
    </section>

    ${adminModerationHtml}
  `;
}
