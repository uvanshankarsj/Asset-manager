import { Request, Response, NextFunction } from 'express';
import { verifyToken } from '../services/tokens';

declare global {
  // Extending Express's Request type can only be done through its namespace
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

// Lets the request through only with a valid "Authorization: Bearer <token>" header,
// and puts the logged-in user's id on req.userId for the route to filter by
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  try {
    req.userId = verifyToken(token);
    return next();
  } catch {
    return res.status(401).json({ success: false, message: 'Please log in.' });
  }
}
