import express from 'express';
import {
  createGpApplication,
  requestGpAccessLink,
  getGpApplications,
  deleteGpApplication,
  updateGpApplication,
  getGpApplicationByMagicToken,
  inspectGpMagicToken,
  resendMagicLink,
  getGpSession,
  checkGpSessionForToken,
  logoutGpSession,
  getGpApplicationDetails,
  getGpSubmission,
  submitGpApplication,
} from '../controllers/gpApplicationController.js';
import { listFirmUsers, addFirmUser, resendFirmUserLink, removeFirmUser } from '../controllers/gpFirmUserController.js';
import { protect, authorize } from '../middleware/authMiddleware.js';
import { requireGpSession } from '../middleware/gpSessionMiddleware.js';
import { magicLinkLimiter, gpAccessLinkIpLimiter, gpAccessLinkEmailLimiter, gpFirmUserLimiter, gpSubmitLimiter } from '../middleware/rateLimiter.js';

const router = express.Router();

// Public routes (GP portal)
router.post('/view/:token', magicLinkLimiter, getGpApplicationByMagicToken as any);
// Read-only link check (never consumes the token), so scanners and previews cannot use a link up.
router.post('/view/:token/status', magicLinkLimiter, inspectGpMagicToken as any);

// GP-01: applicant requests an access link (starts a new application or continues an existing one)
router.post('/access-link', gpAccessLinkIpLimiter, gpAccessLinkEmailLimiter, requestGpAccessLink as any);

// GP session routes (httpOnly cookie issued after magic link verification)
router.get('/session', requireGpSession as any, getGpSession as any);
router.post('/session/check', requireGpSession as any, checkGpSessionForToken as any);
router.post('/session/logout', logoutGpSession as any);

// Application submission and its status (shown on the Submission Confirmation page)
router.get('/session/submission', requireGpSession as any, getGpSubmission as any);
router.post('/session/submit', gpSubmitLimiter, requireGpSession as any, submitGpApplication as any);

// Firm users: collaborators who sign in with their own magic link. Only the owner can change the list.
router.get('/session/firm-users', requireGpSession as any, listFirmUsers as any);
router.post('/session/firm-users', gpFirmUserLimiter, requireGpSession as any, addFirmUser as any);
router.post('/session/firm-users/:memberId/resend', gpFirmUserLimiter, requireGpSession as any, resendFirmUserLink as any);
router.delete('/session/firm-users/:memberId', gpFirmUserLimiter, requireGpSession as any, removeFirmUser as any);

// Admin routes: authenticated + admin / super_admin only
router.use(protect as any);
router.use(authorize('super_admin', 'admin') as any);

router.post('/', createGpApplication as any);
router.get('/', getGpApplications as any);
router.get('/:id/details', getGpApplicationDetails as any);
router.delete('/:id', deleteGpApplication as any);
router.put('/:id', updateGpApplication as any);
router.post('/:id/resend-magic-link', resendMagicLink as any);

export default router;
