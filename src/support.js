// This module runs inside the guest. It has no bindings to the browser.
import { sha256 } from '@noble/hashes/sha2.js'

// Constrain the guest API to value operations. The encoder replaces malformed
// UTF-16 with U+FFFD, matching the browser's UTF-8 encoding for case digests.
globalThis.TextEncoder = class TextEncoder {
  encode(text = '') {
    const source = String(text)
    const buffer = new Uint8Array(source.length * 3)
    let i = 0
    for (const char of source) {
      let c = char.codePointAt(0)
      if (c >= 0xd800 && c <= 0xdfff) c = 0xfffd
      if (c < 128) buffer[i++] = c
      else {
        if (c < 2048) buffer[i++] = 192 | (c >> 6)
        else {
          if (c < 65536) buffer[i++] = 224 | (c >> 12)
          else {
            buffer[i++] = 240 | (c >> 18)
            buffer[i++] = 128 | ((c >> 12) & 63)
          }
          buffer[i++] = 128 | ((c >> 6) & 63)
        }
        buffer[i++] = 128 | (c & 63)
      }
    }
    return buffer.slice(0, i)
  }
}
globalThis.caseSHA256 = bytes => sha256(bytes)
