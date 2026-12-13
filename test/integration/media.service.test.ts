import { describe, it, expect } from 'vitest';
import { MediaService, parseBrightness, parseRotate } from '../../src/modules/media/media.service';
import sharp from 'sharp';

describe('MediaService - processImage', () => {
    it("devrait traiter et redimensionner une image avec un filtre", async () => {
        // Génération d'une image tampon de test (carré rouge 50x50)
        const dummyBuffer = await sharp({
            create: {
                width: 50,
                height: 50,
                channels: 3,
                background: { r: 255, g: 0, b: 0 }
            }
        }).jpeg().toBuffer();

        const result = await MediaService.processImage(dummyBuffer, {
            width: 25,
            filter: 'grayscale'
        });

        expect(result).toBeDefined();
        expect(result.buffer).toBeInstanceOf(Buffer);
        expect(result.format).toBe('jpeg');
    });

    // Image 40x20 grise unie, pour vérifier dimensions et luminosité
    const greyImage = () => sharp({
        create: { width: 40, height: 20, channels: 3, background: { r: 100, g: 100, b: 100 } }
    }).jpeg().toBuffer();

    const sizeOf = async (buffer: Buffer) => {
        const { width, height } = await sharp(buffer).metadata();
        return [width, height];
    };

    const meanOf = async (buffer: Buffer) => (await sharp(buffer).stats()).channels[0].mean;

    it.each([
        [0, [40, 20]],
        [90, [20, 40]],
        [180, [40, 20]],
        [270, [20, 40]],
    ] as const)('devrait tourner l\'image de %i°', async (rotate, expected) => {
        const result = await MediaService.processImage(await greyImage(), { rotate });
        expect(await sizeOf(result.buffer)).toEqual(expected);
    });

    it('devrait tourner avant de redimensionner (le format choisi est respecté)', async () => {
        const result = await MediaService.processImage(await greyImage(), { rotate: 90, width: 10 });
        expect(await sizeOf(result.buffer)).toEqual([10, 20]);
    });

    it('devrait éclaircir ou assombrir l\'image selon modulate', async () => {
        const buffer = await greyImage();
        const normal = await meanOf((await MediaService.processImage(buffer, {})).buffer);
        const brighter = await meanOf((await MediaService.processImage(buffer, { modulate: 2 })).buffer);
        const darker = await meanOf((await MediaService.processImage(buffer, { modulate: 0.5 })).buffer);

        expect(brighter).toBeGreaterThan(normal + 20);
        expect(darker).toBeLessThan(normal - 20);
    });
});

describe('MediaService - parseRotate', () => {
    it('devrait accepter les angles droits', () => {
        expect(parseRotate('0')).toBe(0);
        expect(parseRotate('90')).toBe(90);
        expect(parseRotate('180')).toBe(180);
        expect(parseRotate('270')).toBe(270);
    });

    it('devrait ramener les angles dans [0, 360[', () => {
        expect(parseRotate('-90')).toBe(270);
        expect(parseRotate('450')).toBe(90);
        expect(parseRotate('360')).toBe(0);
    });

    it('devrait ignorer un champ absent', () => {
        expect(parseRotate(undefined)).toBeUndefined();
        expect(parseRotate('')).toBeUndefined();
    });

    it('devrait refuser les valeurs invalides', () => {
        expect(parseRotate('45')).toBeNull();
        expect(parseRotate('90.5')).toBeNull();
        expect(parseRotate('abc')).toBeNull();
    });
});

describe('MediaService - parseBrightness', () => {
    it('devrait garder une valeur dans les bornes', () => {
        expect(parseBrightness('1')).toBe(1);
        expect(parseBrightness('1.5')).toBe(1.5);
    });

    it('devrait borner entre 0,5 et 2', () => {
        expect(parseBrightness('0.1')).toBe(0.5);
        expect(parseBrightness('-3')).toBe(0.5);
        expect(parseBrightness('10')).toBe(2);
    });

    it('devrait ignorer un champ absent', () => {
        expect(parseBrightness(undefined)).toBeUndefined();
        expect(parseBrightness('')).toBeUndefined();
    });

    it('devrait refuser une valeur non numérique', () => {
        expect(parseBrightness('abc')).toBeNull();
        expect(parseBrightness('Infinity')).toBeNull();
    });
});
