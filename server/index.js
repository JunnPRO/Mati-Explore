require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { initDatabase, getEngineName } = require('./config/db');
const { seedDatabase } = require('../database/seed');
const { apiLimiter } = require('./middleware/rateLimiter');
const { startScheduler } = require('./services/schedulerService');

const authRoutes = require('./routes/auth');
const dashboardRoutes = require('./routes/dashboard');
const destinationRoutes = require('./routes/destinations');
const propertyRoutes = require('./routes/properties');
const reservationRoutes = require('./routes/reservations');
const itineraryRoutes = require('./routes/itineraries');
const reviewRoutes = require('./routes/reviews');
const adminRoutes = require('./routes/admin');
const notificationRoutes = require('./routes/notifications');
const photoRoutes = require('./routes/photos');

const app = express();
const PORT = Number(process.env.PORT || 3000);

// Required behind cloud reverse proxies (Render, Railway, etc.) so rate limiting reads real client IPs
app.set('trust proxy', 1);

// Security headers configured for Leaflet + OpenStreetMap Tile Usage Policy
app.use(
  helmet({
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    crossOriginEmbedderPolicy: false,
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", 'https://unpkg.com'],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://unpkg.com', 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: [
          "'self'",
          'data:',
          'blob:',
          'https://tile.openstreetmap.org',
          'https://*.tile.openstreetmap.org',
          'https://server.arcgisonline.com',
          'https://tile.opentopomap.org',
          'https://*.tile.opentopomap.org',
          'https://unpkg.com'
        ],
        connectSrc: ["'self'", 'https://unpkg.com']
      }
    }
  })
);
app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));
app.use('/api', apiLimiter);

// API Routes
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', app: 'MatiExplore', version: '1.0.0', database: getEngineName(), timestamp: new Date().toISOString() });
});
app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/destinations', destinationRoutes);
app.use('/api/properties', propertyRoutes);
app.use('/api/reservations', reservationRoutes);
app.use('/api/itineraries', itineraryRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/photos', photoRoutes);

// Static Frontend (HTML, CSS, Vanilla JS MVC)
const publicDir = path.join(__dirname, '../public');
app.use(express.static(publicDir));

// Fallback to SPA shell for unknown non-API paths
app.get('*', (req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'API endpoint not found.' });
  }
  return res.sendFile(path.join(publicDir, 'index.html'));
});

// Central error handler
app.use((err, _req, res, _next) => {
  console.error('Server error:', err.message);
  res.status(err.status || 400).json({ error: err.message || 'Unexpected server error.' });
});

async function bootstrap() {
  await initDatabase();
  await seedDatabase(false);
  startScheduler();

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`\n====================================================`);
    console.log(`  MatiExplore Local Tourism & Reservation System`);
    console.log(`  Running at: http://localhost:${PORT}`);
    console.log(`====================================================\n`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start MatiExplore server:', err);
  process.exit(1);
});
