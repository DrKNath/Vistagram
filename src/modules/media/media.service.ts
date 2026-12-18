// src/modules/media/media.service.ts
import sharp from 'sharp';
import type { MediaProcessingOptions } from './media.types.js';

export const ALLOWED_ROTATIONS = [0, 90, 180, 270] as const;
export const MIN_BRIGHTNESS = 0.5;
export const MAX_BRIGHTNESS = 2;

// Lit l'angle de rotation envoyé dans le form-data.
// undefined = champ absent, null = valeur invalide.
// Les angles hors [0, 360[ sont ramenés dans cet intervalle (-90 -> 270, 450 -> 90).
export function parseRotate(raw: unknown): MediaProcessingOptions['rotate'] | null | undefined {
    if (raw === undefined || raw === null || raw === '') return undefined;
    const value = Number(raw);
    if (!Number.isInteger(value)) return null;
    const angle = ((value % 360) + 360) % 360;
    return (ALLOWED_ROTATIONS as readonly number[]).includes(angle)
        ? (angle as MediaProcessingOptions['rotate'])
        : null;
}

// Lit la luminosité envoyée dans le form-data, bornée entre 0,5 et 2.
// undefined = champ absent, null = valeur non numérique.
export function parseBrightness(raw: unknown): number | null | undefined {
    if (raw === undefined || raw === null || raw === '') return undefined;
    const value = Number(raw);
    if (!Number.isFinite(value)) return null;
    return Math.min(MAX_BRIGHTNESS, Math.max(MIN_BRIGHTNESS, value));
}

export class MediaService {
    static async processImage(buffer: Buffer, options: MediaProcessingOptions) {
        // 1. Rotation (angle droit uniquement), faite en premier dans une passe
        // séparée : Sharp redimensionne sinon avant de tourner, ce qui
        // inverserait le format choisi (portrait / paysage).
        // autoOrient() redresse d'abord les photos de téléphone (orientation EXIF),
        // comme le fait le navigateur dans l'aperçu.
        let image = options.rotate
            ? sharp(await sharp(buffer).autoOrient().rotate(options.rotate).toBuffer())
            : sharp(buffer).autoOrient();

        // 2. Redimensionnement
        if (options.width || options.height) {
            image = image.resize(
                options.width ? Number(options.width) : null,
                options.height ? Number(options.height) : null
            );
        }

        // 3. Application des filtres
        if (options.filter === 'grayscale') {
            image = image.grayscale();
        } else if (options.filter === 'sepia') {
            image = image.recomb([
                [0.393, 0.769, 0.189],
                [0.349, 0.686, 0.168],
                [0.272, 0.534, 0.131]
            ]);
        }

        if (options.blur) {
            image = image.blur(Number(options.blur));
        }

        // 4. Luminosité : multiplication des canaux RVB, identique au
        // filtre CSS brightness() de l'aperçu (modulate() changeait aussi les teintes).
        if (options.modulate !== undefined && options.modulate !== 1) {
            image = image.linear(options.modulate, 0);
        }

        // On exporte en JPEG (qualité 80)
        const processedBuffer = await image.jpeg({ quality: 80 }).toBuffer();

        return {
            buffer: processedBuffer,
            format: 'jpeg',
        };
    }
}