import { z } from 'zod';
import { registerSchema } from '../auth/auth.schemas.js';

const token = z.string({ error: 'The link is missing its token' }).trim().min(1).max(200);

export const verifyEmailSchema = z.object({ token });
export const forgotPasswordSchema = z.object({ email: registerSchema.shape.email });
export const resetPasswordSchema = z.object({ token, password: registerSchema.shape.password });
