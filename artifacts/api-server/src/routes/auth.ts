import { Router, type IRouter, type Request, type Response } from "express";
import {
  clearSession,
  getSessionId,
  createSession,
  SESSION_COOKIE,
  SESSION_TTL,
  type SessionData,
} from "../lib/auth";

const router: IRouter = Router();

const SHARED_USER_ID = "shared";

function setSessionCookie(res: Response, sid: string) {
  res.cookie(SESSION_COOKIE, sid, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL,
  });
}

router.get("/auth/user", (req: Request, res: Response) => {
  res.json({ authenticated: req.isAuthenticated() });
});

router.post("/auth/login", async (req: Request, res: Response) => {
  const { passphrase } = req.body ?? {};
  const expected = process.env.APP_PASSPHRASE;

  if (!passphrase || !expected || passphrase !== expected) {
    res.status(401).json({ error: "Incorrect passphrase" });
    return;
  }

  const sessionData: SessionData = {
    user: {
      id: SHARED_USER_ID,
      email: null,
      firstName: null,
      lastName: null,
      profileImageUrl: null,
    },
    access_token: "",
  };

  const sid = await createSession(sessionData);
  setSessionCookie(res, sid);
  res.json({ success: true });
});

router.post("/auth/logout", async (req: Request, res: Response) => {
  const sid = getSessionId(req);
  await clearSession(res, sid);
  res.json({ success: true });
});

export default router;
