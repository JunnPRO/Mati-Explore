const express = require('express');
const { queryOne } = require('../config/db');

const router = express.Router();

// GET /api/photos/:id — Serves uploaded destination & property photos stored in the database
router.get('/:id', async (req, res) => {
  try {
    const photo = await queryOne(
      'SELECT id, file_path, mime_type, file_data FROM photos WHERE id = ?',
      [Number(req.params.id)]
    );
    if (!photo || !photo.file_data) {
      return res.status(404).json({ error: 'Photo not found.' });
    }
    const buf = Buffer.from(photo.file_data, 'base64');
    res.setHeader('Content-Type', photo.mime_type || 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.send(buf);
  } catch (err) {
    console.error('GET photo error:', err);
    return res.status(500).json({ error: 'Could not load photo.' });
  }
});

module.exports = router;
