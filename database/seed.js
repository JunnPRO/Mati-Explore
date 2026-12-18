require('dotenv').config();
const bcrypt = require('bcryptjs');
const { initDatabase, queryOne, runSql } = require('../server/config/db');

async function seedDatabase(force = false) {
  await initDatabase();

  const existingUsers = await queryOne('SELECT COUNT(*) AS count FROM users');
  if (!force && existingUsers && Number(existingUsers.count) > 0) {
    return false;
  }

  console.log('[Seed] Populating MatiExplore database with verified Mati City places...');

  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@matiexplore.ph').trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || 'Admin@123';

  const adminHash = bcrypt.hashSync(adminPassword, 10);
  const ownerHash = bcrypt.hashSync('Owner@123', 10);
  const touristHash = bcrypt.hashSync('Tourist@123', 10);
  const nowIso = new Date().toISOString();

  // 1. Seed Users
  const adminRes = await runSql(
    `INSERT INTO users (name, email, mobile, password_hash, role, status, email_verified_at, consented_at)
     VALUES (?, ?, ?, ?, 'admin', 'active', ?, ?)`,
    ['Mati Tourism Admin', adminEmail, '09171000001', adminHash, nowIso, nowIso]
  );
  const ownerRes = await runSql(
    `INSERT INTO users (name, email, mobile, password_hash, role, status, email_verified_at, consented_at)
     VALUES (?, ?, ?, ?, 'owner', 'active', ?, ?)`,
    ['Elena Santos (Resort Owner)', 'owner@matiexplore.ph', '09172000002', ownerHash, nowIso, nowIso]
  );
  const touristRes = await runSql(
    `INSERT INTO users (name, email, mobile, password_hash, role, status, email_verified_at, consented_at)
     VALUES (?, ?, ?, ?, 'tourist', 'active', ?, ?)`,
    ['Marco Reyes', 'tourist@matiexplore.ph', '09173000003', touristHash, nowIso, nowIso]
  );
  const tourist2Res = await runSql(
    `INSERT INTO users (name, email, mobile, password_hash, role, status, email_verified_at, verification_token, consented_at)
     VALUES (?, ?, ?, ?, 'tourist', 'active', NULL, 'VERIFY26', ?)`,
    ['Clarisse Dizon', 'newtourist@matiexplore.ph', '09174000004', touristHash, nowIso]
  );

  const adminId = adminRes.lastInsertRowid;
  const ownerId = ownerRes.lastInsertRowid;
  const touristId = touristRes.lastInsertRowid;
  const tourist2Id = tourist2Res.lastInsertRowid;

  // 2. Seed Categories
  const categoryNames = ['Beach', 'Nature', 'Viewpoint', 'Heritage'];
  const catIds = {};
  for (const name of categoryNames) {
    const r = await runSql(`INSERT INTO categories (name, type) VALUES (?, 'destination')`, [name]);
    catIds[name] = r.lastInsertRowid;
  }

  // 3. Seed 5 Real Tourist Destinations in Mati City
  const destinations = [
    {
      category_id: catIds['Beach'],
      name: 'Dahican Beach',
      short_description: 'Seven-kilometer crescent shoreline famous for skimboarding, surfing, and sea turtle nesting.',
      description: 'Dahican Beach is Mati City’s crown jewel along the Pacific coast. Known for its powdery white sand, rolling waves ideal for surfing and skimboarding, and protected pawikan (sea turtle) hatchery maintained by local Amihan Boys.',
      barangay: 'Brgy. Dahican',
      latitude: 6.9125,
      longitude: 126.2842,
      hours: 'Open 24 hours (Lifeguards 6:00 AM – 6:00 PM)',
      entrance_fee: 50,
      contact: '(087) 388-3012 / Mati Tourism Desk',
      safety_notes: 'Check wave flags before swimming; strong Pacific rip currents occur during Amihan season. Do not disturb marked turtle nests.',
      image_url: '/assets/images/dahican-beach.jpg',
      is_featured: 1,
      status: 'published'
    },
    {
      category_id: catIds['Viewpoint'],
      name: 'Sleeping Dinosaur Viewpoint',
      short_description: 'Iconic panoramic overlook at Badas Point showcasing a peninsula shaped like a resting prehistoric dinosaur.',
      description: 'Located along the scenic Badas Point highway overlooking Pujada Bay in Barangay Badas, the Sleeping Dinosaur Viewpoint offers sweeping views of the dinosaur-shaped peninsula surrounded by emerald coastal waters.',
      barangay: 'Brgy. Badas',
      latitude: 6.9074,
      longitude: 126.1761,
      hours: '5:30 AM – 6:30 PM daily',
      entrance_fee: 20,
      contact: '(087) 388-4120',
      safety_notes: 'Park only in designated viewing bays along the highway. Watch out for passing vehicles when crossing to the view deck.',
      image_url: '/assets/images/sleeping-dinosaur.jpg',
      is_featured: 1,
      status: 'published'
    },
    {
      category_id: catIds['Heritage'],
      name: 'Subangan Museum',
      short_description: 'Premier heritage museum in Central Mati housing Davor the 53-foot sperm whale skeleton.',
      description: 'Subangan (meaning "East") is the provincial museum located in Central Mati. Highlights include the complete 53-foot skeleton of "Davor" the sperm whale, Mandaya cultural textiles, and rich coastal and natural history exhibits.',
      barangay: 'Central Mati',
      latitude: 6.9554,
      longitude: 126.2185,
      hours: '8:00 AM – 5:00 PM (Tuesday to Sunday)',
      entrance_fee: 100,
      contact: '(087) 811-4520',
      safety_notes: 'Flash photography is prohibited inside artifact galleries. Keep bags at the reception locker.',
      image_url: '/assets/images/subangan-museum.jpg',
      is_featured: 1,
      status: 'published'
    },
    {
      category_id: catIds['Nature'],
      name: 'Pujada Island',
      short_description: 'Unspoiled island sanctuary inside Pujada Bay with twin white sandbars and vibrant coral reefs.',
      description: 'Accessible by pumpboat from Sitio Batiano in Barangay Tamisan, Pujada Island is the largest island in Pujada Bay—featuring crystal-clear snorkeling lagoons, powdery sandbars, and serene picnic coves.',
      barangay: 'Brgy. Tamisan',
      latitude: 6.7894,
      longitude: 126.2650,
      hours: '7:00 AM – 4:30 PM (Boat departures from Brgy. Tamisan)',
      entrance_fee: 75,
      contact: '(087) 388-3551',
      safety_notes: 'Always wear life vests during boat transfers. Bring reef-safe sunscreen and pack out all waste.',
      image_url: '/assets/images/pujada-island.jpg',
      is_featured: 1,
      status: 'published'
    },
    {
      category_id: catIds['Viewpoint'],
      name: 'Mati City Baywalk & Park',
      short_description: 'Breezy waterfront promenade famous for golden-hour sunsets, local street food, and Pujada Bay views.',
      description: 'The Mati City Baywalk lines the northern shore of Pujada Bay in Central Mati. Families and travelers gather every afternoon for jogging, empanada stalls, and panoramic views of the bay.',
      barangay: 'Central Mati',
      latitude: 6.9511,
      longitude: 126.2152,
      hours: 'Open 24 hours (Food kiosks 4:00 PM – 10:00 PM)',
      entrance_fee: 0,
      contact: '(087) 388-3000',
      safety_notes: 'Keep personal belongings secure in crowded evening food areas and dispose of trash in color-coded bins.',
      image_url: '/assets/images/mati-baywalk.jpg',
      is_featured: 1,
      status: 'published'
    }
  ];

  const destIds = [];
  for (const d of destinations) {
    const r = await runSql(
      `INSERT INTO destinations (category_id, name, short_description, description, barangay, latitude, longitude, hours, entrance_fee, contact, safety_notes, image_url, is_featured, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [d.category_id, d.name, d.short_description, d.description, d.barangay, d.latitude, d.longitude, d.hours, d.entrance_fee, d.contact, d.safety_notes, d.image_url, d.is_featured, d.status]
    );
    destIds.push(r.lastInsertRowid);
  }

  // 4. Seed 3 Real Mati City Accommodations (Total = 5 Destinations + 3 Accommodations = 8 Places)
  const prop1 = (await runSql(
    `INSERT INTO properties (owner_id, name, description, address, barangay, latitude, longitude, contact, amenities, permit_file, policy, image_url, approval_status, approval_remarks)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Approved', 'Verified Mati City Business Permit 2026-0142')`,
    [
      ownerId,
      'Dahican Beach Resort and Spa',
      'Coastal villa resort along Dahican-Bobon Road featuring ocean-view villas, an infinity pool, beachfront access, and relaxing spa amenities. (Sample Student Project Listing)',
      'Dahican-Bobon Road, Brgy. Bobon, Mati City',
      'Brgy. Bobon',
      6.8980,
      126.2860,
      '0917-200-0002',
      'Beachfront Access, Infinity Pool, Free Wi-Fi, Spa, Free Parking, Restaurant',
      'permit-dahican-resort-2026.pdf',
      'Free cancellation up to 48 hours before check-in. Pay directly at the resort reception upon arrival.',
      '/assets/images/dahican-resort-spa.jpg'
    ]
  )).lastInsertRowid;

  const prop2 = (await runSql(
    `INSERT INTO properties (owner_id, name, description, address, barangay, latitude, longitude, contact, amenities, permit_file, policy, image_url, approval_status, approval_remarks)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Approved', 'Verified Mati City Hotel & Restaurant Permit')`,
    [
      ownerId,
      "Honey's Hotel and Restaurant",
      'Centrally located, traveler-friendly hotel in Barangay Matiao near Davao Oriental State University and Mati proper, paired with a popular local Filipino restaurant. (Sample Student Project Listing)',
      'National Highway, Brgy. Matiao, Mati City',
      'Brgy. Matiao',
      6.9447,
      126.2357,
      '(087) 388-4052',
      'Air Conditioning, Wi-Fi, On-Site Filipino Restaurant, 24/7 Front Desk, Parking',
      'permit-honeys-hotel-2026.pdf',
      'Free cancellation up to 24 hours before check-in. Standard check-in 2:00 PM; check-out 12:00 NN. Pay directly at hotel front desk.',
      '/assets/images/honeys-hotel.jpg'
    ]
  )).lastInsertRowid;

  const prop3 = (await runSql(
    `INSERT INTO properties (owner_id, name, description, address, barangay, latitude, longitude, contact, amenities, permit_file, policy, image_url, approval_status, approval_remarks)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Approved', 'Verified Coastal Resort Permit')`,
    [
      ownerId,
      'Blue Bless Beach Resort',
      'Family-friendly seaside resort in Sitio Pitugo, Barangay Bobon offering overnight rooms, overwater boardwalk cottages, turquoise swimming cove, and sunrise views. (Sample Student Project Listing)',
      'Sitio Pitugo, Brgy. Bobon, Mati City',
      'Brgy. Bobon',
      6.8759,
      126.2880,
      '0917-554-8821',
      'Overwater Cottages, Turquoise Cove, Dining Area, Convenience Store, Free Parking',
      'permit-bluebless-2026.pdf',
      'Free cancellation up to 48 hours prior to check-in. Pay directly at property upon arrival.',
      '/assets/images/blue-bless-beach.jpg'
    ]
  )).lastInsertRowid;

  // 5. Seed Rooms
  const room1 = (await runSql(
    `INSERT INTO rooms (property_id, name, capacity, price_per_night, quantity, amenities, status)
     VALUES (?, 'Oceanview Pool Villa', 2, 3500, 4, 'Queen Bed, AC, Balcony, Pool Access, Hot Shower', 'active')`,
    [prop1]
  )).lastInsertRowid;
  await runSql(
    `INSERT INTO rooms (property_id, name, capacity, price_per_night, quantity, amenities, status)
     VALUES (?, 'Family Beachfront Villa', 6, 6500, 2, '3 Double Beds, Living Area, Veranda, AC', 'active')`,
    [prop1]
  );
  const room3 = (await runSql(
    `INSERT INTO rooms (property_id, name, capacity, price_per_night, quantity, amenities, status)
     VALUES (?, 'Standard Twin Room', 2, 1600, 5, '2 Single Beds, AC, Wi-Fi, Cable TV, Private Bath', 'active')`,
    [prop2]
  )).lastInsertRowid;
  await runSql(
    `INSERT INTO rooms (property_id, name, capacity, price_per_night, quantity, amenities, status)
     VALUES (?, 'Family Matiao Suite', 4, 2800, 2, '2 Queen Beds, AC, Dining Access, Work Desk', 'active')`,
    [prop2]
  );
  const room5 = (await runSql(
    `INSERT INTO rooms (property_id, name, capacity, price_per_night, quantity, amenities, status)
     VALUES (?, 'Seaside Cottage Room', 4, 2200, 3, '2 Double Beds, AC, Boardwalk Cottage Access, Sea Breeze Deck', 'active')`,
    [prop3]
  )).lastInsertRowid;

  // 6. Seed Room Block
  const futureDate = (daysAhead) => {
    const d = new Date();
    d.setDate(d.getDate() + daysAhead);
    return d.toISOString().slice(0, 10);
  };
  await runSql(
    `INSERT INTO room_blocks (room_id, start_date, end_date, units_blocked, reason)
     VALUES (?, ?, ?, 1, 'Routine AC & villa maintenance')`,
    [room1, futureDate(20), futureDate(22)]
  );

  // 7. Seed Reservations
  const in24h = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
  const completedRes = (await runSql(
    `INSERT INTO reservations (reference_no, user_id, room_id, check_in, check_out, guests, units, total, status, notes, expires_at)
     VALUES ('ME-2026-0101', ?, ?, ?, ?, 2, 1, 7000, 'Completed', 'Early check-in requested', ?)`,
    [touristId, room1, futureDate(-12), futureDate(-10), nowIso]
  )).lastInsertRowid;

  await runSql(
    `INSERT INTO reservations (reference_no, user_id, room_id, check_in, check_out, guests, units, total, status, notes, expires_at)
     VALUES ('ME-2026-0142', ?, ?, ?, ?, 2, 1, 3200, 'Confirmed', 'Arriving around 2:00 PM from Davao City', ?)`,
    [touristId, room3, futureDate(5), futureDate(7), in24h]
  );

  await runSql(
    `INSERT INTO reservations (reference_no, user_id, room_id, check_in, check_out, guests, units, total, status, notes, expires_at)
     VALUES ('ME-2026-0158', ?, ?, ?, ?, 3, 1, 4400, 'Pending', 'Requesting seaside cottage near boardwalk', ?)`,
    [touristId, room5, futureDate(12), futureDate(14), in24h]
  );

  // 8. Seed Sample Itinerary
  const itinId = (await runSql(
    `INSERT INTO itineraries (user_id, title, start_date, end_date)
     VALUES (?, '3-Day Mati Beach & Heritage Getaway', ?, ?)`,
    [touristId, futureDate(5), futureDate(7)]
  )).lastInsertRowid;

  await runSql(
    `INSERT INTO itinerary_items (itinerary_id, destination_id, property_id, day_no, start_time, sort_order, notes, estimated_cost)
     VALUES (?, ?, NULL, 1, '08:00', 1, 'Morning skimboarding & beach breakfast', 50)`,
    [itinId, destIds[0]]
  );
  await runSql(
    `INSERT INTO itinerary_items (itinerary_id, destination_id, property_id, day_no, start_time, sort_order, notes, estimated_cost)
     VALUES (?, NULL, ?, 1, '14:00', 2, "Check-in at Honey's Hotel and Restaurant", 1600)`,
    [itinId, prop2]
  );
  await runSql(
    `INSERT INTO itinerary_items (itinerary_id, destination_id, property_id, day_no, start_time, sort_order, notes, estimated_cost)
     VALUES (?, ?, NULL, 2, '09:00', 1, 'Photo stop at Sleeping Dinosaur overlook in Brgy. Badas', 20)`,
    [itinId, destIds[1]]
  );
  await runSql(
    `INSERT INTO itinerary_items (itinerary_id, destination_id, property_id, day_no, start_time, sort_order, notes, estimated_cost)
     VALUES (?, ?, NULL, 2, '13:30', 2, 'Guided museum tour to see Davor the sperm whale', 100)`,
    [itinId, destIds[2]]
  );

  // 9. Seed Reviews & 1 Flagged Review for Admin Moderation
  await runSql(
    `INSERT INTO reviews (user_id, destination_id, rating, comment, status)
     VALUES (?, ?, 5, 'Unbelievable turquoise waves and super friendly local skimboard instructors! Sunrise here is unmatched.', 'published')`,
    [touristId, destIds[0]]
  );
  await runSql(
    `INSERT INTO reviews (user_id, destination_id, rating, comment, status)
     VALUES (?, ?, 5, 'Best quick stopover along Badas Point before entering Mati proper. Clear view of the dinosaur silhouette in the morning.', 'published')`,
    [touristId, destIds[1]]
  );
  await runSql(
    `INSERT INTO reviews (user_id, destination_id, rating, comment, status)
     VALUES (?, ?, 4, 'Well-curated exhibits and air-conditioned halls. Seeing Davor up close was unforgettable!', 'published')`,
    [touristId, destIds[2]]
  );
  const flaggedRevId = (await runSql(
    `INSERT INTO reviews (user_id, destination_id, rating, comment, status)
     VALUES (?, ?, 2, 'Spam promo link test - buy cheap gadgets here instead of visiting!', 'published')`,
    [tourist2Id, destIds[3]]
  )).lastInsertRowid;
  await runSql(
    `INSERT INTO review_reports (review_id, user_id, reason, status)
     VALUES (?, ?, 'Contains spam / off-topic promotional text unrelated to Pujada Island.', 'open')`,
    [flaggedRevId, touristId]
  );
  await runSql(
    `INSERT INTO reviews (user_id, property_id, reservation_id, rating, comment, status)
     VALUES (?, ?, ?, 5, 'Clean oceanview villa along Dahican-Bobon Road with an inviting infinity pool and smooth check-in.', 'published')`,
    [touristId, prop1, completedRes]
  );

  // 10. Seed Announcements
  await runSql(
    `INSERT INTO announcements (admin_id, title, body)
     VALUES (?, 'Mati Bay Coastal Cleanup & Eco-Tourism Weekend', 'Join the Mati City Tourism Office this Saturday at 6:00 AM along Dahican Beach for our monthly coastal cleanup and pawikan conservation briefing.')`,
    [adminId]
  );
  await runSql(
    `INSERT INTO announcements (admin_id, title, body)
     VALUES (?, 'Subangan Museum Holiday Schedule Advisory', 'Subangan Museum will operate extended visiting hours (8:00 AM – 6:00 PM) throughout the December holiday break. Group tours of 15+ may call ahead.')`,
    [adminId]
  );
  await runSql(
    `INSERT INTO announcements (admin_id, title, body)
     VALUES (?, 'Amihan Wave Safety Advisory for Dahican Beach', 'Moderate to strong northeast winds are expected this week. Visitors are advised to swim only in lifeguard-monitored zones.')`,
    [adminId]
  );

  // 11. Seed Notifications
  await runSql(
    `INSERT INTO notifications (user_id, type, message, link)
     VALUES (?, 'reservation', "Reservation #ME-2026-0142 Confirmed — Honey's Hotel and Restaurant", '#reservations')`,
    [touristId]
  );
  await runSql(
    `INSERT INTO notifications (user_id, type, message, link)
     VALUES (?, 'announcement', 'Tourism Advisory — Mati Bay Coastal Cleanup this Saturday at 6:00 AM', '#dashboard')`,
    [touristId]
  );
  await runSql(
    `INSERT INTO notifications (user_id, type, message, link)
     VALUES (?, 'reservation', 'New Pending reservation request #ME-2026-0158 for Blue Bless Beach Resort (respond within 24h).', '#owner')`,
    [ownerId]
  );
  await runSql(
    `INSERT INTO notifications (user_id, type, message, link, read_at)
     VALUES (?, 'approval', 'Property Approval — Your accommodation Dahican Beach Resort and Spa has been approved.', '#owner', ?)`,
    [ownerId, nowIso]
  );

  // 12. Seed Activity Logs
  await runSql(
    `INSERT INTO activity_logs (user_id, action, target_type, target_id, details)
     VALUES (?, 'APPROVE_PROPERTY', 'property', ?, 'Verified Mati City Business Permit 2026-0142')`,
    [adminId, prop1]
  );
  await runSql(
    `INSERT INTO activity_logs (user_id, action, target_type, target_id, details)
     VALUES (?, 'PUBLISH_ANNOUNCEMENT', 'announcement', 1, 'Posted Mati Bay Coastal Cleanup advisory')`,
    [adminId]
  );

  console.log('[Seed] MatiExplore database seeded successfully (5 destinations + 3 accommodations = 8 Mati City places).');
  return true;
}

if (require.main === module) {
  seedDatabase(false)
    .then((seeded) => {
      if (!seeded) console.log('[Seed] Database already contains data.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('[Seed] Failed:', err);
      process.exit(1);
    });
}

module.exports = { seedDatabase };
