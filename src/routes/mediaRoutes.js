const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const db = require('../database/db');
const { authenticateAdmin, requirePermission, auditLog } = require('../middleware/auth');

const UPLOAD_DIR = path.join(__dirname, '../../public/uploads');
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

// Multer storage
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const cleanName = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '_');
    cb(null, `${Date.now()}_${cleanName}${ext}`);
  }
});

// File validation
const fileFilter = (req, file, cb) => {
  const allowedMimes = [
    'image/jpeg', 'image/png', 'image/webp', 'image/gif',
    'video/mp4', 'video/quicktime',
    'audio/mpeg', 'audio/ogg', 'audio/wav',
    'application/pdf', 'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'text/plain'
  ];

  if (allowedMimes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error(`Unsupported file type: ${file.mimetype}. Allowed: Images, Videos, Audio, PDFs, Docs.`));
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 50 * 1024 * 1024 } // 50MB max
});

router.use(authenticateAdmin);

/**
 * GET /api/media
 */
router.get('/', requirePermission('manage_media'), (req, res) => {
  const { category, q } = req.query;
  const mediaList = db.getMediaList({ category, q });
  res.json({ success: true, count: mediaList.length, media: mediaList });
});

/**
 * POST /api/media/upload
 */
router.post('/upload', requirePermission('manage_media'), upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, error: 'No file uploaded' });
  }

  let category = 'document';
  if (req.file.mimetype.startsWith('image/')) category = 'image';
  else if (req.file.mimetype.startsWith('video/')) category = 'video';
  else if (req.file.mimetype.startsWith('audio/')) category = 'audio';

  const relativeUrl = `/uploads/${req.file.filename}`;

  const media = db.createMedia({
    filename: req.file.filename,
    originalName: req.file.originalname,
    mimeType: req.file.mimetype,
    fileSize: req.file.size,
    filePath: req.file.path,
    url: relativeUrl,
    category
  });

  auditLog(req, 'MEDIA_UPLOADED', 'media', media.id, null, { filename: req.file.filename, size: req.file.size });

  res.status(201).json({
    success: true,
    message: 'File uploaded successfully',
    media
  });
});

/**
 * DELETE /api/media/:id
 */
router.delete('/:id', requirePermission('manage_media'), (req, res) => {
  const item = db.get('SELECT * FROM media WHERE id = ?', [req.params.id]);
  if (!item) return res.status(404).json({ success: false, error: 'Media not found' });

  db.deleteMedia(req.params.id);

  // Safely remove file from disk if exists
  if (item.file_path && fs.existsSync(item.file_path)) {
    try { fs.unlinkSync(item.file_path); } catch (e) {}
  }

  auditLog(req, 'MEDIA_DELETED', 'media', req.params.id);
  res.json({ success: true, message: 'Media removed' });
});

module.exports = router;
