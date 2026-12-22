/**
 * Decodes raw shell output. On Windows, cmd's built-in commands (dir, type…)
 * write in the OEM code page — CP862 on Hebrew systems — even when the child
 * itself is asked for UTF-8, while Python/Node children write UTF-8. So each
 * line is decoded as UTF-8 when valid, and as CP862 otherwise.
 */
const utf8 = new TextDecoder('utf-8', { fatal: true });

function decodeCp862(bytes: Uint8Array): string {
  let out = '';
  for (const b of bytes) {
    if (b < 0x80) out += String.fromCharCode(b);
    else if (b <= 0x9a) out += String.fromCharCode(0x05d0 + b - 0x80); // א–ת
    else out += '\uFFFD';
  }
  return out;
}

export function decodeOutput(buf: Buffer): string {
  const lines: string[] = [];
  let start = 0;
  for (let i = 0; i <= buf.length; i++) {
    if (i === buf.length || buf[i] === 0x0a) {
      const line = buf.subarray(start, i);
      try {
        lines.push(utf8.decode(line));
      } catch {
        lines.push(decodeCp862(line));
      }
      start = i + 1;
    }
  }
  return lines.join('\n');
}
