import path from 'node:path';
import multer from 'multer';
import { AppError } from './errorHandler.js';

const ALLOWED_EXTENSIONS = new Set(['.csv', '.xlsx', '.json']);
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB

const storage = multer.memoryStorage();

function fileFilter(_req, file, cb) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return cb(
      new AppError(
        `Unsupported file type "${ext || 'unknown'}". Allowed formats: CSV, XLSX, JSON.`,
        400,
        'UNSUPPORTED_FILE_TYPE'
      )
    );
  }
  cb(null, true);
}

const uploader = multer({
  storage,
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
    files: 1,
  },
  fileFilter,
});

export function uploadSingleDataset(req, res, next) {
  uploader.single('file')(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(
          new AppError('File exceeds the 25MB upload limit.', 400, 'FILE_TOO_LARGE')
        );
      }
      return next(new AppError(err.message, 400, 'UPLOAD_ERROR'));
    }
    if (err) return next(err);

    // Basic integrity & magic-byte validation for uploaded files
    if (req.file) {
      if (!req.file.buffer || req.file.buffer.length === 0) {
        return next(new AppError('Uploaded file is empty.', 400, 'EMPTY_FILE'));
      }
      const ext = path.extname(req.file.originalname || '').toLowerCase();
      if (ext === '.xlsx') {
        const sig = req.file.buffer.subarray(0, 4);
        const isZip = sig[0] === 0x50 && sig[1] === 0x4b && (sig[2] === 0x03 || sig[2] === 0x05 || sig[2] === 0x07);
        if (!isZip) {
          return next(
            new AppError('Invalid .xlsx file signature. Please upload a genuine Excel workbook.', 400, 'INVALID_FILE_SIGNATURE')
          );
        }
      }
    }
    next();
  });
}
