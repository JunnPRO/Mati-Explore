const express = require('express');
const { queryAll, queryOne, runSql } = require('../config/db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// GET /api/notifications (FR10.6)
router.get('/', requireAuth, async (req, res) => {
  try {
    const unreadOnly = req.query.filter === 'unread';
    const where = unreadOnly ? 'user_id = ? AND read_at IS NULL' : 'user_id = ?';

    const notifications = await queryAll(
      `SELECT * FROM notifications WHERE ${where} ORDER BY created_at DESC, id DESC LIMIT 50`,
      [req.user.id]
    );
    const unreadRow = await queryOne(
      'SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND read_at IS NULL',
      [req.user.id]
    );

    return res.json({ notifications, unreadCount: unreadRow ? unreadRow.c : 0 });
  } catch (err) {
    console.error('GET notifications error:', err);
    return res.status(500).json({ error: 'Could not load notifications.' });
  }
});

// PATCH /api/notifications/:id/read
router.patch('/:id/read', requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const n = await queryOne('SELECT id, user_id FROM notifications WHERE id = ?', [id]);
    if (!n) return res.status(404).json({ error: 'Notification not found.' });
    if (n.user_id !== req.user.id) return res.status(403).json({ error: 'Access denied.' });

    await runSql('UPDATE notifications SET read_at = ? WHERE id = ?', [new Date().toISOString(), id]);
    return res.json({ message: 'Notification marked as read.' });
  } catch (err) {
    return res.status(500).json({ error: 'Could not mark notification as read.' });
  }
});

// PATCH /api/notifications/read-all
router.patch('/read-all', requireAuth, async (req, res) => {
  try {
    await runSql('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL', [
      new Date().toISOString(),
      req.user.id
    ]);
    return res.json({ message: 'All notifications marked as read.' });
  } catch (err) {
    return res.status(500).json({ error: 'Could not mark all notifications as read.' });
  }
});

module.exports = router;
