import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { Request, Response } from 'express';
import { prisma } from '../../config/db.js';

const tokenLifetime = 30 * 60 * 1000;
const requestMessage = 'Si cette adresse correspond à un compte, un lien de réinitialisation sera envoyé.';
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export async function forgotPassword(req: Request, res: Response) {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({ status: 'ERROR', errors: ['Email invalide.'] });
    }

    const from = process.env.PASSWORD_RESET_FROM?.trim();
    const apiKey = process.env.RESEND_API_KEY?.trim();
    const origin = URL.parse(process.env.SITE_ORIGIN ?? '');
    if (!from || !apiKey || !origin || (origin.protocol !== 'https:' &&
        !(origin.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(origin.hostname)))) {
        return res.status(503).json({ status: 'ERROR', errors: ['Réinitialisation momentanément indisponible.'] });
    }

    res.json({ status: 'OK', message: requestMessage });
    try {
        const token = randomBytes(32).toString('hex');
        const passwordResetTokenHash = hashToken(token);
        const updated = await prisma.user.updateMany({
            where: { email, isBanned: false },
            data: { passwordResetTokenHash, passwordResetExpiresAt: new Date(Date.now() + tokenLifetime) },
        });
        if (!updated.count) return;

        const link = new URL('/login.html', origin.origin);
        link.hash = new URLSearchParams({ reset: token }).toString();
        try {
            const response = await fetch('https://api.resend.com/emails', {
                method: 'POST',
                headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    from, to: [email], subject: 'Réinitialise ton mot de passe Vistagram',
                    text: `Ce lien expire dans 30 minutes : ${link.href}`,
                }),
                redirect: 'error',
                signal: AbortSignal.timeout(5000),
            });
            if (!response.ok) throw new Error('Envoi refusé.');
        } catch {
            await prisma.user.updateMany({
                where: { email, passwordResetTokenHash },
                data: { passwordResetTokenHash: null, passwordResetExpiresAt: null },
            });
            console.error('Échec de l’envoi du lien de réinitialisation.');
        }
    } catch {
        console.error('Échec de la préparation du lien de réinitialisation.');
    }
}

export async function resetPassword(req: Request, res: Response) {
    const { token, password } = req.body ?? {};
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) {
        return res.status(400).json({ status: 'ERROR', errors: ['Lien de réinitialisation invalide ou expiré.'] });
    }
    if (typeof password !== 'string' || password.length < 6 || Buffer.byteLength(password) > 72) {
        return res.status(400).json({ status: 'ERROR', errors: ['Le mot de passe doit contenir au moins 6 caractères et au plus 72 octets.'] });
    }

    const passwordResetTokenHash = hashToken(token);
    const user = await prisma.user.findUnique({
        where: { passwordResetTokenHash },
        select: { isBanned: true, passwordResetExpiresAt: true },
    });
    if (!user || user.isBanned || !user.passwordResetExpiresAt || user.passwordResetExpiresAt <= new Date()) {
        return res.status(400).json({ status: 'ERROR', errors: ['Lien de réinitialisation invalide ou expiré.'] });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const updated = await prisma.user.updateMany({
        where: { passwordResetTokenHash, passwordResetExpiresAt: { gt: new Date() }, isBanned: false },
        data: {
            password: hashedPassword,
            passwordResetTokenHash: null,
            passwordResetExpiresAt: null,
            authVersion: { increment: 1 },
        },
    });
    if (!updated.count) {
        return res.status(400).json({ status: 'ERROR', errors: ['Lien de réinitialisation invalide ou expiré.'] });
    }
    return res.json({ status: 'OK', message: 'Mot de passe réinitialisé. Tu peux te reconnecter.' });
}
