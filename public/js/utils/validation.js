/**
 * MatiExplore Input Validation Helpers (Activity 2)
 */
import { calculateNights } from './pureLogic.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PH_MOBILE_RE = /^(09|\+639)\d{9}$/;

export function validateRegistration({ name, email, mobile, password, role, privacyConsent }) {
  const errors = [];
  if (!name || name.trim().length < 2) errors.push('Full name must be at least 2 characters.');
  if (!email || !EMAIL_RE.test(email.trim())) errors.push('Please enter a valid email address.');
  const cleanMobile = String(mobile || '').replace(/[\s-]/g, '');
  if (!PH_MOBILE_RE.test(cleanMobile)) {
    errors.push('Mobile number must follow Philippine format (e.g., 09171234567 or +639171234567).');
  }
  if (!password || password.length < 8) errors.push('Password must be at least 8 characters long.');
  if (!['tourist', 'owner'].includes(role)) errors.push('Select Tourist or Accommodation Owner.');
  if (!privacyConsent) errors.push('You must agree to the Data Privacy Notice (RA 10173).');
  return { valid: errors.length === 0, errors };
}

export function validateReservationInput({ roomId, checkIn, checkOut, guests, units, maxCapacity }) {
  const errors = [];
  if (!roomId) errors.push('Please choose an accommodation room.');
  const nights = calculateNights(checkIn, checkOut);
  if (nights <= 0) errors.push('Check-out date must be after check-in date.');
  const u = Number(units);
  const g = Number(guests);
  if (!Number.isInteger(u) || u < 1) errors.push('Units must be at least 1.');
  if (!Number.isInteger(g) || g < 1) errors.push('Guest count must be at least 1.');
  if (maxCapacity && g > maxCapacity * u) {
    errors.push(`Guest count exceeds room capacity (${maxCapacity * u} max).`);
  }
  return { valid: errors.length === 0, errors, nights };
}

export function validateReviewInput({ rating, comment }) {
  const errors = [];
  const r = Number(rating);
  if (!Number.isInteger(r) || r < 1 || r > 5) errors.push('Select a star rating from 1 to 5.');
  if (!comment || comment.trim().length < 5) errors.push('Review comment must be at least 5 characters.');
  return { valid: errors.length === 0, errors };
}

export function validateItineraryInput({ title, startDate, endDate }) {
  const errors = [];
  if (!title || title.trim().length < 3) errors.push('Trip title must be at least 3 characters.');
  if (!startDate || !endDate) errors.push('Start and end dates are required.');
  if (startDate && endDate && endDate < startDate) errors.push('End date cannot be earlier than start date.');
  return { valid: errors.length === 0, errors };
}
