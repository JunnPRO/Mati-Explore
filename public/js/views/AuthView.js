import { escapeHtml, formatDateTime } from '../utils/formatting.js';

export function renderAuthView({ user, authTab = 'login' }) {
  if (user) {
    return `
      <div class="page-banner">
        <div>
          <h1>Profile &amp; Account Settings</h1>
          <p>Manage your personal information, email verification status, password, and RA 10173 privacy rights.</p>
        </div>
        <div class="btn-group">
          <span class="badge ${user.role === 'tourist' ? 'badge-teal' : 'badge-purple'}">${escapeHtml(user.role.toUpperCase())}</span>
        </div>
      </div>

      ${
        !user.email_verified_at
          ? `<section class="alert-box alert-warning">
              <strong>Email Verification Pending</strong>
              <p class="muted-small" style="margin:0.25rem 0 0.7rem;">
                Enter the 8-character verification code sent to <strong>${escapeHtml(user.email)}</strong>, or wait for a Mati City Tourism Administrator to approve and verify your account before submitting your first reservation.
              </p>
              <form id="verify-email-form" class="filter-bar">
                <input type="text" name="verificationToken" placeholder="Enter verification code" required style="max-width:250px;" />
                <button type="submit" class="btn btn-primary btn-sm">Verify Email</button>
                <button type="button" class="btn btn-outline btn-sm" id="btn-resend-code">Resend Code</button>
              </form>
             </section>`
          : `<div class="alert-box alert-success">
              <strong>Verified Account:</strong> Email confirmed on ${formatDateTime(user.email_verified_at)} • Data Privacy Consent (RA 10173) recorded on ${formatDateTime(user.consented_at)}.
             </div>`
      }

      <section class="surface">
        <h2 class="section-title" style="margin-bottom:1rem;">Personal Information</h2>
        <form id="profile-form" class="form-grid">
          <div class="form-group">
            <label for="prof-name">Full Name</label>
            <input type="text" id="prof-name" name="name" value="${escapeHtml(user.name)}" required />
          </div>
          <div class="form-group">
            <label for="prof-email">Email Address</label>
            <input type="email" id="prof-email" value="${escapeHtml(user.email)}" disabled />
          </div>
          <div class="form-group">
            <label for="prof-mobile">Philippine Mobile Number</label>
            <input type="tel" id="prof-mobile" name="mobile" value="${escapeHtml(user.mobile)}" required />
          </div>
          <div class="form-group">
            <label for="prof-pw">New Password (leave blank to keep current)</label>
            <div class="pw-wrap">
              <input type="password" id="prof-pw" name="newPassword" minlength="8" placeholder="Minimum 8 characters" />
              <button type="button" class="pw-toggle" data-toggle-pw="prof-pw">Show</button>
            </div>
          </div>
          <div class="form-group full btn-group" style="margin-top:0.4rem;">
            <button type="submit" class="btn btn-primary">Save Changes</button>
            <button type="button" class="btn btn-outline" id="btn-request-deletion" style="border-color:var(--danger);color:var(--danger);">Request Account Deletion (RA 10173)</button>
          </div>
        </form>
      </section>`;
  }

  return `
    <div class="auth-shell">
      <div style="text-align:center;margin-bottom:1.25rem;">
        <h1 style="margin:0 0 0.3rem;font-size:1.75rem;color:var(--navy);letter-spacing:-0.025em;">
          ${authTab === 'login' ? 'Sign in to MatiExplore' : 'Create your MatiExplore account'}
        </h1>
        <p class="muted-small">
          ${authTab === 'login' ? 'Access your bookings, travel itineraries, or accommodation management workspace.' : 'Join MatiExplore as a Tourist or register as a Mati City Accommodation Owner.'}
        </p>
      </div>

      <section class="surface">
        <div class="auth-tabs" role="tablist">
          <button type="button" class="auth-tab-btn ${authTab === 'login' ? 'active' : ''}" data-auth-tab="login">Sign In</button>
          <button type="button" class="auth-tab-btn ${authTab === 'register' ? 'active' : ''}" data-auth-tab="register">Create Account</button>
        </div>

        ${
          authTab === 'login'
            ? `
          <form id="login-form">
            <div class="form-group">
              <label for="login-email">Email Address</label>
              <input type="email" id="login-email" name="email" autocomplete="email" required placeholder="name@example.com" />
            </div>
            <div class="form-group">
              <label for="login-password">Password</label>
              <div class="pw-wrap">
                <input type="password" id="login-password" name="password" autocomplete="current-password" required placeholder="Enter your password" />
                <button type="button" class="pw-toggle" data-toggle-pw="login-password">Show</button>
              </div>
            </div>
            <div class="section-header" style="margin-top:0.5rem;margin-bottom:0.85rem;">
              <button type="button" class="btn btn-outline btn-sm" id="toggle-forgot-btn">Forgot Password?</button>
              <button type="submit" class="btn btn-primary">Sign In →</button>
            </div>
          </form>

          <div id="forgot-password-box" class="hidden" style="border-top:1px solid var(--border);padding-top:1rem;margin-top:0.75rem;">
            <h3 style="margin:0 0 0.6rem 0;font-size:0.95rem;color:var(--navy);">Password Recovery</h3>
            <form id="forgot-form" class="filter-bar" style="margin-bottom:0.85rem;">
              <input type="email" name="email" placeholder="Registered email address" required style="flex:1;" />
              <button type="submit" class="btn btn-outline btn-sm">Send Reset Code</button>
            </form>
            <form id="reset-form">
              <div class="form-group"><input type="email" name="email" placeholder="Registered email" required /></div>
              <div class="form-group"><input type="text" name="resetToken" placeholder="Reset code from email" required /></div>
              <div class="form-group"><input type="password" name="newPassword" minlength="8" placeholder="New password (min. 8 characters)" required /></div>
              <button type="submit" class="btn btn-navy btn-sm">Reset Password</button>
            </form>
          </div>`
            : `
          <form id="register-form">
            <div class="form-group">
              <label for="reg-name">Full Name</label>
              <input type="text" id="reg-name" name="name" autocomplete="name" required placeholder="e.g., Juan Dela Cruz" />
            </div>
            <div class="form-group">
              <label for="reg-email">Email Address</label>
              <input type="email" id="reg-email" name="email" autocomplete="email" required placeholder="juan@example.com" />
            </div>
            <div class="form-group">
              <label for="reg-mobile">Philippine Mobile Number</label>
              <input type="tel" id="reg-mobile" name="mobile" required placeholder="09171234567" />
            </div>
            <div class="form-group">
              <label for="reg-password">Password (minimum 8 characters)</label>
              <div class="pw-wrap">
                <input type="password" id="reg-password" name="password" minlength="8" autocomplete="new-password" required placeholder="Create a strong password" />
                <button type="button" class="pw-toggle" data-toggle-pw="reg-password">Show</button>
              </div>
            </div>
            <div class="form-group">
              <label for="reg-role">Account Type</label>
              <select id="reg-role" name="role" required>
                <option value="tourist">Tourist — Reserve stays, build itineraries, post reviews</option>
                <option value="owner">Accommodation Owner — List property, rooms, and manage bookings</option>
              </select>
            </div>
            <div class="form-group">
              <label class="checkbox-row">
                <input type="checkbox" name="privacyConsent" required />
                <span>I agree to the <a href="#privacy" id="inline-privacy-link">MatiExplore Data Privacy Notice (Republic Act No. 10173)</a> and consent to processing only required booking details.</span>
              </label>
            </div>
            <button type="submit" class="btn btn-primary" style="width:100%;">Create Account →</button>
          </form>`
        }
      </section>
    </div>
  `;
}
