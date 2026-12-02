import express, { type ErrorRequestHandler, type RequestHandler } from 'express';
import rateLimit from 'express-rate-limit';
import { requireGpSession } from '../middleware/gpSessionMiddleware.js';
import { getDraft, getFile, removeFile, saveStep, submitForm, uploadFile } from '../controllers/gpFormController.js';
import { FormRequestError } from '../services/gpFormFields.js';

const router = express.Router();
const readDeck = express.raw({ type: 'application/pdf', limit: '20mb', inflate: false });
const readImage = express.raw({ type: ['image/png', 'image/jpeg', 'image/webp'], limit: '5mb', inflate: false });
const readFile: RequestHandler = (req, res, next) => {
  const parser = req.params.kind === 'deck' ? readDeck : readImage;
  parser(req, res, next);
};
const uploadLimit = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false,
  message: { success: false, message: 'Too many uploads. Please try again later.' },
});
const noCache: RequestHandler = (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); };

router.get('/draft', noCache, requireGpSession, getDraft);
router.put('/draft/steps/:step', noCache, requireGpSession, saveStep);
router.post('/submit', noCache, requireGpSession, submitForm);
router.put('/files/:kind', noCache, requireGpSession, uploadLimit, readFile, uploadFile);
router.get('/files/:kind', noCache, requireGpSession, getFile);
router.delete('/files/:kind', noCache, requireGpSession, removeFile);

const handleError: ErrorRequestHandler = (err, _req, res, next) => {
  if (err instanceof FormRequestError) {
    res.status(err.status).json({ success: false, message: err.message });
  } else if (err.type === 'entity.too.large' || err.type === 'encoding.unsupported') {
    res.status(err.status).json({ success: false, message: 'Send uncompressed files up to 20 MiB for a deck or 5 MiB for an image.' });
  } else {
    next(err);
  }
};
router.use(handleError);
export default router;
