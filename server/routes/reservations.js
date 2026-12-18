const express = require('express');
const { queryAll, queryOne, runSql } = require('../config/db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { createNotification } = require('../services/notificationService');
const { runScheduledJobs } = require('../services/schedulerService');

const router = express.Router();

function computeNights(checkIn, checkOut) {
  const d1 = new Date(`${checkIn}T00:00:00Z`);
  const d2 = new Date(`${checkOut}T00:00:00Z`);
  return Math.round((d2 - d1) / (1000 * 60 * 60 * 24));
}

async function checkRoomAvailability(roomId, checkIn, checkOut) {
  const room = await queryOne(
    `SELECT rm.*, p.name AS property_name, p.approval_status, p.owner_id, p.policy
     FROM rooms rm
     JOIN properties p ON p.id = rm.property_id
     WHERE rm.id = ?`,
    [roomId]
  );
  if (!room || room.status !== 'active' || room.approval_status !== 'Approved') {
    return { error: 'Room or property is not available for public reservation.' };
  }

  const nights = computeNights(checkIn, checkOut);
  if (!Number.isFinite(nights) || nights <= 0) {
    return { error: 'Check-out date must be after check-in date.' };
  }

  const heldRow = await queryOne(
    `SELECT COALESCE(SUM(units), 0) AS held_units
     FROM reservations
     WHERE room_id = ?
       AND status IN ('Pending', 'Confirmed')
       AND check_in < ?
       AND check_out > ?`,
    [roomId, checkOut, checkIn]
  );

  const blockedRow = await queryOne(
    `SELECT COALESCE(SUM(units_blocked), 0) AS blocked_units
     FROM room_blocks
     WHERE room_id = ?
       AND start_date < ?
       AND end_date > ?`,
    [roomId, checkOut, checkIn]
  );

  const unavailableUnits = (heldRow ? Number(heldRow.held_units) : 0) + (blockedRow ? Number(blockedRow.blocked_units) : 0);
  const availableUnits = Math.max(0, Number(room.quantity) - unavailableUnits);

  return { room, nights, availableUnits };
}

// GET /api/reservations/availability (FR5.2)
router.get('/availability', async (req, res) => {
  try {
    await runScheduledJobs();
    const { room_id, check_in, check_out, units = 1 } = req.query;
    if (!room_id || !check_in || !check_out) {
      return res.status(400).json({ error: 'room_id, check_in, and check_out are required.' });
    }
    const check = await checkRoomAvailability(Number(room_id), check_in, check_out);
    if (check.error) return res.status(400).json({ error: check.error });

    const reqUnits = Math.max(1, Number(units) || 1);
    const total = Number(check.room.price_per_night) * check.nights * reqUnits;

    return res.json({
      available: check.availableUnits >= reqUnits,
      availableUnits: check.availableUnits,
      totalUnits: check.room.quantity,
      nights: check.nights,
      pricePerNight: check.room.price_per_night,
      estimatedTotal: total,
      maxGuests: check.room.capacity * reqUnits,
      policy: check.room.policy
    });
  } catch (err) {
    console.error('Availability error:', err);
    return res.status(500).json({ error: 'Could not check availability.' });
  }
});

// POST /api/reservations (FR5.1 – FR5.8, FR9.2, FR10.1)
router.post('/', requireAuth, requireRole('tourist'), async (req, res) => {
  try {
    await runScheduledJobs();

    if (!req.user.email_verified_at) {
      return res.status(403).json({
        error: 'Please verify your email address in Profile & Account Settings before submitting a reservation (FR9.2).'
      });
    }

    const { room_id, check_in, check_out, guests = 1, units = 1, notes = '' } = req.body || {};
    if (!room_id || !check_in || !check_out) {
      return res.status(400).json({ error: 'Room, check-in date, and check-out date are required.' });
    }

    const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date());
    if (check_in < todayStr) {
      return res.status(400).json({ error: 'Check-in date cannot be in the past.' });
    }

    const check = await checkRoomAvailability(Number(room_id), check_in, check_out);
    if (check.error) return res.status(400).json({ error: check.error });

    const reqUnits = Number(units) || 1;
    const reqGuests = Number(guests) || 1;
    if (reqUnits < 1 || reqGuests < 1) {
      return res.status(400).json({ error: 'Guests and units must be at least 1.' });
    }
    if (reqGuests > check.room.capacity * reqUnits) {
      return res.status(400).json({
        error: `Maximum capacity for ${reqUnits} unit(s) of ${check.room.name} is ${check.room.capacity * reqUnits} guest(s).`
      });
    }
    if (check.availableUnits < reqUnits) {
      return res.status(409).json({
        error: `Double-booking prevented: only ${check.availableUnits} unit(s) left for these dates. Please choose another room or dates.`
      });
    }

    const total = Number(check.room.price_per_night) * check.nights * reqUnits;
    const year = new Date().getFullYear();
    const randomPart = String(Math.floor(1000 + Math.random() * 9000));
    const referenceNo = `ME-${year}-${randomPart}`;
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    const result = await runSql(
      `INSERT INTO reservations (reference_no, user_id, room_id, check_in, check_out, guests, units, total, status, notes, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?, ?)`,
      [referenceNo, req.user.id, Number(room_id), check_in, check_out, reqGuests, reqUnits, total, notes.trim(), expiresAt]
    );

    await createNotification({
      userId: check.room.owner_id,
      type: 'reservation',
      message: `New Pending reservation #${referenceNo} from ${req.user.name} for ${check.room.property_name} (${check.room.name}, ${check_in} to ${check_out}). Please respond within 24 hours.`,
      link: '#owner',
      emailSubject: `New Reservation Request #${referenceNo}`
    });

    const reservation = await queryOne('SELECT * FROM reservations WHERE id = ?', [result.lastInsertRowid]);
    return res.status(201).json({
      message: `Reservation #${referenceNo} submitted! Room is held for 24 hours pending owner confirmation.`,
      reservation
    });
  } catch (err) {
    console.error('Create reservation error:', err);
    return res.status(500).json({ error: 'Could not submit reservation request.' });
  }
});

// GET /api/reservations/mine (Tourist view)
router.get('/mine', requireAuth, requireRole('tourist'), async (req, res) => {
  try {
    await runScheduledJobs();
    const reservations = await queryAll(
      `SELECT res.*, rm.name AS room_name, rm.price_per_night,
              p.id AS property_id, p.name AS property_name, p.barangay, p.policy, p.contact AS property_contact
       FROM reservations res
       JOIN rooms rm ON rm.id = res.room_id
       JOIN properties p ON p.id = rm.property_id
       WHERE res.user_id = ?
       ORDER BY res.created_at DESC`,
      [req.user.id]
    );
    return res.json({ reservations });
  } catch (err) {
    console.error('My reservations error:', err);
    return res.status(500).json({ error: 'Could not load reservations.' });
  }
});

// GET /api/reservations/owner-queue (Owner view)
router.get('/owner-queue', requireAuth, requireRole('owner'), async (req, res) => {
  try {
    await runScheduledJobs();
    const reservations = await queryAll(
      `SELECT res.*, rm.name AS room_name, p.name AS property_name,
              u.name AS tourist_name, u.email AS tourist_email, u.mobile AS tourist_mobile
       FROM reservations res
       JOIN rooms rm ON rm.id = res.room_id
       JOIN properties p ON p.id = rm.property_id
       JOIN users u ON u.id = res.user_id
       WHERE p.owner_id = ?
       ORDER BY CASE WHEN res.status = 'Pending' THEN 0 WHEN res.status = 'Confirmed' THEN 1 ELSE 2 END, res.created_at DESC`,
      [req.user.id]
    );
    return res.json({ reservations });
  } catch (err) {
    console.error('Owner queue error:', err);
    return res.status(500).json({ error: 'Could not load owner reservation queue.' });
  }
});

// PATCH /api/reservations/:id/cancel (Tourist cancels)
router.patch('/:id/cancel', requireAuth, requireRole('tourist'), async (req, res) => {
  try {
    const resId = Number(req.params.id);
    const existing = await queryOne(
      `SELECT res.*, p.owner_id, p.name AS property_name
       FROM reservations res
       JOIN rooms rm ON rm.id = res.room_id
       JOIN properties p ON p.id = rm.property_id
       WHERE res.id = ?`,
      [resId]
    );
    if (!existing) return res.status(404).json({ error: 'Reservation not found.' });
    if (existing.user_id !== req.user.id) return res.status(403).json({ error: 'You may only cancel your own reservations.' });
    if (!['Pending', 'Confirmed'].includes(existing.status)) {
      return res.status(400).json({ error: `Cannot cancel a reservation with status ${existing.status}.` });
    }

    await runSql("UPDATE reservations SET status = 'Cancelled', updated_at = CURRENT_TIMESTAMP WHERE id = ?", [resId]);

    await createNotification({
      userId: existing.owner_id,
      type: 'reservation',
      message: `Reservation #${existing.reference_no} for ${existing.property_name} was cancelled by ${req.user.name}.`,
      link: '#owner',
      emailSubject: `Reservation #${existing.reference_no} Cancelled`
    });

    return res.json({ message: `Reservation #${existing.reference_no} has been cancelled.` });
  } catch (err) {
    console.error('Cancel reservation error:', err);
    return res.status(500).json({ error: 'Could not cancel reservation.' });
  }
});

// PATCH /api/reservations/:id/decision (Owner confirms, declines, or completes)
router.patch('/:id/decision', requireAuth, requireRole('owner'), async (req, res) => {
  try {
    await runScheduledJobs();
    const resId = Number(req.params.id);
    const { status } = req.body || {};
    if (!['Confirmed', 'Declined', 'Completed'].includes(status)) {
      return res.status(400).json({ error: 'Owner decision must be Confirmed, Declined, or Completed.' });
    }

    const existing = await queryOne(
      `SELECT res.*, p.owner_id, p.name AS property_name, rm.name AS room_name
       FROM reservations res
       JOIN rooms rm ON rm.id = res.room_id
       JOIN properties p ON p.id = rm.property_id
       WHERE res.id = ?`,
      [resId]
    );
    if (!existing) return res.status(404).json({ error: 'Reservation not found.' });
    if (existing.owner_id !== req.user.id) {
      return res.status(403).json({ error: 'Access denied. You do not own this property.' });
    }

    if ((status === 'Confirmed' || status === 'Declined') && existing.status !== 'Pending') {
      return res.status(400).json({ error: `Only Pending requests can be Confirmed or Declined (current: ${existing.status}).` });
    }
    if (status === 'Completed' && existing.status !== 'Confirmed') {
      return res.status(400).json({ error: 'Only Confirmed stays can be marked as Completed.' });
    }

    await runSql('UPDATE reservations SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [status, resId]);

    const msgMap = {
      Confirmed: `Reservation #${existing.reference_no} Confirmed — ${existing.property_name} (${existing.room_name}). Pay directly at property upon arrival.`,
      Declined: `Reservation #${existing.reference_no} Declined — ${existing.property_name} could not accommodate your dates.`,
      Completed: `Thank you for staying at ${existing.property_name}! Your stay (#${existing.reference_no}) is marked Completed — you can now leave a verified review.`
    };

    await createNotification({
      userId: existing.user_id,
      type: 'reservation',
      message: msgMap[status],
      link: status === 'Completed' ? '#reviews' : '#reservations',
      emailSubject: `Reservation #${existing.reference_no} ${status}`
    });

    return res.json({ message: `Reservation #${existing.reference_no} marked as ${status}.` });
  } catch (err) {
    console.error('Owner decision error:', err);
    return res.status(500).json({ error: 'Could not update reservation status.' });
  }
});

module.exports = router;
