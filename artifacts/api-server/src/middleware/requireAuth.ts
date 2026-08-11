import { type Request, type Response, type NextFunction } from "express";

/**
 * Middleware that enforces an active authenticated session.
 *
 * Apply this to any router (or route) that must not be reachable by
 * unauthenticated users. The global `authMiddleware` already populates
 * `req.user` and `req.householdId` when a valid session exists — this
 * guard simply rejects requests where that didn't happen.
 *
 * Usage in a router:
 *   router.use(requireAuth);
 *
 * Or per-route:
 *   router.get("/secret", requireAuth, handler);
 */
export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  next();
}
