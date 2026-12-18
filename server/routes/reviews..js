const express = require('express');
const { queryAll, queryOne, runSql } = require('../config/db');
const { attachUserIfPresent, requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

// GET /api/reviews (FR7.5 + eligibility check)
router.get('/', attachUserIfPresent, async (req, res) => {
  try {
    const { destination_id, property_id } = req.query;
    let where = "r.status = 'published'";
    const params = [];

    if (destination_id) {
      where += ' AND r.destination_id = ?';
      params.push(Number(destination_id));
    } else if (property_id) {
      where += ' AND r.property_id = ?';
      params.push(Number(property_id));
    }

    const reviews = await queryAll(
      `SELECT r.id, r.user_id, r.destination_id, r.property_id, r.reservation_id,
              r.rating, r.comment, r.created_at, r.updated_at,
              u.name AS reviewer_name,
              d.name AS destination_name,
              p.name AS property_name
       FROM reviews r
       JOIN users u ON u.id = r.user_id
       LEFT JOIN destinations d ON d.id = r.destination_id
       LEFT JOIN properties p ON p.id = r.property_id
       WHERE ${where}
       ORDER BY r.updated_at DESC, r.id DESC`,
      params
    );

    const count = reviews.length;
    const averageRating = count > 0
      ? Number((reviews.reduce((sum, r) => sum + Number(r.rating), 0) / count).toFixed(1))
      : null;

    const breakdown = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    for (const r of reviews) {
      if (breakdown[r.rating] !== undefined) breakdown[r.rating] += 1;
    }

    let canReview = false;
    let eligibilityReason = 'Sign in as a Tourist to share a visitor review.';
    if (req.user) {
      if (req.user.role !== 'tourist') {
        eligibilityReason = 'Only Tourist accounts can post visitor reviews.';
      } else if (destination_id) {
        canReview = true;
        eligibilityReason = '';
      } else if (property_id) {
        const completedStay = await queryOne(
          `SELECT res.id
           FROM reservations res
           JOIN rooms rm ON rm.id = res.room_id
           WHERE res.user_id = ? AND rm.property_id = ? AND res.status = 'Completed'
           LIMIT 1`,
          [req.user.id, Number(property_id)]
        );
        if (completedStay) {
          canReview = true;
          eligibilityReason = '';
        } else {
          canReview = false;
          eligibilityReason = 'Verified Stay Required: Accommodation reviews are unlocked after you complete a confirmed reservation at this property.';
        }
      }
    }

    return res.json({ reviews, count, averageRating, breakdown, canReview, eligibilityReason });
  } catch (err) {
    console.error('GET reviews error:', err);
    return res.status(500).json({ error: 'Could not load reviews.' });
  }
});

// POST /api/reviews (FR7.1 – FR7.3)
router.post('/', requireAuth, requireRole('tourist'), async (req, res) => {
  try {
    const { destination_id = null, property_id = null, rating, comment } = req.body || {};

    if ((!destination_id && !property_id) || (destination_id && property_id)) {
      return res.status(400).json({ error: 'Specify either a destination or an accommodation to review.' });
    }
    const numRating = Number(rating);
    if (!Number.isInteger(numRating) || numRating < 1 || numRating > 5) {
      return res.status(400).json({ error: 'Rating must be an integer between 1 and 5 stars.' });
    }
    if (!comment || comment.trim().length < 5) {
      return res.status(400).json({ error: 'Please write a review comment of at least 5 characters.' });
    }

    let verifiedReservationId = null;

    if (property_id) {
      const completedStay = await queryOne(
        `SELECT res.id
         FROM reservations res
         JOIN rooms rm ON rm.id = res.room_id
         WHERE res.user_id = ? AND rm.property_id = ? AND res.status = 'Completed'
         ORDER BY res.check_out DESC
         LIMIT 1`,
        [req.user.id, Number(property_id)]
      );
      if (!completedStay) {
        return res.status(403).json({
          error: 'Accommodation reviews require a Completed reservation at this property (FR7.2).'
        });
      }
      verifiedReservationId = completedStay.id;
    }

    const existing = destination_id
      ? await queryOne('SELECT id FROM reviews WHERE user_id = ? AND destination_id = ?', [req.user.id, Number(destination_id)])
      : await queryOne('SELECT id FROM reviews WHERE user_id = ? AND property_id = ?', [req.user.id, Number(property_id)]);

    if (existing) {
      await runSql(
        `UPDATE reviews SET rating = ?, comment = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
        [numRating, comment.trim(), existing.id]
      );
      return res.json({ message: 'Your review has been updated.', reviewId: existing.id });
    }

    const result = await runSql(
      `INSERT INTO reviews (user_id, destination_id, property_id, reservation_id, rating, comment, status)
       VALUES (?, ?, ?, ?, ?, ?, 'published')`,
      [
        req.user.id,
        destination_id ? Number(destination_id) : null,
        property_id ? Number(property_id) : null,
        verifiedReservationId,
        numRating,
        comment.trim()
      ]
    );

    return res.status(201).json({ message: 'Thank you! Your review has been published.', reviewId: result.lastInsertRowid });
  } catch (err) {
    console.error('Submit review error:', err);
    return res.status(500).json({ error: 'Could not save review.' });
  }
});

// POST /api/reviews/:id/report (FR7.4)
router.post('/:id/report', requireAuth, async (req, res) => {
  try {
    const reviewId = Number(req.params.id);
    const { reason } = req.body || {};
    if (!reason || reason.trim().length < 5) {
      return res.status(400).json({ error: 'Please provide a brief reason for reporting this review.' });
    }
    const review = await queryOne('SELECT id, user_id FROM reviews WHERE id = ?', [reviewId]);
    if (!review) return res.status(404).json({ error: 'Review not found.' });
    if (review.user_id === req.user.id) {
      return res.status(400).json({ error: 'You cannot report your own review.' });
    }

    await runSql(
      `INSERT INTO review_reports (review_id, user_id, reason, status) VALUES (?, ?, ?, 'open')`,
      [reviewId, req.user.id, reason.trim()]
    );
    return res.status(201).json({ message: 'Review reported to Mati City Tourism moderators.' });
  } catch (err) {
    console.error('Report review error:', err);
    return res.status(500).json({ error: 'Could not submit report.' });
  }
});

module.exports = router;
