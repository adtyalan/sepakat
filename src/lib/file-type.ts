/**
 * Modul validasi dan deteksi tipe file berdasarkan byte header (magic bytes).
 * Sesuai panduan Sepakat:
 * - PNG: image/png (89 50 4E 47 0D 0A 1A 0A)
 * - JPEG: image/jpeg (FF D8 FF)
 * - PDF: application/pdf (25 50 44 46 2D)
 * Batas ukuran: 3 MiB = 3.145.728 byte
 */

export const MAX_FILE_SIZE = 3145728; // 3 MiB

export type AllowedFileType = {
  mime: "image/png" | "image/jpeg" | "application/pdf";
  extension: "png" | "jpg" | "pdf";
};

/**
 * Mendeteksi tipe MIME file berdasarkan magic bytes pada awal buffer.
 * Mencegah manipulasi ekstensi atau header Content-Type palsu dari klien.
 */
export function detectAllowedFileType(bytes: Buffer): AllowedFileType | null {
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { mime: "image/png", extension: "png" };
  }

  // JPEG: FF D8 FF
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return { mime: "image/jpeg", extension: "jpg" };
  }

  // PDF: %PDF- (25 50 44 46 2D)
  if (
    bytes.length >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return { mime: "application/pdf", extension: "pdf" };
  }

  return null;
}
