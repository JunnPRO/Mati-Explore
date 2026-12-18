const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { queryOne, runSql, logActivity } = require('../config/db');
const { signToken, requireAuth } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimiter');
const { sendEmail } = require('../services/emailService');

const router = express.Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PH_MOBILE_RE = /^(09|\+639)\d{9}$/;

// POST /api/auth/register (FR9.1, FR9.5)
router.post('/register', authLimiter, async (req, res) => {
  try {
    const { name, email, mobile, password, role = 'tourist', privacyConsent } = req.body || {};

    if (!name || name.trim().length < 2) {
      return res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    }
    if (!email || !EMAIL_RE.test(email.trim())) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }
    const cleanMobile = String(mobile || '').replace(/[\s-]/g, '');
    if (!PH_MOBILE_RE.test(cleanMobile)) {
      return res.status(400).json({ error: 'Enter a valid Philippine mobile number (e.g., 09171234567 or +639171234567).' });
    }
    if (!password || password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    }
    if (!['tourist', 'owner'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role selection. Choose Tourist or Accommodation Owner.' });
    }
    if (!privacyConsent) {
      return res.status(400).json({ error: 'You must agree to the MatiExplore Data Privacy Notice (RA 10173).' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await queryOne('SELECT id FROM users WHERE email = ?', [normalizedEmail]);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email address already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const verificationToken = crypto.randomBytes(4).toString('hex').toUpperCase();
    const consentedAt = new Date().toISOString();

    const result = await runSql(
      `INSERT INTO users (name, email, mobile, password_hash, role, status, verification_token, consented_at)
       VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`,
      [name.trim(), normalizedEmail, cleanMobile, passwordHash, role, verificationToken, consentedAt]
    );

    const newUser = await queryOne(
      'SELECT id, name, email, mobile, role, status, email_verified_at, consented_at, created_at FROM users WHERE id = ?',
      [result.lastInsertRowid]
    );

    const mailRes = await sendEmail({
      to: newUser.email,
      subject: '[MatiExplore] Verify Your Email Address',
      text: `Welcome to MatiExplore, ${newUser.name}! Your email verification code is: ${verificationToken}. Enter this code in your Profile page before submitting your first reservation.`
    });

    const token = signToken(newUser);
    return res.status(201).json({
      message: mailRes.delivered
        ? 'Account created! Please check your email inbox for your 8-character verification code.'
        : 'Account created! A verification code has been generated (configure Brevo API in environment variables for live inbox delivery).',
      token,
      user: newUser
    });
  } catch (err) {
    console.error('Register error:', err);
    return res.status(500).json({ error: 'Registration failed. Please try again.' });
  }
});

// POST /api/auth/login (FR9.3)
router.post('/login', authLimiter, async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }
    const user = await queryOne('SELECT * FROM users WHERE email = ?', [email.trim().toLowerCase()]);
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    if (user.status === 'suspended') {
      return res.status(403).json({ error: 'This account is currently suspended. Contact Mati City Tourism Office.' });
    }
    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = signToken(user);
    const safeUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      mobile: user.mobile,
      role: user.role,
      status: user.status,
      email_verified_at: user.email_verified_at,
      consented_at: user.consented_at,
      created_at: user.created_at
    };
    return res.json({ message: 'Welcome back to MatiExplore.', token, user: safeUser });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Login failed. Please try again.' });
  }
});

// GET /api/auth/me
router.get('/me', requireAuth, (req, res) => {
  return res.json({ user: req.user });
});

// POST /api/auth/resend-verification (FR9.2)
router.post('/resend-verification', requireAuth, authLimiter, async (req, res) => {
  try {
    const record = await queryOne('SELECT id, name, email, email_verified_at FROM users WHERE id = ?', [req.user.id]);
    if (!record) return res.status(404).json({ error: 'User not found.' });
    if (record.email_verified_at) {
      return res.json({ message: 'Your email address is already verified.' });
    }

    const verificationToken = crypto.randomBytes(4).toString('hex').toUpperCase();
    await runSql('UPDATE users SET verification_token = ? WHERE id = ?', [verificationToken, req.user.id]);

    const mailRes = await sendEmail({
      to: record.email,
      subject: '[MatiExplore] Email Verification Code',
      text: `Hello ${record.name}, your new MatiExplore email verification code is: ${verificationToken}.`
    });

    return res.json({
      message: mailRes.delivered
        ? 'A new verification code has been sent to your email inbox.'
        : 'A new verification code was logged to the server console.'
    });
  } catch (err) {
    console.error('Resend verification error:', err);
    return res.status(500).json({ error: 'Could not resend verification code.' });
  }
});

// POST /api/auth/verify-email (FR9.2)
router.post('/verify-email', requireAuth, async (req, res) => {
  try {
    const { verificationToken } = req.body || {};
    const record = await queryOne('SELECT id, email_verified_at, verification_token FROM users WHERE id = ?', [req.user.id]);
    if (!record) return res.status(404).json({ error: 'User not found.' });
    if (record.email_verified_at) {
      return res.json({ message: 'Email is already verified.', email_verified_at: record.email_verified_at });
    }
    if (!verificationToken || !record.verification_token || verificationToken.trim().toUpperCase() !== record.verification_token.toUpperCase()) {
      return res.status(400).json({ error: 'Invalid verification code. Check your email or click Resend Code.' });
    }

    const verifiedAt = new Date().toISOString();
    await runSql('UPDATE users SET email_verified_at = ?, verification_token = NULL WHERE id = ?', [verifiedAt, req.user.id]);
    return res.json({ message: 'Email verified successfully! You may now submit reservations.', email_verified_at: verifiedAt });
  } catch (err) {
    console.error('Verify email error:', err);
    return res.status(500).json({ error: 'Verification failed.' });
  }
});

// POST /api/auth/forgot-password (FR9.3)
router.post('/forgot-password', authLimiter, async (req, res) => {
  try {
    const { email } = req.body || {};
    if (!email || !EMAIL_RE.test(email.trim())) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    const user = await queryOne('SELECT id, email, name FROM users WHERE email = ?', [email.trim().toLowerCase()]);
    if (!user) {
      return res.json({ message: 'If an account matches that email, a password reset code has been sent.' });
    }
    const resetToken = crypto.randomBytes(4).toString('hex').toUpperCase();
    const expires = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    await runSql('UPDATE users SET reset_token = ?, reset_token_expires = ? WHERE id = ?', [resetToken, expires, user.id]);

    await sendEmail({
      to: user.email,
      subject: '[MatiExplore] Password Reset Code',
      text: `Hello ${user.name}, your password reset code is ${resetToken}. It expires in 30 minutes.`
    });

    return res.json({
      message: 'If an account matches that email, a password reset code has been sent to your inbox.'
    });
  } catch (err) {
    console.error('Forgot password error:', err);
    return res.status(500).json({ error: 'Could not process password recovery.' });
  }
});

// POST /api/auth/reset-password (FR9.3)
router.post('/reset-password', authLimiter, async (req, res) => {
  try {
    const { email, resetToken, newPassword } = req.body || {};
    if (!email || !resetToken || !newPassword || newPassword.length < 8) {
      return res.status(400).json({ error: 'Email, reset code, and a new password (min 8 chars) are required.' });
    }
    const user = await queryOne(
      'SELECT id, reset_token, reset_token_expires FROM users WHERE email = ?',
      [email.trim().toLowerCase()]
    );
    if (!user || !user.reset_token || user.reset_token !== resetToken.trim().toUpperCase()) {
      return res.status(400).json({ error: 'Invalid reset code or email.' });
    }
    if (new Date(user.reset_token_expires) < new Date()) {
      return res.status(400).json({ error: 'Reset code has expired. Please request a new one.' });
    }
    const newHash = await bcrypt.hash(newPassword, 10);
    await runSql(
      'UPDATE users SET password_hash = ?, reset_token = NULL, reset_token_expires = NULL WHERE id = ?',
      [newHash, user.id]
    );
    return res.json({ message: 'Password updated successfully. You may now sign in.' });
  } catch (err) {
    console.error('Reset password error:', err);
    return res.status(500).json({ error: 'Could not reset password.' });
  }
});

// PUT /api/auth/profile (FR9.6)
router.put('/profile', requireAuth, async (req, res) => {
  try {
    const { name, mobile, newPassword } = req.body || {};
    if (!name || name.trim().length < 2) {
      return res.status(400).json({ error: 'Name must be at least 2 characters.' });
    }
    const cleanMobile = String(mobile || '').replace(/[\s-]/g, '');
    if (!PH_MOBILE_RE.test(cleanMobile)) {
      return res.status(400).json({ error: 'Enter a valid Philippine mobile number.' });
    }

    if (newPassword) {
      if (newPassword.length < 8) {
        return res.status(400).json({ error: 'New password must be at least 8 characters.' });
      }
      const hash = await bcrypt.hash(newPassword, 10);
      await runSql('UPDATE users SET name = ?, mobile = ?, password_hash = ? WHERE id = ?', [
        name.trim(),
        cleanMobile,
        hash,
        req.user.id
      ]);
    } else {
      await runSql('UPDATE users SET name = ?, mobile = ? WHERE id = ?', [name.trim(), cleanMobile, req.user.id]);
    }

    const updated = await queryOne(
      'SELECT id, name, email, mobile, role, status, email_verified_at, consented_at, created_at FROM users WHERE id = ?',
      [req.user.id]
    );
    return res.json({ message: 'Profile updated successfully.', user: updated });
  } catch (err) {
    console.error('Update profile error:', err);
    return res.status(500).json({ error: 'Could not update profile.' });
  }
});

// POST /api/auth/delete-request (FR9.6 — RA 10173 compliance)
router.post('/delete-request', requireAuth, async (req, res) => {
  try {
    const reason = String((req.body && req.body.reason) || 'User requested account deletion under RA 10173').slice(0, 300);
    await runSql("UPDATE users SET status = 'deletion_requested' WHERE id = ?", [req.user.id]);
    await logActivity(req.user.id, 'ACCOUNT_DELETION_REQUEST', 'user', req.user.id, reason);
    return res.json({
      message: 'Your account deletion request has been logged under RA 10173 and queued for Mati City Tourism Office review.'
    });
  } catch (err) {
    console.error('Delete request error:', err);
    return res.status(500).json({ error: 'Could not submit account deletion request.' });
  }
});

module.exports = router;
