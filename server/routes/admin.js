const express = require('express');
const { queryAll, queryOne, runSql, logActivity } = require('../config/db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { createNotification, broadcastAnnouncement } = require('../services/notificationService');

const router = express.Router();

// Protect ALL admin routes server-side (FR8.1–FR8.6, FR9.4)
router.use(requireAuth, requireRole('admin'));

// GET /api/admin/overview
router.get('/overview', async (_req, res) => {
  try {
    const [u, d, a, r, pr, pp, rep] = await Promise.all([
      queryOne('SELECT COUNT(*) AS c FROM users'),
      queryOne("SELECT COUNT(*) AS c FROM destinations WHERE status = 'published'"),
      queryOne("SELECT COUNT(*) AS c FROM properties WHERE approval_status = 'Approved'"),
      queryOne('SELECT COUNT(*) AS c FROM reservations'),
      queryOne("SELECT COUNT(*) AS c FROM reservations WHERE status = 'Pending'"),
      queryOne("SELECT COUNT(*) AS c FROM properties WHERE approval_status = 'Pending'"),
      queryOne("SELECT COUNT(*) AS c FROM review_reports WHERE status = 'open'")
    ]);
    return res.json({
      totalUsers: u.c,
      totalDestinations: d.c,
      totalAccommodations: a.c,
      totalReservations: r.c,
      pendingReservations: pr.c,
      pendingProperties: pp.c,
      openReports: rep.c
    });
  } catch (err) {
    console.error('Admin overview error:', err);
    return res.status(500).json({ error: 'Could not load overview.' });
  }
});

// GET /api/admin/users (FR8.1)
router.get('/users', async (_req, res) => {
  try {
    const users = await queryAll(
      'SELECT id, name, email, mobile, role, status, email_verified_at, consented_at, created_at FROM users ORDER BY created_at DESC'
    );
    return res.json({ users });
  } catch (err) {
    console.error('Admin users error:', err);
    return res.status(500).json({ error: 'Could not load users.' });
  }
});

// PATCH /api/admin/users/:id/verify (Admin direct account verification — alternative to email verification code)
router.patch('/users/:id/verify', async (req, res) => {
  try {
    const userId = Number(req.params.id);
    const target = await queryOne('SELECT id, name, email, email_verified_at FROM users WHERE id = ?', [userId]);
    if (!target) return res.status(404).json({ error: 'User not found.' });
    if (target.email_verified_at) {
      return res.json({ message: `${target.name} is already verified.` });
    }

    const verifiedAt = new Date().toISOString();
    await runSql('UPDATE users SET email_verified_at = ?, verification_token = NULL WHERE id = ?', [verifiedAt, userId]);
    await logActivity(req.user.id, 'VERIFY_USER', 'user', userId, `Admin verified account: ${target.name} (${target.email})`);

    await createNotification({
      userId: target.id,
      type: 'account',
      message: 'Account Verified — Your MatiExplore account has been approved and verified by the Mati City Tourism Office. You may now submit accommodation reservations.',
      link: '#reservations',
      emailSubject: 'Your MatiExplore Account Is Verified'
    });

    return res.json({ message: `${target.name} has been verified and notified.` });
  } catch (err) {
    console.error('Admin verify user error:', err);
    return res.status(500).json({ error: 'Could not verify user account.' });
  }
});

// PATCH /api/admin/users/:id/status (FR8.1)
router.patch('/users/:id/status', async (req, res) => {
  try {
    const userId = Number(req.params.id);
    const { status } = req.body || {};
    if (!['active', 'suspended'].includes(status)) {
      return res.status(400).json({ error: 'Status must be active or suspended.' });
    }
    if (userId === req.user.id) {
      return res.status(400).json({ error: 'You cannot suspend your own administrator account.' });
    }
    const target = await queryOne('SELECT id, name, email FROM users WHERE id = ?', [userId]);
    if (!target) return res.status(404).json({ error: 'User not found.' });

    await runSql('UPDATE users SET status = ? WHERE id = ?', [status, userId]);
    await logActivity(req.user.id, status === 'suspended' ? 'SUSPEND_USER' : 'ACTIVATE_USER', 'user', userId, `${target.name} (${target.email})`);
    return res.json({ message: `User ${target.name} set to ${status}.` });
  } catch (err) {
    console.error('Admin user status error:', err);
    return res.status(500).json({ error: 'Could not update user status.' });
  }
});

// GET /api/admin/properties (FR8.2)
router.get('/properties', async (_req, res) => {
  try {
    const properties = await queryAll(
      `SELECT p.id, p.owner_id, p.name, p.barangay, p.permit_file, p.approval_status, p.approval_remarks, p.created_at,
              u.name AS owner_name, u.email AS owner_email
       FROM properties p
       JOIN users u ON u.id = p.owner_id
       ORDER BY CASE WHEN p.approval_status = 'Pending' THEN 0 ELSE 1 END, p.created_at DESC`
    );
    return res.json({ properties });
  } catch (err) {
    console.error('Admin properties error:', err);
    return res.status(500).json({ error: 'Could not load properties.' });
  }
});

// PATCH /api/admin/properties/:id/approval (FR8.2, FR10.4)
router.patch('/properties/:id/approval', async (req, res) => {
  try {
    const propId = Number(req.params.id);
    const { decision, reason } = req.body || {};
    if (!['Approved', 'Rejected'].includes(decision)) {
      return res.status(400).json({ error: 'Decision must be Approved or Rejected.' });
    }
    if (!reason || reason.trim().length < 4) {
      return res.status(400).json({ error: 'Please provide an administrator reason/remarks for this decision (FR8.2).' });
    }

    const prop = await queryOne('SELECT id, owner_id, name FROM properties WHERE id = ?', [propId]);
    if (!prop) return res.status(404).json({ error: 'Property not found.' });

    await runSql('UPDATE properties SET approval_status = ?, approval_remarks = ? WHERE id = ?', [decision, reason.trim(), propId]);
    await logActivity(req.user.id, decision === 'Approved' ? 'APPROVE_PROPERTY' : 'REJECT_PROPERTY', 'property', propId, `${prop.name} — ${reason.trim()}`);

    await createNotification({
      userId: prop.owner_id,
      type: 'approval',
      message: `Property Approval — Your accommodation "${prop.name}" was ${decision}. Reason: ${reason.trim()}`,
      link: '#owner',
      emailSubject: `Property ${decision}: ${prop.name}`
    });

    return res.json({ message: `Property "${prop.name}" marked as ${decision}. Owner notified.` });
  } catch (err) {
    console.error('Property approval error:', err);
    return res.status(500).json({ error: 'Could not update approval status.' });
  }
});

// Categories (FR8.3)
router.get('/categories', async (_req, res) => {
  try {
    return res.json({ categories: await queryAll('SELECT * FROM categories ORDER BY name ASC') });
  } catch (err) {
    return res.status(500).json({ error: 'Could not load categories.' });
  }
});

router.post('/categories', async (req, res) => {
  try {
    const { name, type = 'destination' } = req.body || {};
    if (!name || name.trim().length < 2) return res.status(400).json({ error: 'Category name is required.' });
    const existing = await queryOne('SELECT id FROM categories WHERE LOWER(name) = ?', [name.trim().toLowerCase()]);
    if (existing) return res.status(409).json({ error: 'Category already exists.' });

    const r = await runSql('INSERT INTO categories (name, type) VALUES (?, ?)', [name.trim(), type]);
    await logActivity(req.user.id, 'ADD_CATEGORY', 'category', r.lastInsertRowid, name.trim());
    return res.status(201).json({ message: 'Category added.' });
  } catch (err) {
    return res.status(500).json({ error: 'Could not add category.' });
  }
});

router.delete('/categories/:id', async (req, res) => {
  try {
    const catId = Number(req.params.id);
    const inUse = await queryOne('SELECT COUNT(*) AS c FROM destinations WHERE category_id = ?', [catId]);
    if (inUse && Number(inUse.c) > 0) {
      return res.status(400).json({ error: 'Cannot delete a category currently assigned to destinations.' });
    }
    await runSql('DELETE FROM categories WHERE id = ?', [catId]);
    await logActivity(req.user.id, 'DELETE_CATEGORY', 'category', catId, 'Removed unused category');
    return res.json({ message: 'Category removed.' });
  } catch (err) {
    return res.status(500).json({ error: 'Could not delete category.' });
  }
});

// Announcements (FR8.3, FR10.5)
router.get('/announcements', async (_req, res) => {
  try {
    const announcements = await queryAll(
      `SELECT a.*, u.name AS posted_by FROM announcements a JOIN users u ON u.id = a.admin_id ORDER BY a.publish_date DESC`
    );
    return res.json({ announcements });
  } catch (err) {
    return res.status(500).json({ error: 'Could not load announcements.' });
  }
});

router.post('/announcements', async (req, res) => {
  try {
    const { title, body } = req.body || {};
    if (!title || !body) return res.status(400).json({ error: 'Announcement title and message body are required.' });

    const r = await runSql('INSERT INTO announcements (admin_id, title, body) VALUES (?, ?, ?)', [req.user.id, title.trim(), body.trim()]);
    await logActivity(req.user.id, 'PUBLISH_ANNOUNCEMENT', 'announcement', r.lastInsertRowid, title.trim());
    await broadcastAnnouncement(title.trim(), body.trim());
    return res.status(201).json({ message: 'Announcement published and broadcast in-app to users.' });
  } catch (err) {
    return res.status(500).json({ error: 'Could not publish announcement.' });
  }
});

router.delete('/announcements/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    await runSql('DELETE FROM announcements WHERE id = ?', [id]);
    await logActivity(req.user.id, 'DELETE_ANNOUNCEMENT', 'announcement', id, 'Removed announcement');
    return res.json({ message: 'Announcement removed.' });
  } catch (err) {
    return res.status(500).json({ error: 'Could not delete announcement.' });
  }
});

// Review Moderation (FR8.4)
router.get('/reports-queue', async (_req, res) => {
  try {
    const reports = await queryAll(
      `SELECT rr.id AS report_id, rr.reason, rr.status AS report_status, rr.created_at AS reported_at,
              reporter.name AS reporter_name,
              r.id AS review_id, r.rating, r.comment, r.status AS review_status,
              author.name AS author_name,
              COALESCE(d.name, p.name) AS place_name
       FROM review_reports rr
       JOIN users reporter ON reporter.id = rr.user_id
       JOIN reviews r ON r.id = rr.review_id
       JOIN users author ON author.id = r.user_id
       LEFT JOIN destinations d ON d.id = r.destination_id
       LEFT JOIN properties p ON p.id = r.property_id
       ORDER BY CASE WHEN rr.status = 'open' THEN 0 ELSE 1 END, rr.created_at DESC`
    );
    return res.json({ reports });
  } catch (err) {
    return res.status(500).json({ error: 'Could not load reported reviews.' });
  }
});

router.patch('/reviews/:id/moderate', async (req, res) => {
  try {
    const reviewId = Number(req.params.id);
    const { action } = req.body || {};
    if (!['hide', 'keep'].includes(action)) {
      return res.status(400).json({ error: 'Action must be hide or keep.' });
    }
    if (action === 'hide') {
      await runSql("UPDATE reviews SET status = 'hidden' WHERE id = ?", [reviewId]);
      await runSql("UPDATE review_reports SET status = 'reviewed' WHERE review_id = ?", [reviewId]);
      await logActivity(req.user.id, 'HIDE_REVIEW', 'review', reviewId, 'Hidden reported review');
      return res.json({ message: 'Review hidden from public display and excluded from average ratings.' });
    }
    await runSql("UPDATE reviews SET status = 'published' WHERE id = ?", [reviewId]);
    await runSql("UPDATE review_reports SET status = 'dismissed' WHERE review_id = ?", [reviewId]);
    await logActivity(req.user.id, 'KEEP_REVIEW', 'review', reviewId, 'Dismissed report and kept review');
    return res.json({ message: 'Report dismissed; review remains published.' });
  } catch (err) {
    return res.status(500).json({ error: 'Could not moderate review.' });
  }
});

// Date-range Reports & CSV Export (FR8.5 — Cross-compatible SQLite & PostgreSQL!)
async function buildReportData(startDate, endDate) {
  const s = startDate || '2025-01-01';
  const e = endDate || '2030-12-31';

  const reservationSummary = await queryAll(
    `SELECT status, COUNT(*) AS count, COALESCE(SUM(total), 0) AS total_php
     FROM reservations
     WHERE SUBSTR(CAST(created_at AS TEXT), 1, 10) >= ?
       AND SUBSTR(CAST(created_at AS TEXT), 1, 10) <= ?
     GROUP BY status`,
    [s, e]
  );

  const popularDestinations = await queryAll(
    `SELECT d.name, d.barangay, c.name AS category,
            ROUND(CAST(AVG(CASE WHEN r.status = 'published' THEN r.rating END) AS NUMERIC), 1) AS avg_rating,
            COUNT(CASE WHEN r.status = 'published' THEN r.id END) AS review_count,
            (SELECT COUNT(*) FROM itinerary_items ii WHERE ii.destination_id = d.id) AS itinerary_adds
     FROM destinations d
     JOIN categories c ON c.id = d.category_id
     LEFT JOIN reviews r ON r.destination_id = d.id
     WHERE d.status = 'published'
     GROUP BY d.id, c.name
     ORDER BY itinerary_adds DESC, COALESCE(AVG(CASE WHEN r.status = 'published' THEN r.rating END), 0) DESC`
  );

  const ratingTrends = await queryAll(
    `SELECT rating, COUNT(*) AS count
     FROM reviews
     WHERE status = 'published'
       AND SUBSTR(CAST(created_at AS TEXT), 1, 10) >= ?
       AND SUBSTR(CAST(created_at AS TEXT), 1, 10) <= ?
     GROUP BY rating
     ORDER BY rating DESC`,
    [s, e]
  );

  return { startDate: s, endDate: e, reservationSummary, popularDestinations, ratingTrends };
}

router.get('/analytics', async (req, res) => {
  try {
    const data = await buildReportData(req.query.start_date, req.query.end_date);
    return res.json(data);
  } catch (err) {
    console.error('Admin analytics error:', err);
    return res.status(500).json({ error: 'Could not generate analytics report.' });
  }
});

router.get('/analytics/csv', async (req, res) => {
  try {
    const data = await buildReportData(req.query.start_date, req.query.end_date);
    const lines = [
      `MatiExplore Tourism Report (${data.startDate} to ${data.endDate})`,
      '',
      'RESERVATION SUMMARY',
      'Status,Count,Total PHP',
      ...data.reservationSummary.map((r) => `${r.status},${r.count},${r.total_php}`),
      '',
      'POPULAR DESTINATIONS',
      'Destination,Barangay,Category,Avg Rating,Reviews,Itinerary Adds',
      ...data.popularDestinations.map(
        (d) => `"${d.name}","${d.barangay}","${d.category}",${d.avg_rating || 'N/A'},${d.review_count},${d.itinerary_adds}`
      )
    ];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="matiexplore-report-${data.startDate}-to-${data.endDate}.csv"`);
    return res.send(lines.join('\n'));
  } catch (err) {
    console.error('Admin CSV export error:', err);
    return res.status(500).json({ error: 'Could not export CSV report.' });
  }
});

// Activity Logs (FR8.6)
router.get('/activity-logs', async (_req, res) => {
  try {
    const logs = await queryAll(
      `SELECT al.*, u.name AS actor_name, u.role AS actor_role
       FROM activity_logs al
       JOIN users u ON u.id = al.user_id
       ORDER BY al.created_at DESC, al.id DESC
       LIMIT 100`
    );
    return res.json({ logs });
  } catch (err) {
    return res.status(500).json({ error: 'Could not load activity logs.' });
  }
});

module.exports = router;
