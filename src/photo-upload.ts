import { MAX_PHOTO_BYTES, base64Bytes } from "../shared/photo-rules";
import { t } from "./i18n";

export async function compressPhoto(file: File): Promise<string> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
    throw new Error(t("Upload a JPEG, PNG, or WebP image."));
  // Compress locally before sending the image to the API's request-size limit.
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (image.naturalWidth * image.naturalHeight > 40_000_000)
      throw new Error(t("The image could not be read."));
    // Keep already-small evidence unchanged; validate decoding before accepting it.
    if (file.size <= MAX_PHOTO_BYTES)
      return await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () =>
          reject(new Error(t("The image could not be read.")));
        reader.readAsDataURL(file);
      });
    for (const size of [2400, 1800, 1200, 800]) {
      const scale = Math.min(
        1,
        size / Math.max(image.naturalWidth, image.naturalHeight),
      );
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error(t("The image could not be read."));
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const result = canvas.toDataURL("image/jpeg", 0.78);
      if (base64Bytes(result.split(",")[1] || "") <= MAX_PHOTO_BYTES)
        return result;
    }
    throw new Error(
      t("Photo could not be reduced to 1.5 MB. Choose a smaller image."),
    );
  } catch (error) {
    if (error instanceof DOMException)
      throw new Error(t("The image could not be read."));
    throw error;
  } finally {
    URL.revokeObjectURL(url);
  }
}
