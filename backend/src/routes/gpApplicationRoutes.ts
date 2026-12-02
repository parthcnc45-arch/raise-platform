import express from 'express';
import gpFormRoutes from './gpFormRoutes.js';
import {
  requestGpAccessLink,
  getGpApplicationByMagicToken,
  inspectGpMagicToken,
  getGpSession,
  checkGpSessionForToken,
  logoutGpSession,
  getGpSubmission,
} from '../controllers/gpApplicationController.js';
import { listFirmUsers, addFirmUser, resendFirmUserLink, removeFirmUser } from '../controllers/gpFirmUserController.js';
import { requireGpSession } from '../middleware/gpSessionMiddleware.js';
import { magicLinkLimiter, gpAccessLinkIpLimiter, gpAccessLinkEmailLimiter, gpFirmUserLimiter } from '../middleware/rateLimiter.js';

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
router.use('/session', gpFormRoutes);

// Firm users: collaborators who sign in with their own magic link. Only the owner can change the list.
router.get('/session/firm-users', requireGpSession as any, listFirmUsers as any);
router.post('/session/firm-users', gpFirmUserLimiter, requireGpSession as any, addFirmUser as any);
router.post('/session/firm-users/:memberId/resend', gpFirmUserLimiter, requireGpSession as any, resendFirmUserLink as any);
router.delete('/session/firm-users/:memberId', gpFirmUserLimiter, requireGpSession as any, removeFirmUser as any);

export default router;
