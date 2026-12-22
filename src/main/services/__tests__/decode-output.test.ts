import { describe, expect, it } from 'vitest';
import { decodeOutput } from '../decode-output';

describe('decodeOutput', () => {
  it('keeps UTF-8 output as is', () => {
    expect(decodeOutput(Buffer.from('שלום world\r\n', 'utf8'))).toBe('שלום world\r\n');
  });

  it('decodes cmd OEM (CP862) Hebrew file names', () => {
    // "הערות.txt" as written by `dir /b` on a Hebrew Windows system
    const cp862 = Buffer.from([0x84, 0x92, 0x98, 0x85, 0x9a, 0x2e, 0x74, 0x78, 0x74]);
    expect(decodeOutput(cp862)).toBe('הערות.txt');
  });

  it('decodes each line on its own when encodings are mixed', () => {
    const mixed = Buffer.concat([
      Buffer.from([0x84, 0x92, 0x98, 0x85, 0x9a, 0x0d, 0x0a]),
      Buffer.from('תמונות\n', 'utf8')
    ]);
    expect(decodeOutput(mixed)).toBe('הערות\r\nתמונות\n');
  });
});
