/* oxlint-disable no-bitwise -- the only module that reads packed binary fields; the rest of the package calls these helpers. */

/** Whether bit number `bit` (0 is the lowest) is set. */
export const isBitSet = (value: number, bit: number) =>
  ((value >> bit) & 1) === 1;

/** `width` bits of `value`, starting at bit number `start`. */
export const bitField = (value: number, start: number, width: number) =>
  (value >> start) & ((1 << width) - 1);

/** Whether `value` has at least one of the bits in `mask`. */
export const hasAny = (value: number, mask: number) => (value & mask) !== 0;

const CRC32_POLYNOMIAL = 0xed_b8_83_20;

/** The ordinary CRC-32, as used by zip and by Sony's Bluetooth reports. */
export const crc32 = (bytes: Iterable<number>): number => {
  let crc = 0xff_ff_ff_ff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? CRC32_POLYNOMIAL : 0);
    }
  }
  return ~crc >>> 0;
};
