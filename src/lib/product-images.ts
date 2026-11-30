const HTTP_URL_RE = /^https?:\/\/.+/i;

/**
 * Normalizes and deduplicates product image URLs from `images` array/string
 * and/or legacy single `imageUrl`, returning validated URLs or an error.
 */
export function normalizeProductImages(
  rawImages: unknown,
  rawImageUrl: unknown
): { images: string[]; error?: string } {
  const candidates: string[] = [];

  if (Array.isArray(rawImages)) {
    for (const entry of rawImages) {
      if (typeof entry === "string" && entry.trim()) {
        candidates.push(entry.trim());
      }
    }
  } else if (typeof rawImages === "string" && rawImages.trim()) {
    for (const part of rawImages.split(/\s*\|\s*|\n/)) {
      if (part.trim()) candidates.push(part.trim());
    }
  }

  if (typeof rawImageUrl === "string" && rawImageUrl.trim()) {
    for (const part of rawImageUrl.split(/\s*\|\s*|\n/)) {
      if (part.trim()) candidates.push(part.trim());
    }
  }

  const unique = Array.from(new Set(candidates));
  for (const url of unique) {
    if (!HTTP_URL_RE.test(url)) {
      return {
        images: [],
        error: "All image URLs must start with http:// or https://.",
      };
    }
  }

  return { images: unique };
}

/** Extracts a deduplicated, trimmed list of product gallery image URLs. */
export function extractProductGalleryImages(
  images?: readonly string[] | null,
  imageUrl?: string | null
): string[] {
  const rawImages =
    Array.isArray(images) && images.length > 0
      ? images
      : imageUrl
      ? [imageUrl]
      : [];
  return Array.from(new Set(rawImages.map((u) => u.trim()).filter(Boolean)));
}

/** Ensures every product response includes a populated `images` array and `_id`. */
export function formatProductRecord<
  T extends { id: string; imageUrl?: string | null; images?: string[] | null }
>(product: T): T & { _id: string; images: string[]; imageUrl: string } {
  const images = extractProductGalleryImages(product.images, product.imageUrl);
  return {
    ...product,
    _id: product.id,
    images,
    imageUrl: images[0] ?? "",
  };
}

