const MAX = 1600;

/** Reduz a foto no aparelho antes do envio, para gastar menos internet. O servidor confere e regrava de qualquer forma. */
export async function shrink(file: File): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, MAX / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/webp", 0.85));
    return blob && blob.size < file.size ? new File([blob], "foto.webp", { type: blob.type }) : file;
  } catch {
    return file;
  }
}
export const MAX_UPLOAD = 4_500_000;
