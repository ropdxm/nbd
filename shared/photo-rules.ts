// Decimal MB: storage bytes, before base64's transport overhead.
export const MAX_PHOTO_BYTES = 1_500_000;
export const MAX_PHOTO_INPUT_BYTES = 12_000_000;
export const base64Bytes = (value: string) =>
  Math.floor((value.length * 3) / 4) -
  (value.endsWith("==") ? 2 : value.endsWith("=") ? 1 : 0);
