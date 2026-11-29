import crypto from 'crypto';
import jwt from 'jsonwebtoken';

// Set JWT_SECRET in .env so logins survive a server restart.
// Without it a random secret is used and everyone is logged out on restart.
const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');
if (!process.env.JWT_SECRET) {
  console.warn('JWT_SECRET is not set in backend/.env. Logins will reset whenever the server restarts.');
}
const TOKEN_TTL = '7d';

// The token carries the user's id ("sub") and is signed so it can't be forged or edited
export const signToken = (id: unknown) => jwt.sign({ sub: String(id) }, JWT_SECRET, { expiresIn: TOKEN_TTL });

// Returns the user id inside a valid token. Throws if the token is missing, forged or expired.
export function verifyToken(token: string): string | undefined {
  const payload = jwt.verify(token, JWT_SECRET) as jwt.JwtPayload;
  return payload.sub;
}
