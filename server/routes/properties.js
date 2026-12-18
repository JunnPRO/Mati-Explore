const express = require('express');
const path = require('path');
const { queryAll, queryOne, runSql } = require('../config/db');
const { attachUserIfPresent, requireAuth, requireRole } = require('../middleware/auth');
const { propertyUpload } = require('../middleware/upload');

const router = express.Router();

// GET /api/properties — PUBLIC ONLY RETURNS APPROVED PROPERTIES (FR4.4)
router.get('/', async (req, res) => {
  try {
    const { search = '', barangay = '' } = req.query;
    const conditions = ["p.approval_status = 'Approved'"];
    const params = [];

    if (search.trim()) {
      conditions.push('(LOWER(p.name) LIKE ? OR LOWER(p.barangay) LIKE ? OR LOWER(p.amenities) LIKE ?)');
      const like = `%${search.trim().toLowerCase()}%`;
      params.push(like, like, like);
    }
    if (barangay && barangay !== 'All') {
      conditions.push('p.barangay = ?');
      params.push(barangay);
    }

    const properties = await queryAll(
      `SELECT p.id, p.owner_id, p.name, p.description, p.address, p.barangay,
              p.latitude, p.longitude, p.contact, p.amenities, p.policy, p.image_url, p.approval_status,
              ROUND(CAST(AVG(CASE WHEN r.status = 'published' THEN r.rating END) AS NUMERIC), 1) AS avg_rating,
              COUNT(CASE WHEN r.status = 'published' THEN r.id END) AS review_count,
              MIN(CASE WHEN rm.status = 'active' THEN rm.price_per_night END) AS min_rate
       FROM properties p
       LEFT JOIN reviews r ON r.property_id = p.id
       LEFT JOIN rooms rm ON rm.property_id = p.id
       WHERE ${conditions.join(' AND ')}
       GROUP BY p.id
       ORDER BY p.name ASC`,
      params
    );

    for (const prop of properties) {
      prop.rooms = await queryAll(
        "SELECT * FROM rooms WHERE property_id = ? AND status = 'active' ORDER BY price_per_night ASC",
        [prop.id]
      );
    }

    return res.json({ properties });
  } catch (err) {
    console.error('GET properties error:', err);
    return res.status(500).json({ error: 'Unable to load accommodations.' });
  }
});

// GET /api/properties/mine — Owner's own properties, rooms & room_blocks (FR4.1–FR4.3)
router.get('/mine', requireAuth, requireRole('owner'), async (req, res) => {
  try {
    const properties = await queryAll(
      `SELECT id, owner_id, name, description, address, barangay, latitude, longitude,
              contact, amenities, permit_file, policy, image_url, approval_status, approval_remarks, created_at
       FROM properties WHERE owner_id = ? ORDER BY created_at DESC`,
      [req.user.id]
    );
    for (const prop of properties) {
      prop.rooms = await queryAll('SELECT * FROM rooms WHERE property_id = ? ORDER BY id ASC', [prop.id]);
      prop.blocks = await queryAll(
        `SELECT rb.*, rm.name AS room_name
         FROM room_blocks rb
         JOIN rooms rm ON rm.id = rb.room_id
         WHERE rm.property_id = ?
         ORDER BY rb.start_date ASC`,
        [prop.id]
      );
    }
    return res.json({ properties });
  } catch (err) {
    console.error('GET owner properties error:', err);
    return res.status(500).json({ error: 'Unable to load your properties.' });
  }
});

// GET /api/properties/:id
router.get('/:id', attachUserIfPresent, async (req, res) => {
  try {
    const propId = Number(req.params.id);
    const prop = await queryOne(
      `SELECT p.id, p.owner_id, p.name, p.description, p.address, p.barangay, p.latitude, p.longitude,
              p.contact, p.amenities, p.permit_file, p.policy, p.image_url, p.approval_status, p.approval_remarks, p.created_at,
              ROUND(CAST(AVG(CASE WHEN r.status = 'published' THEN r.rating END) AS NUMERIC), 1) AS avg_rating,
              COUNT(CASE WHEN r.status = 'published' THEN r.id END) AS review_count
       FROM properties p
       LEFT JOIN reviews r ON r.property_id = p.id
       WHERE p.id = ?
       GROUP BY p.id`,
      [propId]
    );

    if (!prop) return res.status(404).json({ error: 'Property not found.' });

    const isPrivileged = req.user && (req.user.role === 'admin' || req.user.id === prop.owner_id);
    if (prop.approval_status !== 'Approved' && !isPrivileged) {
      return res.status(404).json({ error: 'Property is not publicly listed.' });
    }
    if (!isPrivileged) {
      delete prop.permit_file;
    }

    const rooms = await queryAll(
      isPrivileged
        ? 'SELECT * FROM rooms WHERE property_id = ? ORDER BY price_per_night ASC'
        : "SELECT * FROM rooms WHERE property_id = ? AND status = 'active' ORDER BY price_per_night ASC",
      [propId]
    );

    const reviews = await queryAll(
      `SELECT r.id, r.user_id, r.rating, r.comment, r.created_at, r.updated_at, u.name AS reviewer_name
       FROM reviews r
       JOIN users u ON u.id = r.user_id
       WHERE r.property_id = ? AND r.status = 'published'
       ORDER BY r.created_at DESC`,
      [propId]
    );

    return res.json({ property: prop, rooms, reviews });
  } catch (err) {
    console.error('GET property detail error:', err);
    return res.status(500).json({ error: 'Could not load property details.' });
  }
});

// GET /api/properties/:id/permit — STRICTLY PRIVATE (Owner or Admin only; served from persistent DB!)
router.get('/:id/permit', requireAuth, async (req, res) => {
  try {
    const prop = await queryOne(
      'SELECT id, owner_id, name, permit_file, permit_mime, permit_data FROM properties WHERE id = ?',
      [Number(req.params.id)]
    );
    if (!prop) return res.status(404).json({ error: 'Property not found.' });
    if (req.user.role !== 'admin' && req.user.id !== prop.owner_id) {
      return res.status(403).json({ error: 'Access denied. Business permits are private.' });
    }
    if (!prop.permit_file) {
      return res.status(404).json({ error: 'No business permit uploaded for this property.' });
    }

    if (prop.permit_data) {
      const buf = Buffer.from(prop.permit_data, 'base64');
      res.setHeader('Content-Type', prop.permit_mime || 'application/octet-stream');
      res.setHeader('Content-Disposition', `inline; filename="${path.basename(prop.permit_file)}"`);
      return res.send(buf);
    }

    return res.json({
      property: prop.name,
      permit_file: prop.permit_file,
      status: 'On file (seeded business verification record)'
    });
  } catch (err) {
    console.error('GET permit error:', err);
    return res.status(500).json({ error: 'Could not retrieve permit document.' });
  }
});

// POST /api/properties — Owner registers a new property (FR4.1)
router.post('/', requireAuth, requireRole('owner'), propertyUpload, async (req, res) => {
  try {
    const {
      name, description, address, barangay, latitude, longitude,
      contact, amenities = '', policy, image_url = '/assets/images/dahican-resort-spa.jpg'
    } = req.body || {};

    if (!name || !description || !address || !barangay || !policy) {
      return res.status(400).json({ error: 'Property name, description, address, barangay, and policy are required.' });
    }

    const uploadedPermit = req.files && req.files.permit ? req.files.permit[0] : null;
    const uploadedPhoto = req.files && req.files.photo ? req.files.photo[0] : null;
    const permitFile = uploadedPermit ? `permit-owner${req.user.id}-${Date.now()}${path.extname(uploadedPermit.originalname).toLowerCase()}` : 'submitted-business-permit.pdf';
    const permitMime = uploadedPermit ? uploadedPermit.mimetype : '';
    const permitData = uploadedPermit ? uploadedPermit.buffer.toString('base64') : null;

    const result = await runSql(
      `INSERT INTO properties
       (owner_id, name, description, address, barangay, latitude, longitude, contact, amenities, permit_file, permit_mime, permit_data, policy, image_url, approval_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending')`,
      [
        req.user.id,
        name.trim(),
        description.trim(),
        address.trim(),
        barangay.trim(),
        Number(latitude) || 6.955,
        Number(longitude) || 126.216,
        (contact || req.user.mobile).trim(),
        amenities.trim(),
        permitFile,
        permitMime,
        permitData,
        policy.trim(),
        image_url.trim() || '/assets/images/dahican-resort-spa.jpg'
      ]
    );

    const propId = result.lastInsertRowid;
    if (uploadedPhoto) {
      const safePhoto = `prop-${propId}-${Date.now()}${path.extname(uploadedPhoto.originalname).toLowerCase() || '.jpg'}`;
      const photoRes = await runSql(
        `INSERT INTO photos (property_id, file_path, mime_type, file_data, caption)
         VALUES (?, ?, ?, ?, ?)`,
        [propId, safePhoto, uploadedPhoto.mimetype, uploadedPhoto.buffer.toString('base64'), name.trim()]
      );
      await runSql('UPDATE properties SET image_url = ? WHERE id = ?', [`/api/photos/${photoRes.lastInsertRowid}`, propId]);
    }
    const created = await queryOne(
      'SELECT id, name, barangay, approval_status, permit_file, image_url FROM properties WHERE id = ?',
      [propId]
    );
    return res.status(201).json({
      message: 'Property submitted! It remains private until approved by the Mati City Tourism Office.',
      property: created
    });
  } catch (err) {
    console.error('Create property error:', err);
    return res.status(500).json({ error: 'Could not register property.' });
  }
});

// PUT /api/properties/:id — Owner updates own property (FR4.1)
router.put('/:id', requireAuth, requireRole('owner'), propertyUpload, async (req, res) => {
  try {
    const propId = Number(req.params.id);
    const existing = await queryOne('SELECT * FROM properties WHERE id = ?', [propId]);
    if (!existing) return res.status(404).json({ error: 'Property not found.' });
    if (existing.owner_id !== req.user.id) {
      return res.status(403).json({ error: 'You may only edit your own properties.' });
    }

    const b = req.body || {};
    const uploadedPermit = req.files && req.files.permit ? req.files.permit[0] : null;
    const uploadedPhoto = req.files && req.files.photo ? req.files.photo[0] : null;
    const permitFile = uploadedPermit ? `permit-owner${req.user.id}-${Date.now()}${path.extname(uploadedPermit.originalname).toLowerCase()}` : existing.permit_file;
    const permitMime = uploadedPermit ? uploadedPermit.mimetype : existing.permit_mime;
    const permitData = uploadedPermit ? uploadedPermit.buffer.toString('base64') : existing.permit_data;
    const newStatus = uploadedPermit && existing.approval_status === 'Rejected' ? 'Pending' : existing.approval_status;
    let finalPhotoUrl = (b.image_url || existing.image_url).trim();
    if (uploadedPhoto) {
      const safePhoto = `prop-${propId}-${Date.now()}${path.extname(uploadedPhoto.originalname).toLowerCase() || '.jpg'}`;
      const photoRes = await runSql(
        `INSERT INTO photos (property_id, file_path, mime_type, file_data, caption)
         VALUES (?, ?, ?, ?, ?)`,
        [propId, safePhoto, uploadedPhoto.mimetype, uploadedPhoto.buffer.toString('base64'), (b.name || existing.name).trim()]
      );
      finalPhotoUrl = `/api/photos/${photoRes.lastInsertRowid}`;
    }

    await runSql(
      `UPDATE properties
       SET name = ?, description = ?, address = ?, barangay = ?, latitude = ?, longitude = ?,
           contact = ?, amenities = ?, permit_file = ?, permit_mime = ?, permit_data = ?, policy = ?, image_url = ?, approval_status = ?
       WHERE id = ?`,
      [
        (b.name || existing.name).trim(),
        (b.description || existing.description).trim(),
        (b.address || existing.address).trim(),
        (b.barangay || existing.barangay).trim(),
        b.latitude !== undefined ? Number(b.latitude) : existing.latitude,
        b.longitude !== undefined ? Number(b.longitude) : existing.longitude,
        (b.contact || existing.contact).trim(),
        b.amenities !== undefined ? b.amenities.trim() : existing.amenities,
        permitFile,
        permitMime,
        permitData,
        (b.policy || existing.policy).trim(),
        finalPhotoUrl,
        newStatus,
        propId
      ]
    );

    const updated = await queryOne(
      'SELECT id, name, barangay, approval_status, permit_file FROM properties WHERE id = ?',
      [propId]
    );
    return res.json({ message: 'Property profile updated.', property: updated });
  } catch (err) {
    console.error('Update property error:', err);
    return res.status(500).json({ error: 'Could not update property.' });
  }
});

// POST /api/properties/:id/rooms — Owner adds room type (FR4.2)
router.post('/:id/rooms', requireAuth, requireRole('owner'), async (req, res) => {
  try {
    const propId = Number(req.params.id);
    const prop = await queryOne('SELECT * FROM properties WHERE id = ?', [propId]);
    if (!prop) return res.status(404).json({ error: 'Property not found.' });
    if (prop.owner_id !== req.user.id) {
      return res.status(403).json({ error: 'You can only manage rooms for your own property.' });
    }

    const { name, capacity, price_per_night, quantity = 1, amenities = '' } = req.body || {};
    if (!name || Number(capacity) < 1 || Number(price_per_night) < 0 || Number(quantity) < 1) {
      return res.status(400).json({ error: 'Valid room name, capacity, PHP nightly rate, and unit count are required.' });
    }

    const result = await runSql(
      `INSERT INTO rooms (property_id, name, capacity, price_per_night, quantity, amenities, status)
       VALUES (?, ?, ?, ?, ?, ?, 'active')`,
      [propId, name.trim(), Number(capacity), Number(price_per_night), Number(quantity), amenities.trim()]
    );

    return res.status(201).json({
      message: 'Room type added.',
      room: await queryOne('SELECT * FROM rooms WHERE id = ?', [result.lastInsertRowid])
    });
  } catch (err) {
    console.error('Add room error:', err);
    return res.status(500).json({ error: 'Could not add room type.' });
  }
});

// PUT /api/properties/rooms/:roomId — Owner edits room type (FR4.2)
router.put('/rooms/:roomId', requireAuth, requireRole('owner'), async (req, res) => {
  try {
    const roomId = Number(req.params.roomId);
    const room = await queryOne(
      `SELECT rm.*, p.owner_id FROM rooms rm JOIN properties p ON p.id = rm.property_id WHERE rm.id = ?`,
      [roomId]
    );
    if (!room) return res.status(404).json({ error: 'Room not found.' });
    if (room.owner_id !== req.user.id) return res.status(403).json({ error: 'Access denied.' });

    const b = req.body || {};
    await runSql(
      `UPDATE rooms SET name = ?, capacity = ?, price_per_night = ?, quantity = ?, amenities = ?, status = ? WHERE id = ?`,
      [
        (b.name || room.name).trim(),
        b.capacity !== undefined ? Number(b.capacity) : room.capacity,
        b.price_per_night !== undefined ? Number(b.price_per_night) : room.price_per_night,
        b.quantity !== undefined ? Number(b.quantity) : room.quantity,
        b.amenities !== undefined ? b.amenities.trim() : room.amenities,
        ['active', 'inactive'].includes(b.status) ? b.status : room.status,
        roomId
      ]
    );
    return res.json({ message: 'Room updated.', room: await queryOne('SELECT * FROM rooms WHERE id = ?', [roomId]) });
  } catch (err) {
    console.error('Update room error:', err);
    return res.status(500).json({ error: 'Could not update room.' });
  }
});

// POST /api/properties/rooms/:roomId/blocks — Block unavailable dates (FR4.3)
router.post('/rooms/:roomId/blocks', requireAuth, requireRole('owner'), async (req, res) => {
  try {
    const roomId = Number(req.params.roomId);
    const room = await queryOne(
      `SELECT rm.*, p.owner_id FROM rooms rm JOIN properties p ON p.id = rm.property_id WHERE rm.id = ?`,
      [roomId]
    );
    if (!room) return res.status(404).json({ error: 'Room not found.' });
    if (room.owner_id !== req.user.id) return res.status(403).json({ error: 'Access denied.' });

    const { start_date, end_date, units_blocked = 1, reason = 'Maintenance / Walk-in' } = req.body || {};
    if (!start_date || !end_date || start_date >= end_date) {
      return res.status(400).json({ error: 'Valid start date and end date (end after start) are required.' });
    }
    if (Number(units_blocked) < 1 || Number(units_blocked) > room.quantity) {
      return res.status(400).json({ error: `Units blocked must be between 1 and ${room.quantity}.` });
    }

    const result = await runSql(
      `INSERT INTO room_blocks (room_id, start_date, end_date, units_blocked, reason) VALUES (?, ?, ?, ?, ?)`,
      [roomId, start_date, end_date, Number(units_blocked), reason.trim()]
    );

    return res.status(201).json({
      message: 'Dates blocked on availability calendar.',
      block: await queryOne('SELECT * FROM room_blocks WHERE id = ?', [result.lastInsertRowid])
    });
  } catch (err) {
    console.error('Block dates error:', err);
    return res.status(500).json({ error: 'Could not block dates.' });
  }
});

// DELETE /api/properties/blocks/:blockId
router.delete('/blocks/:blockId', requireAuth, requireRole('owner'), async (req, res) => {
  try {
    const blockId = Number(req.params.blockId);
    const block = await queryOne(
      `SELECT rb.*, p.owner_id
       FROM room_blocks rb
       JOIN rooms rm ON rm.id = rb.room_id
       JOIN properties p ON p.id = rm.property_id
       WHERE rb.id = ?`,
      [blockId]
    );
    if (!block) return res.status(404).json({ error: 'Date block not found.' });
    if (block.owner_id !== req.user.id) return res.status(403).json({ error: 'Access denied.' });

    await runSql('DELETE FROM room_blocks WHERE id = ?', [blockId]);
    return res.json({ message: 'Date block removed.' });
  } catch (err) {
    console.error('Delete block error:', err);
    return res.status(500).json({ error: 'Could not remove date block.' });
  }
});

module.exports = router;
