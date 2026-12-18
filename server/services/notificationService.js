const { runSql, queryOne, queryAll } = require('../config/db');
const { sendEmail } = require('./emailService');

async function createNotification({ userId, type, message, link = '#dashboard', emailSubject = null }) {
  await runSql(
    `INSERT INTO notifications (user_id, type, message, link) VALUES (?, ?, ?, ?)`,
    [userId, type, message, link]
  );

  if (emailSubject) {
    const user = await queryOne('SELECT email, name FROM users WHERE id = ?', [userId]);
    if (user && user.email) {
      await sendEmail({
        to: user.email,
        subject: `[MatiExplore] ${emailSubject}`,
        text: `Hello ${user.name},\n\n${message}\n\n— MatiExplore Local Tourism System (Mati City, Davao Oriental)`
      });
    }
  }
}

async function broadcastAnnouncement(title, body) {
  const users = await queryAll("SELECT id FROM users WHERE status = 'active'");
  for (const u of users) {
    await runSql(
      `INSERT INTO notifications (user_id, type, message, link) VALUES (?, 'announcement', ?, '#dashboard')`,
      [u.id, `Tourism Advisory — ${title}: ${body.slice(0, 110)}${body.length > 110 ? '...' : ''}`]
    );
  }
}

module.exports = { createNotification, broadcastAnnouncement };
