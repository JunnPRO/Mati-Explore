/**
 * MatiExplore Pure Client-Side Logic (Activity 2)
 * Zero side effects, deterministic outputs, unit-tested in tests/pureLogic.test.js.
 */

export function calculateNights(checkIn, checkOut) {
  if (!checkIn || !checkOut) return 0;
  const start = new Date(`${checkIn}T00:00:00Z`);
  const end = new Date(`${checkOut}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 0;
  const diffDays = Math.round((end - start) / (1000 * 60 * 60 * 24));
  return diffDays > 0 ? diffDays : 0;
}

export function calculateReservationTotal(pricePerNight, nights, units = 1) {
  const rate = Number(pricePerNight) || 0;
  const n = Number(nights) || 0;
  const u = Number(units) || 0;
  if (rate < 0 || n <= 0 || u <= 0) return 0;
  return Number((rate * n * u).toFixed(2));
}

export function calculateAverageRating(reviews = []) {
  const published = reviews.filter((r) => !r.status || r.status === 'published');
  if (published.length === 0) return { average: null, count: 0 };
  const sum = published.reduce((acc, item) => acc + Number(item.rating || 0), 0);
  return {
    average: Number((sum / published.length).toFixed(1)),
    count: published.length
  };
}

export function calculateItineraryBudget(items = []) {
  const entranceSubtotal = items
    .filter((item) => Boolean(item.destination_id))
    .reduce((sum, item) => sum + (Number(item.estimated_cost) || 0), 0);

  const lodgingSubtotal = items
    .filter((item) => Boolean(item.property_id))
    .reduce((sum, item) => sum + (Number(item.estimated_cost) || 0), 0);

  return {
    entranceSubtotal: Number(entranceSubtotal.toFixed(2)),
    lodgingSubtotal: Number(lodgingSubtotal.toFixed(2)),
    total: Number((entranceSubtotal + lodgingSubtotal).toFixed(2))
  };
}

export function haversineDistanceKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
}

export function findNearbyPlaces(target, candidates = [], limit = 4) {
  if (!target || target.latitude === undefined || target.longitude === undefined) return [];
  return candidates
    .filter((place) => !(place.type === target.type && place.id === target.id))
    .map((place) => ({
      ...place,
      distanceKm: haversineDistanceKm(
        Number(target.latitude),
        Number(target.longitude),
        Number(place.latitude),
        Number(place.longitude)
      )
    }))
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, limit);
}

export function filterDestinations(destinations = [], criteria = {}) {
  const { search = '', category = 'All', barangay = 'All', minRating = 0 } = criteria;
  const q = search.trim().toLowerCase();
  const threshold = Number(minRating) || 0;

  return destinations.filter((d) => {
    const matchesSearch =
      !q ||
      d.name.toLowerCase().includes(q) ||
      (d.category_name || '').toLowerCase().includes(q) ||
      (d.barangay || '').toLowerCase().includes(q) ||
      (d.short_description || '').toLowerCase().includes(q);

    const matchesCategory = !category || category === 'All' || d.category_name === category;
    const matchesBarangay = !barangay || barangay === 'All' || d.barangay === barangay;
    const matchesRating = threshold <= 0 || Number(d.avg_rating || 0) >= threshold;

    return matchesSearch && matchesCategory && matchesBarangay && matchesRating;
  });
}

export function getRemainingHours(expiresAtIso, nowMs = Date.now()) {
  if (!expiresAtIso) return 0;
  const diffMs = new Date(expiresAtIso).getTime() - nowMs;
  if (Number.isNaN(diffMs) || diffMs <= 0) return 0;
  return Number((diffMs / (1000 * 60 * 60)).toFixed(1));
}
