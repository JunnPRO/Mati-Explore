const express = require('express');
const { queryAll, queryOne, runSql } = require('../config/db');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

// GET /api/itineraries (FR6.1 – FR6.4)
router.get('/', requireAuth, requireRole('tourist'), async (req, res) => {
  try {
    const trips = await queryAll(
      'SELECT * FROM itineraries WHERE user_id = ? ORDER BY start_date ASC, id DESC',
      [req.user.id]
    );

    for (const trip of trips) {
      trip.items = await queryAll(
        `SELECT ii.*,
                d.name AS destination_name, d.barangay AS destination_barangay, d.latitude AS dest_lat, d.longitude AS dest_lng, d.entrance_fee,
                p.name AS property_name, p.barangay AS property_barangay, p.latitude AS prop_lat, p.longitude AS prop_lng
         FROM itinerary_items ii
         LEFT JOIN destinations d ON d.id = ii.destination_id
         LEFT JOIN properties p ON p.id = ii.property_id
         WHERE ii.itinerary_id = ?
         ORDER BY ii.day_no ASC, ii.sort_order ASC, ii.start_time ASC`,
        [trip.id]
      );
    }
    return res.json({ itineraries: trips });
  } catch (err) {
    console.error('GET itineraries error:', err);
    return res.status(500).json({ error: 'Could not load itineraries.' });
  }
});

// POST /api/itineraries (FR6.1)
router.post('/', requireAuth, requireRole('tourist'), async (req, res) => {
  try {
    const { title, start_date, end_date } = req.body || {};
    if (!title || !start_date || !end_date || end_date < start_date) {
      return res.status(400).json({ error: 'Trip title, start date, and valid end date are required.' });
    }
    const result = await runSql(
      'INSERT INTO itineraries (user_id, title, start_date, end_date) VALUES (?, ?, ?, ?)',
      [req.user.id, title.trim(), start_date, end_date]
    );
    return res.status(201).json({
      message: 'Trip created.',
      itinerary: await queryOne('SELECT * FROM itineraries WHERE id = ?', [result.lastInsertRowid])
    });
  } catch (err) {
    console.error('Create itinerary error:', err);
    return res.status(500).json({ error: 'Could not create trip.' });
  }
});

// DELETE /api/itineraries/:id
router.delete('/:id', requireAuth, requireRole('tourist'), async (req, res) => {
  try {
    const trip = await queryOne('SELECT * FROM itineraries WHERE id = ?', [Number(req.params.id)]);
    if (!trip) return res.status(404).json({ error: 'Trip not found.' });
    if (trip.user_id !== req.user.id) return res.status(403).json({ error: 'Access denied.' });

    await runSql('DELETE FROM itineraries WHERE id = ?', [trip.id]);
    return res.json({ message: 'Trip removed.' });
  } catch (err) {
    console.error('Delete itinerary error:', err);
    return res.status(500).json({ error: 'Could not remove trip.' });
  }
});

// POST /api/itineraries/:id/items (FR6.2)
router.post('/:id/items', requireAuth, requireRole('tourist'), async (req, res) => {
  try {
    const tripId = Number(req.params.id);
    const trip = await queryOne('SELECT * FROM itineraries WHERE id = ?', [tripId]);
    if (!trip) return res.status(404).json({ error: 'Trip not found.' });
    if (trip.user_id !== req.user.id) return res.status(403).json({ error: 'Access denied.' });

    const { destination_id = null, property_id = null, day_no = 1, start_time = '09:00', notes = '', estimated_cost } = req.body || {};
    if (!destination_id && !property_id) {
      return res.status(400).json({ error: 'Select a destination or approved accommodation to add.' });
    }

    let computedCost = Number(estimated_cost);
    if (Number.isNaN(computedCost)) {
      if (destination_id) {
        const d = await queryOne('SELECT entrance_fee FROM destinations WHERE id = ?', [Number(destination_id)]);
        computedCost = d ? d.entrance_fee : 0;
      } else if (property_id) {
        const rm = await queryOne("SELECT MIN(price_per_night) AS rate FROM rooms WHERE property_id = ? AND status = 'active'", [Number(property_id)]);
        computedCost = rm && rm.rate ? rm.rate : 0;
      } else {
        computedCost = 0;
      }
    }

    const maxOrder = await queryOne(
      'SELECT COALESCE(MAX(sort_order), 0) AS m FROM itinerary_items WHERE itinerary_id = ? AND day_no = ?',
      [tripId, Number(day_no)]
    );

    const result = await runSql(
      `INSERT INTO itinerary_items (itinerary_id, destination_id, property_id, day_no, start_time, sort_order, notes, estimated_cost)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        tripId,
        destination_id ? Number(destination_id) : null,
        property_id ? Number(property_id) : null,
        Number(day_no),
        start_time,
        (maxOrder ? Number(maxOrder.m) : 0) + 1,
        notes.trim(),
        computedCost
      ]
    );

    return res.status(201).json({
      message: 'Stop added to itinerary.',
      item: await queryOne('SELECT * FROM itinerary_items WHERE id = ?', [result.lastInsertRowid])
    });
  } catch (err) {
    console.error('Add itinerary item error:', err);
    return res.status(500).json({ error: 'Could not add stop.' });
  }
});

// PUT /api/itineraries/items/:itemId (FR6.3)
router.put('/items/:itemId', requireAuth, requireRole('tourist'), async (req, res) => {
  try {
    const itemId = Number(req.params.itemId);
    const item = await queryOne(
      `SELECT ii.*, i.user_id FROM itinerary_items ii JOIN itineraries i ON i.id = ii.itinerary_id WHERE ii.id = ?`,
      [itemId]
    );
    if (!item) return res.status(404).json({ error: 'Stop not found.' });
    if (item.user_id !== req.user.id) return res.status(403).json({ error: 'Access denied.' });

    const b = req.body || {};
    await runSql(
      `UPDATE itinerary_items SET day_no = ?, start_time = ?, sort_order = ?, notes = ?, estimated_cost = ? WHERE id = ?`,
      [
        b.day_no !== undefined ? Number(b.day_no) : item.day_no,
        b.start_time || item.start_time,
        b.sort_order !== undefined ? Number(b.sort_order) : item.sort_order,
        b.notes !== undefined ? b.notes.trim() : item.notes,
        b.estimated_cost !== undefined ? Number(b.estimated_cost) : item.estimated_cost,
        itemId
      ]
    );
    return res.json({ message: 'Itinerary stop updated.' });
  } catch (err) {
    console.error('Edit itinerary item error:', err);
    return res.status(500).json({ error: 'Could not update stop.' });
  }
});

// PATCH /api/itineraries/:id/reorder (FR6.3)
router.patch('/:id/reorder', requireAuth, requireRole('tourist'), async (req, res) => {
  try {
    const tripId = Number(req.params.id);
    const trip = await queryOne('SELECT * FROM itineraries WHERE id = ?', [tripId]);
    if (!trip || trip.user_id !== req.user.id) return res.status(403).json({ error: 'Access denied.' });

    const { orderedIds } = req.body || {};
    if (!Array.isArray(orderedIds)) {
      return res.status(400).json({ error: 'orderedIds array is required.' });
    }
    for (let idx = 0; idx < orderedIds.length; idx += 1) {
      await runSql('UPDATE itinerary_items SET sort_order = ? WHERE id = ? AND itinerary_id = ?', [
        idx + 1,
        Number(orderedIds[idx]),
        tripId
      ]);
    }
    return res.json({ message: 'Schedule order updated.' });
  } catch (err) {
    console.error('Reorder itinerary error:', err);
    return res.status(500).json({ error: 'Could not reorder stops.' });
  }
});

// DELETE /api/itineraries/items/:itemId (FR6.3)
router.delete('/items/:itemId', requireAuth, requireRole('tourist'), async (req, res) => {
  try {
    const itemId = Number(req.params.itemId);
    const item = await queryOne(
      `SELECT ii.*, i.user_id FROM itinerary_items ii JOIN itineraries i ON i.id = ii.itinerary_id WHERE ii.id = ?`,
      [itemId]
    );
    if (!item) return res.status(404).json({ error: 'Stop not found.' });
    if (item.user_id !== req.user.id) return res.status(403).json({ error: 'Access denied.' });

    await runSql('DELETE FROM itinerary_items WHERE id = ?', [itemId]);
    return res.json({ message: 'Stop removed from itinerary.' });
  } catch (err) {
    console.error('Delete itinerary item error:', err);
    return res.status(500).json({ error: 'Could not remove stop.' });
  }
});

module.exports = router;
