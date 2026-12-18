const { queryAll, runSql } = require('../config/db');
const { createNotification } = require('./notificationService');

let lastRunMs = 0;

/**
 * Automated scheduled jobs (FR5.6 & FR10.3):
 * 1. Auto-expire Pending reservations past 24 hours with no owner response.
 * 2. Send 1-day-before check-in reminders to tourists with Confirmed bookings.
 * Throttled so frequent requests on sleeping free servers stay fast.
 */
async function runScheduledJobs(force = false) {
  const nowMs = Date.now();
  if (!force && nowMs - lastRunMs < 30 * 1000) {
    return { skipped: true };
  }
  lastRunMs = nowMs;

  const nowIso = new Date().toISOString();

  const expiredRows = await queryAll(
    `SELECT r.id, r.reference_no, r.user_id, p.name AS property_name
     FROM reservations r
     JOIN rooms rm ON rm.id = r.room_id
     JOIN properties p ON p.id = rm.property_id
     WHERE r.status = 'Pending' AND r.expires_at <= ?`,
    [nowIso]
  );

  for (const row of expiredRows) {
    await runSql(
      `UPDATE reservations SET status = 'Expired', updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [row.id]
    );
    await createNotification({
      userId: row.user_id,
      type: 'reservation',
      message: `Reservation #${row.reference_no} at ${row.property_name} expired after 24 hours with no owner response.`,
      link: '#reservations',
      emailSubject: `Reservation #${row.reference_no} Expired`
    });
  }

  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const tomorrowStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(tomorrow);

  const reminders = await queryAll(
    `SELECT r.id, r.reference_no, r.user_id, r.check_in, p.name AS property_name, rm.name AS room_name
     FROM reservations r
     JOIN rooms rm ON rm.id = r.room_id
     JOIN properties p ON p.id = rm.property_id
     WHERE r.status = 'Confirmed' AND r.reminder_sent = 0 AND r.check_in = ?`,
    [tomorrowStr]
  );

  for (const rem of reminders) {
    await runSql(`UPDATE reservations SET reminder_sent = 1 WHERE id = ?`, [rem.id]);
    await createNotification({
      userId: rem.user_id,
      type: 'reminder',
      message: `Check-in Reminder — Your stay at ${rem.property_name} (${rem.room_name}, Ref #${rem.reference_no}) starts tomorrow (${rem.check_in}) at 2:00 PM.`,
      link: '#reservations',
      emailSubject: `Check-in Reminder: ${rem.property_name}`
    });
  }

  return { expiredCount: expiredRows.length, remindersSent: reminders.length };
}

function startScheduler() {
  runScheduledJobs(true).catch((err) => console.error('Scheduler initial run error:', err));
  return setInterval(() => {
    runScheduledJobs(true).catch((err) => console.error('Scheduler tick error:', err));
  }, 5 * 60 * 1000);
}

module.exports = { runScheduledJobs, startScheduler };
const { queryAll, runSql } = require('../config/db');
const { createNotification } = require('./notificationService');

let lastRunMs = 0;

/**
 * Automated scheduled jobs (FR5.6 & FR10.3):
 * 1. Auto-expire Pending reservations past 24 hours with no owner response.
 * 2. Send 1-day-before check-in reminders to tourists with Confirmed bookings.
 * Throttled so frequent requests on sleeping free servers stay fast.
 */
async function runScheduledJobs(force = false) {
  const nowMs = Date.now();
  if (!force && nowMs - lastRunMs < 30 * 1000) {
    return { skipped: true };
  }
  lastRunMs = nowMs;

  const nowIso = new Date().toISOString();

  const expiredRows = await queryAll(
    `SELECT r.id, r.reference_no, r.user_id, p.name AS property_name
     FROM reservations r
     JOIN rooms rm ON rm.id = r.room_id
     JOIN properties p ON p.id = rm.property_id
     WHERE r.status = 'Pending' AND r.expires_at <= ?`,
    [nowIso]
  );

  for (const row of expiredRows) {
    await runSql(
      `UPDATE reservations SET status = 'Expired', updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [row.id]
    );
    await createNotification({
      userId: row.user_id,
      type: 'reservation',
      message: `Reservation #${row.reference_no} at ${row.property_name} expired after 24 hours with no owner response.`,
      link: '#reservations',
      emailSubject: `Reservation #${row.reference_no} Expired`
    });
  }

  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const tomorrowStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(tomorrow);

  const reminders = await queryAll(
    `SELECT r.id, r.reference_no, r.user_id, r.check_in, p.name AS property_name, rm.name AS room_name
     FROM reservations r
     JOIN rooms rm ON rm.id = r.room_id
     JOIN properties p ON p.id = rm.property_id
     WHERE r.status = 'Confirmed' AND r.reminder_sent = 0 AND r.check_in = ?`,
    [tomorrowStr]
  );

  for (const rem of reminders) {
    await runSql(`UPDATE reservations SET reminder_sent = 1 WHERE id = ?`, [rem.id]);
    await createNotification({
      userId: rem.user_id,
      type: 'reminder',
      message: `Check-in Reminder — Your stay at ${rem.property_name} (${rem.room_name}, Ref #${rem.reference_no}) starts tomorrow (${rem.check_in}) at 2:00 PM.`,
      link: '#reservations',
      emailSubject: `Check-in Reminder: ${rem.property_name}`
    });
  }

  return { expiredCount: expiredRows.length, remindersSent: reminders.length };
}

function startScheduler() {
  runScheduledJobs(true).catch((err) => console.error('Scheduler initial run error:', err));
  return setInterval(() => {
    runScheduledJobs(true).catch((err) => console.error('Scheduler tick error:', err));
  }, 5 * 60 * 1000);
}

module.exports = { runScheduledJobs, startScheduler };
