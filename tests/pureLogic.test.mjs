import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateNights,
  calculateReservationTotal,
  calculateAverageRating,
  calculateItineraryBudget,
  haversineDistanceKm,
  filterDestinations
} from '../public/js/utils/pureLogic.js';
import {
  validateRegistration,
  validateReservationInput,
  validateReviewInput
} from '../public/js/utils/validation.js';

test('calculateNights computes positive stay nights and rejects invalid dates', () => {
  assert.equal(calculateNights('2026-12-20', '2026-12-23'), 3);
  assert.equal(calculateNights('2026-12-23', '2026-12-23'), 0);
  assert.equal(calculateNights('2026-12-25', '2026-12-20'), 0);
});

test('calculateReservationTotal computes room rate x nights x units', () => {
  assert.equal(calculateReservationTotal(2500, 2, 1), 5000);
  assert.equal(calculateReservationTotal(1800, 3, 2), 10800);
  assert.equal(calculateReservationTotal(2500, 0, 1), 0);
});

test('calculateAverageRating excludes hidden reviews and computes 1-decimal average', () => {
  const res = calculateAverageRating([
    { rating: 5, status: 'published' },
    { rating: 4, status: 'published' },
    { rating: 1, status: 'hidden' }
  ]);
  assert.equal(res.average, 4.5);
  assert.equal(res.count, 2);
});

test('calculateItineraryBudget splits entrance fees and lodging costs accurately', () => {
  const budget = calculateItineraryBudget([
    { destination_id: 1, estimated_cost: 50 },
    { destination_id: 2, estimated_cost: 100 },
    { property_id: 1, estimated_cost: 2500 }
  ]);
  assert.equal(budget.entranceSubtotal, 150);
  assert.equal(budget.lodgingSubtotal, 2500);
  assert.equal(budget.total, 2650);
});

test('haversineDistanceKm calculates realistic distance between Dahican Beach and Subangan Museum', () => {
  const km = haversineDistanceKm(6.9125, 126.2842, 6.9554, 126.2185);
  assert.ok(km > 7 && km < 11, `Expected ~8.7 km, got ${km}`);
});

test('filterDestinations filters by keyword, category, barangay, and rating', () => {
  const sample = [
    { name: 'Dahican Beach', category_name: 'Beach', barangay: 'Brgy. Dahican', avg_rating: 4.8 },
    { name: 'Subangan Museum', category_name: 'Heritage', barangay: 'Central Mati', avg_rating: 4.4 }
  ];
  assert.equal(filterDestinations(sample, { category: 'Beach' }).length, 1);
  assert.equal(filterDestinations(sample, { search: 'museum' }).length, 1);
  assert.equal(filterDestinations(sample, { minRating: 4.6 }).length, 1);
});

test('validateRegistration enforces Philippine mobile format and RA 10173 privacy consent', () => {
  const fail = validateRegistration({
    name: 'Juan',
    email: 'juan@test.ph',
    mobile: '12345',
    password: 'Password123',
    role: 'tourist',
    privacyConsent: false
  });
  assert.equal(fail.valid, false);
  assert.ok(fail.errors.length >= 2);

  const pass = validateRegistration({
    name: 'Juan Dela Cruz',
    email: 'juan@test.ph',
    mobile: '09171234567',
    password: 'Password123',
    role: 'tourist',
    privacyConsent: true
  });
  assert.equal(pass.valid, true);
});

test('validateReservationInput and validateReviewInput enforce domain constraints', () => {
  const badRes = validateReservationInput({
    roomId: 1,
    checkIn: '2026-12-20',
    checkOut: '2026-12-22',
    guests: 5,
    units: 1,
    maxCapacity: 2
  });
  assert.equal(badRes.valid, false);

  const okReview = validateReviewInput({ rating: 5, comment: 'Wonderful Mati sunset!' });
  assert.equal(okReview.valid, true);
});
