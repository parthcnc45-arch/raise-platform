import rateLimit from 'express-rate-limit';
import { Request, Response } from 'express';

// Global rate limiter: Applies to all API routes to prevent spam scripts & DDoS
export const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes window
  limit: 300, // Max 300 requests per 15 minutes per IP
  standardHeaders: true, // Return standard RateLimit headers
  legacyHeaders: false, // Disable X-RateLimit-* headers
  skip: (req: Request) => {
    // Do not rate limit health check or keep-alive ping endpoints
    const path = req.originalUrl || req.url || '';
    return path.includes('/health') || path.includes('/ping');
  },
  message: {
    success: false,
    message: 'Too many requests from this IP. Please try again after 15 minutes.',
  },
  handler: (_req: Request, res: Response, _next, options) => {
    res.status(options.statusCode).json(options.message);
  },
});

// Stricter rate limiter for authentication routes (login / brute force prevention)
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes window
  limit: 15, // Max 15 login attempts per 15 minutes per IP
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many login attempts from this IP. Please try again after 15 minutes.',
  },
  handler: (_req: Request, res: Response, _next, options) => {
    res.status(options.statusCode).json(options.message);
  },
});

// Dedicated limiter for magic link verification (POST /gp-applications/view/:token).
// Complements the per-application lockout stored in the database.
export const magicLinkLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes window
  limit: 100, // Max 100 verification attempts per 15 minutes per IP
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many verification attempts. Please try again later.',
  },
  handler: (_req: Request, res: Response, _next, options) => {
    res.status(options.statusCode).json(options.message);
  },
});

// Firm user writes (add / resend / remove) can send emails, so they are limited per IP.
export const gpFirmUserLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many firm user requests. Please try again in a few minutes.',
  },
  handler: (_req: Request, res: Response, _next, options) => {
    res.status(options.statusCode).json(options.message);
  },
});

// Public GP-01 "email my link" endpoint. Each request can send an email, so it is limited per IP...
export const gpAccessLinkIpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many requests. Please try again in a few minutes.',
  },
  handler: (_req: Request, res: Response, _next, options) => {
    res.status(options.statusCode).json(options.message);
  },
});

// ...and per target email address, so one inbox cannot be flooded from many IPs.
export const gpAccessLinkEmailLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 3,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req: Request) => String(req.body?.email || '').toLowerCase().trim(),
  skip: (req: Request) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(req.body?.email || '').trim()),
  validate: { keyGeneratorIpFallback: false } as any,
  message: {
    success: false,
    message: 'Too many requests for this email address. Please try again in a few minutes.',
  },
  handler: (_req: Request, res: Response, _next, options) => {
    res.status(options.statusCode).json(options.message);
  },
});

// Submitting an application sends a confirmation email, so it is limited per IP.
export const gpSubmitLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many submit attempts. Please try again in a few minutes.',
  },
  handler: (_req: Request, res: Response, _next, options) => {
    res.status(options.statusCode).json(options.message);
  },
});
