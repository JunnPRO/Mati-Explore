const express = require('express');
const { queryAll, queryOne } = require('../config/db');
const { attachUserIfPresent } = require('../middleware/auth');
const { runScheduledJobs } = require('../services/schedulerService');

const router = express.Router();

// GET /api/dashboard (FR1.1 – FR1.5)
router.get('/', attachUserIfPresent, async (req, res) => {
  try {
    await runScheduledJobs();

    const featuredDestinations = await queryAll(
      `SELECT d.*, c.name AS category_name,
              ROUND(CAST(AVG(CASE WHEN r.status = 'published' THEN r.rating END) AS NUMERIC), 1) AS avg_rating,
              COUNT(CASE WHEN r.status = 'published' THEN r.id END) AS review_count
       FROM destinations d
       JOIN categories c ON c.id = d.category_id
       LEFT JOIN reviews r ON r.destination_id = d.id
       WHERE d.status = 'published'
       GROUP BY d.id, c.name
       ORDER BY d.is_featured DESC, COALESCE(AVG(CASE WHEN r.status = 'published' THEN r.rating END), 0) DESC, d.name ASC`
    );

    const announcements = await queryAll(
      `SELECT a.id, a.title, a.body, a.publish_date, u.name AS posted_by
       FROM announcements a
       JOIN users u ON u.id = a.admin_id
       ORDER BY a.publish_date DESC, a.id DESC`
    );

    const categories = await queryAll("SELECT id, name FROM categories WHERE type = 'destination' ORDER BY name ASC");

    const payload = {
      featuredDestinations,
      announcements,
      categories,
      touristSummary: null,
      ownerSummary: null,
      adminSummary: null
    };

    if (req.user && req.user.role === 'tourist') {
      const reservations = await queryAll(
        `SELECT res.*, rm.name AS room_name, p.name AS property_name, p.barangay
         FROM reservations res
         JOIN rooms rm ON rm.id = res.room_id
         JOIN properties p ON p.id = rm.property_id
         WHERE res.user_id = ?
         ORDER BY res.created_at DESC
         LIMIT 5`,
        [req.user.id]
      );
      const itineraries = await queryAll(
        `SELECT i.*, COUNT(ii.id) AS stop_count, COALESCE(SUM(ii.estimated_cost), 0) AS estimated_total
         FROM itineraries i
         LEFT JOIN itinerary_items ii ON ii.itinerary_id = i.id
         WHERE i.user_id = ?
         GROUP BY i.id
         ORDER BY i.start_date ASC
         LIMIT 5`,
        [req.user.id]
      );
      payload.touristSummary = { reservations, itineraries };
    }

    if (req.user && req.user.role === 'owner') {
      const ownerReservations = await queryAll(
        `SELECT res.*, rm.name AS room_name, p.name AS property_name, u.name AS tourist_name
         FROM reservations res
         JOIN rooms rm ON rm.id = res.room_id
         JOIN properties p ON p.id = rm.property_id
         JOIN users u ON u.id = res.user_id
         WHERE p.owner_id = ? AND res.status IN ('Pending', 'Confirmed')
         ORDER BY CASE WHEN res.status = 'Pending' THEN 0 ELSE 1 END, res.check_in ASC
         LIMIT 8`,
        [req.user.id]
      );
      const myProperties = await queryAll(
        'SELECT id, name, approval_status FROM properties WHERE owner_id = ?',
        [req.user.id]
      );
      payload.ownerSummary = {
        pendingCount: ownerReservations.filter((r) => r.status === 'Pending').length,
        upcomingCount: ownerReservations.filter((r) => r.status === 'Confirmed').length,
        reservations: ownerReservations,
        properties: myProperties
      };
    }

    if (req.user && req.user.role === 'admin') {
      const [u, d, a, r, pr, pp, rep] = await Promise.all([
        queryOne('SELECT COUNT(*) AS c FROM users'),
        queryOne("SELECT COUNT(*) AS c FROM destinations WHERE status = 'published'"),
        queryOne("SELECT COUNT(*) AS c FROM properties WHERE approval_status = 'Approved'"),
        queryOne('SELECT COUNT(*) AS c FROM reservations'),
        queryOne("SELECT COUNT(*) AS c FROM reservations WHERE status = 'Pending'"),
        queryOne("SELECT COUNT(*) AS c FROM properties WHERE approval_status = 'Pending'"),
        queryOne("SELECT COUNT(*) AS c FROM review_reports WHERE status = 'open'")
      ]);
      payload.adminSummary = {
        totalUsers: u.c,
        totalDestinations: d.c,
        totalAccommodations: a.c,
        totalReservations: r.c,
        pendingReservations: pr.c,
        pendingProperties: pp.c,
        openReports: rep.c
      };
    }

    return res.json(payload);
  } catch (err) {
    console.error('Dashboard error:', err);
    return res.status(500).json({ error: 'Unable to load dashboard data.' });
  }
});

module.exports = router;
