const BASE62 = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

/**
 * Encode a number to Base62 string
 * Used for generating short URL codes from auto-incremented DB IDs
 * O(log n) time complexity
 */
export function encode(num: number): string {
    if (num === 0) return BASE62[0];
    let result = '';
    while (num > 0) {
        result = BASE62[num % 62] + result;
        num = Math.floor(num / 62);
    }
    return result;
}

/**
 * Decode a Base62 string back to a number
 * O(n) where n = length of code
 */
export function decode(str: string): number {
    let result = 0;
    for (const char of str) {
        result = result * 62 + BASE62.indexOf(char);
    }
    return result;
}

/**
 * Generate a random Base62 code of given length (default 7)
 * 62^7 = 3.5 trillion combinations — enough for billions of URLs
 */
export function generateCode(length = 7): string {
    let code = '';
    for (let i = 0; i < length; i++) {
        code += BASE62[Math.floor(Math.random() * 62)];
    }
    return code;
}
