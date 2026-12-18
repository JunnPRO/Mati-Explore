const multer = require('multer');

const ALLOWED_IMAGE_MIME = ['image/jpeg', 'image/png', 'image/webp'];
const ALLOWED_PERMIT_MIME = ['application/pdf', ...ALLOWED_IMAGE_MIME];

// Memory storage -> persisted safely in SQLite / Supabase PostgreSQL
// so uploaded photos and permits never disappear on ephemeral cloud disks (Render Free).
const permitUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_PERMIT_MIME.includes(file.mimetype)) cb(null, true);
    else cb(new Error('Invalid permit file type. Only PDF, JPG, PNG, and WEBP up to 5MB are allowed.'));
  }
});

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_IMAGE_MIME.includes(file.mimetype)) cb(null, true);
    else cb(new Error('Invalid photo type. Only JPG, PNG, and WEBP images up to 5MB are allowed.'));
  }
});

const propertyUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.fieldname === 'photo') {
      if (ALLOWED_IMAGE_MIME.includes(file.mimetype)) return cb(null, true);
      return cb(new Error('Invalid cover photo type. Only JPG, PNG, and WEBP images up to 5MB are allowed.'));
    }
    if (ALLOWED_PERMIT_MIME.includes(file.mimetype)) return cb(null, true);
    return cb(new Error('Invalid permit file type. Only PDF, JPG, PNG, and WEBP up to 5MB are allowed.'));
  }
}).fields([
  { name: 'permit', maxCount: 1 },
  { name: 'photo', maxCount: 1 }
]);

module.exports = { permitUpload, imageUpload, propertyUpload };
