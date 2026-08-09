import { type Request, type Response, type NextFunction } from "express";
import type { AuthUser } from "@workspace/api-zod";
import {
  clearSession,
  getSessionId,
  getSession,
} from "../lib/auth";

declare global {
  namespace Express {
    interface User extends AuthUser {}

    interface Request {
      isAuthenticated(): this is AuthedRequest;
      user?: User | undefined;
      householdId?: number;
      householdName?: string;
    }

    export interface AuthedRequest {
      user: User;
      householdId: number;
      householdName: string;
    }
  }
}

export async function authMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  req.isAuthenticated = function (this: Request) {
    return this.user != null;
  } as Request["isAuthenticated"];

  const sid = getSessionId(req);
  if (!sid) {
    next();
    return;
  }

  const session = await getSession(sid);
  // Clear sessions missing user or householdId (pre-migration sessions)
  if (!session?.user?.id || !session.householdId) {
    await clearSession(res, sid);
    next();
    return;
  }

  req.user = session.user;
  req.householdId = session.householdId;
  req.householdName = session.householdName;
  next();
}
