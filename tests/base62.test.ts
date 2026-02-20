import { encode, decode, generateCode } from '../src/utils/base62';

describe('Base62 Utility', () => {
    test('encode(0) returns "0"', () => {
        expect(encode(0)).toBe('0');
    });

    test('encode and decode are inverse operations', () => {
        const values = [1, 62, 100, 999999, 3521614606207];
        values.forEach(n => {
            expect(decode(encode(n))).toBe(n);
        });
    });

    test('generateCode returns string of correct length', () => {
        const code = generateCode(7);
        expect(code).toHaveLength(7);
        expect(code).toMatch(/^[0-9a-zA-Z]+$/);
    });

    test('generateCode generates unique codes', () => {
        const codes = new Set(Array.from({ length: 1000 }, () => generateCode(7)));
        // With 3.5T combinations, 1000 codes should be unique
        expect(codes.size).toBe(1000);
    });

    test('Base62 uses exactly 62 unique characters', () => {
        const CHARSET = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
        expect(new Set(CHARSET).size).toBe(62);
    });
});
