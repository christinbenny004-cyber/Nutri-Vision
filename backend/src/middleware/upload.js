const multer = require('multer');
const path = require('path');
const fs = require('fs');

const MIME_TO_EXT = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const defaultUploadDir = path.join(__dirname, '..', '..', 'uploads');

const createUpload = (uploadDir = defaultUploadDir) => {
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }

  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => {
      cb(null, uploadDir);
    },
    filename: (_req, file, cb) => {
      const mime = String(file.mimetype || '').toLowerCase();
      const safeExt = MIME_TO_EXT[mime] || '.jpg';
      const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
      cb(null, `meal-${uniqueSuffix}${safeExt}`);
    },
  });

  const fileFilter = (_req, file, cb) => {
    const mime = String(file.mimetype || '').toLowerCase();
    if (Object.prototype.hasOwnProperty.call(MIME_TO_EXT, mime)) {
      cb(null, true);
    } else {
      const err = new Error(
        `Unsupported file format '${file.mimetype}'. Only JPEG, PNG, and WebP are allowed.`
      );
      err.status = 400;
      cb(err, false);
    }
  };

  return multer({
    storage,
    limits: {
      fileSize: 15 * 1024 * 1024, // 15 MB
    },
    fileFilter,
  });
};

const defaultUpload = createUpload(defaultUploadDir);
defaultUpload.createUpload = createUpload;
defaultUpload.MIME_TO_EXT = MIME_TO_EXT;

module.exports = defaultUpload;
