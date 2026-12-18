const express = require('express');
const path = require('path');
const { queryAll, queryOne, runSql, logActivity } = require('../config/db');
const { attachUserIfPresent, requireAuth, requireRole } = require('../middleware/auth');
const { imageUpload } = require('../middleware/upload');

const router = express.Router();

// GET /api/destinations (FR2.3)
router.get('/', attachUserIfPresent, async (req, res) => {
  try {
    const { search = '', category = '', barangay = '', minRating = '', includeAll = '' } = req.query;
    const isAdminAll = includeAll === 'true' && req.user && req.user.role === 'admin';

    const conditions = [];
    const params = [];

    if (!isAdminAll) {
      conditions.push("d.status = 'published'");
    }
    if (search.trim()) {
      conditions.push('(LOWER(d.name) LIKE ? OR LOWER(d.short_description) LIKE ? OR LOWER(c.name) LIKE ? OR LOWER(d.barangay) LIKE ?)');
      const like = `%${search.trim().toLowerCase()}%`;
      params.push(like, like, like, like);
    }
    if (category && category !== 'All') {
      conditions.push('c.name = ?');
      params.push(category);
    }
    if (barangay && barangay !== 'All') {
      conditions.push('d.barangay = ?');
      params.push(barangay);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    let rows = await queryAll(
      `SELECT d.*, c.name AS category_name,
              ROUND(CAST(AVG(CASE WHEN r.status = 'published' THEN r.rating END) AS NUMERIC), 1) AS avg_rating,
              COUNT(CASE WHEN r.status = 'published' THEN r.id END) AS review_count
       FROM destinations d
       JOIN categories c ON c.id = d.category_id
       LEFT JOIN reviews r ON r.destination_id = d.id
       ${whereClause}
       GROUP BY d.id, c.name
       ORDER BY d.is_featured DESC, d.name ASC`,
      params
    );

    if (minRating && !Number.isNaN(Number(minRating))) {
      const threshold = Number(minRating);
      rows = rows.filter((d) => (Number(d.avg_rating) || 0) >= threshold);
    }

    const categories = await queryAll("SELECT id, name FROM categories WHERE type = 'destination' ORDER BY name ASC");
    const barangayRows = await queryAll("SELECT DISTINCT barangay FROM destinations WHERE status = 'published' ORDER BY barangay ASC");
    const barangays = barangayRows.map((b) => b.barangay);

    return res.json({ destinations: rows, categories, barangays });
  } catch (err) {
    console.error('GET destinations error:', err);
    return res.status(500).json({ error: 'Could not load destinations.' });
  }
});

// GET /api/destinations/:id (FR2.2)
router.get('/:id', attachUserIfPresent, async (req, res) => {
  try {
    const destId = Number(req.params.id);
    const destination = await queryOne(
      `SELECT d.*, c.name AS category_name,
              ROUND(CAST(AVG(CASE WHEN r.status = 'published' THEN r.rating END) AS NUMERIC), 1) AS avg_rating,
              COUNT(CASE WHEN r.status = 'published' THEN r.id END) AS review_count
       FROM destinations d
       JOIN categories c ON c.id = d.category_id
       LEFT JOIN reviews r ON r.destination_id = d.id
       WHERE d.id = ?
       GROUP BY d.id, c.name`,
      [destId]
    );

    if (!destination) {
      return res.status(404).json({ error: 'Destination not found.' });
    }
    if (destination.status !== 'published' && (!req.user || req.user.role !== 'admin')) {
      return res.status(404).json({ error: 'Destination is not publicly available.' });
    }

    const reviews = await queryAll(
      `SELECT r.id, r.user_id, r.rating, r.comment, r.created_at, r.updated_at, u.name AS reviewer_name
       FROM reviews r
       JOIN users u ON u.id = r.user_id
       WHERE r.destination_id = ? AND r.status = 'published'
       ORDER BY r.created_at DESC`,
      [destId]
    );

    return res.json({ destination, reviews });
  } catch (err) {
    console.error('GET destination detail error:', err);
    return res.status(500).json({ error: 'Could not load destination details.' });
  }
});

// POST /api/destinations (FR2.1 — Admin only, supports direct photo file upload)
router.post('/', requireAuth, requireRole('admin'), imageUpload.single('photo'), async (req, res) => {
  try {
    const {
      category_id, name, short_description, description, barangay,
      latitude, longitude, hours, entrance_fee = 0, contact, safety_notes,
      image_url = '/assets/images/mati-baywalk.jpg', is_featured = 0
    } = req.body || {};

    if (!category_id || !name || !description || !barangay || latitude === undefined || longitude === undefined) {
      return res.status(400).json({ error: 'Name, category, description, barangay, and GPS coordinates are required.' });
    }

    const initialImageUrl = (image_url || '').trim() || '/assets/images/mati-baywalk.jpg';
    const result = await runSql(
      `INSERT INTO destinations
       (category_id, name, short_description, description, barangay, latitude, longitude, hours, entrance_fee, contact, safety_notes, image_url, is_featured, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published')`,
      [
        Number(category_id),
        name.trim(),
        (short_description || description.slice(0, 140)).trim(),
        description.trim(),
        barangay.trim(),
        Number(latitude),
        Number(longitude),
        (hours || 'Open daily').trim(),
        Number(entrance_fee) || 0,
        (contact || 'Mati City Tourism Office').trim(),
        (safety_notes || 'Follow local tourism guidelines.').trim(),
        initialImageUrl,
        is_featured ? 1 : 0
      ]
    );

    const destId = result.lastInsertRowid;

    if (req.file) {
      const safeFile = `dest-${destId}-${Date.now()}${path.extname(req.file.originalname).toLowerCase() || '.jpg'}`;
      const photoRes = await runSql(
        `INSERT INTO photos (destination_id, file_path, mime_type, file_data, caption)
         VALUES (?, ?, ?, ?, ?)`,
        [destId, safeFile, req.file.mimetype, req.file.buffer.toString('base64'), name.trim()]
      );
      await runSql('UPDATE destinations SET image_url = ? WHERE id = ?', [`/api/photos/${photoRes.lastInsertRowid}`, destId]);
    }

    await logActivity(req.user.id, 'ADD_DESTINATION', 'destination', destId, `Added destination: ${name.trim()}`);
    const created = await queryOne('SELECT * FROM destinations WHERE id = ?', [destId]);
    return res.status(201).json({ message: 'Destination published successfully.', destination: created });
  } catch (err) {
    console.error('Create destination error:', err);
    return res.status(500).json({ error: 'Could not create destination.' });
  }
});

// PUT /api/destinations/:id (FR2.1 — Admin only, supports direct photo file replacement)
router.put('/:id', requireAuth, requireRole('admin'), imageUpload.single('photo'), async (req, res) => {
  try {
    const destId = Number(req.params.id);
    const existing = await queryOne('SELECT * FROM destinations WHERE id = ?', [destId]);
    if (!existing) return res.status(404).json({ error: 'Destination not found.' });

    const b = req.body || {};
    let finalImageUrl = (b.image_url || existing.image_url).trim();

    if (req.file) {
      const safeFile = `dest-${destId}-${Date.now()}${path.extname(req.file.originalname).toLowerCase() || '.jpg'}`;
      const photoRes = await runSql(
        `INSERT INTO photos (destination_id, file_path, mime_type, file_data, caption)
         VALUES (?, ?, ?, ?, ?)`,
        [destId, safeFile, req.file.mimetype, req.file.buffer.toString('base64'), (b.name || existing.name).trim()]
      );
      finalImageUrl = `/api/photos/${photoRes.lastInsertRowid}`;
    }

    await runSql(
      `UPDATE destinations
       SET category_id = ?, name = ?, short_description = ?, description = ?, barangay = ?,
           latitude = ?, longitude = ?, hours = ?, entrance_fee = ?, contact = ?,
           safety_notes = ?, image_url = ?, is_featured = ?
       WHERE id = ?`,
      [
        Number(b.category_id || existing.category_id),
        (b.name || existing.name).trim(),
        (b.short_description || existing.short_description).trim(),
        (b.description || existing.description).trim(),
        (b.barangay || existing.barangay).trim(),
        b.latitude !== undefined ? Number(b.latitude) : existing.latitude,
        b.longitude !== undefined ? Number(b.longitude) : existing.longitude,
        (b.hours || existing.hours).trim(),
        b.entrance_fee !== undefined ? Number(b.entrance_fee) : existing.entrance_fee,
        (b.contact || existing.contact).trim(),
        (b.safety_notes || existing.safety_notes).trim(),
        finalImageUrl,
        b.is_featured !== undefined ? (b.is_featured ? 1 : 0) : existing.is_featured,
        destId
      ]
    );

    await logActivity(req.user.id, 'EDIT_DESTINATION', 'destination', destId, `Updated destination: ${b.name || existing.name}`);
    const updated = await queryOne('SELECT * FROM destinations WHERE id = ?', [destId]);
    return res.json({ message: 'Destination updated.', destination: updated });
  } catch (err) {
    console.error('Edit destination error:', err);
    return res.status(500).json({ error: 'Could not update destination.' });
  }
});

// PATCH /api/destinations/:id/status (FR2.1 — Hide / Archive / Publish)
router.patch('/:id/status', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const destId = Number(req.params.id);
    const { status } = req.body || {};
    if (!['published', 'hidden', 'archived'].includes(status)) {
      return res.status(400).json({ error: 'Status must be published, hidden, or archived.' });
    }
    const existing = await queryOne('SELECT id, name FROM destinations WHERE id = ?', [destId]);
    if (!existing) return res.status(404).json({ error: 'Destination not found.' });

    await runSql('UPDATE destinations SET status = ? WHERE id = ?', [status, destId]);
    await logActivity(req.user.id, 'UPDATE_DESTINATION_STATUS', 'destination', destId, `Set ${existing.name} to ${status}`);
    return res.json({ message: `Destination marked as ${status}.` });
  } catch (err) {
    console.error('Status destination error:', err);
    return res.status(500).json({ error: 'Could not update destination status.' });
  }
});

module.exports = router;