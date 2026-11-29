import bcrypt from 'bcryptjs';
import { Router, Request, Response } from 'express';
import { AuthUser, publicUser } from '../models/User';
import { requireAuth } from '../middleware/requireAuth';
import { signToken } from '../services/tokens';

// Mounted at /api/auth. Register and login are open, the rest need a token.
export const authRouter = Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

authRouter.post('/register', async (req: Request, res: Response) => {
  try {
    const { name, email, password } = req.body ?? {};
    if (!name || !email || !password) {
      return res.status(400).json({ success: false, message: 'Name, email and password are required.' });
    }
    if (!EMAIL_RE.test(String(email))) {
      return res.status(400).json({ success: false, message: 'Enter a valid email address.' });
    }
    if (String(password).length < 8) {
      return res.status(400).json({ success: false, message: 'Password must be at least 8 characters.' });
    }
    if (await AuthUser.findOne({ email: String(email).toLowerCase().trim() })) {
      return res.status(409).json({ success: false, message: 'An account with this email already exists.' });
    }
    const passwordHash = await bcrypt.hash(String(password), 10);
    const user = await AuthUser.create({ name, email, passwordHash });
    return res.status(201).json({ success: true, token: signToken(user._id), user: publicUser(user) });
  } catch (error) {
    console.error('API Error:', error);
    return res.status(500).json({ success: false, message: 'Server error while creating account.' });
  }
});

authRouter.post('/login', async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body ?? {};
    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required.' });
    }
    const user = await AuthUser.findOne({ email: String(email).toLowerCase().trim() });
    // Same message for unknown email and wrong password so emails can't be probed
    if (!user || !(await bcrypt.compare(String(password), user.passwordHash))) {
      return res.status(401).json({ success: false, message: 'Incorrect email or password.' });
    }
    return res.json({ success: true, token: signToken(user._id), user: publicUser(user) });
  } catch (error) {
    console.error('API Error:', error);
    return res.status(500).json({ success: false, message: 'Server error while logging in.' });
  }
});

authRouter.get('/me', requireAuth, async (req: Request, res: Response) => {
  const user = await AuthUser.findById(req.userId);
  if (!user) return res.status(401).json({ success: false, message: 'Please log in.' });
  return res.json({ user: publicUser(user) });
});

// The browser shrinks the picture to a small JPEG before sending it, so this only has to guard against abuse
const AVATAR_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_AVATAR_CHARS = 200_000;

authRouter.put('/avatar', requireAuth, async (req: Request, res: Response) => {
  const { avatar } = req.body ?? {};
  if (typeof avatar !== 'string' || avatar.length > MAX_AVATAR_CHARS || !AVATAR_RE.test(avatar)) {
    return res.status(400).json({ success: false, message: 'Choose a JPEG, PNG or WebP image.' });
  }
  const user = await AuthUser.findByIdAndUpdate(req.userId, { avatar }, { new: true });
  if (!user) return res.status(401).json({ success: false, message: 'Please log in.' });
  return res.json({ user: publicUser(user) });
});

authRouter.delete('/avatar', requireAuth, async (req: Request, res: Response) => {
  const user = await AuthUser.findByIdAndUpdate(req.userId, { $unset: { avatar: 1 } }, { new: true });
  if (!user) return res.status(401).json({ success: false, message: 'Please log in.' });
  return res.json({ user: publicUser(user) });
});
