export const PAGE_SIZE = 24;

// The manifest contains only local, generated assets; no remote photo services.
const isAsset = (value) =>
  typeof value === "string" &&
  /^\/assets\/gallery\/[a-zA-Z0-9_./-]+$/.test(value) &&
  !value.includes("..");

export function normalizePhotos(data) {
  if (!Array.isArray(data)) throw new Error("Invalid photo collection");
  const ids = new Set();
  const photos = data.map((photo) => {
    if (
      !photo ||
      typeof photo.id !== "string" ||
      ids.has(photo.id) ||
      !isAsset(photo.src) ||
      !isAsset(photo.thumbnail)
    ) {
      throw new Error("Invalid photograph");
    }
    if (
      !Number.isInteger(photo.width) ||
      !Number.isInteger(photo.height) ||
      photo.width < 1 ||
      photo.height < 1
    ) {
      throw new Error("Invalid photo dimensions");
    }
    ids.add(photo.id);
    const text = (key) => (typeof photo[key] === "string" ? photo[key] : "");
    return {
      ...photo,
      title: text("title"),
      alt: text("alt") || text("title") || "Photograph",
      album: text("album"),
      location: text("location"),
      date: text("date"),
      captured_at: text("captured_at"),
      variants: Array.isArray(photo.variants)
        ? photo.variants.filter(
            (v) => isAsset(v.src) && Number.isInteger(v.width) && v.width > 0,
          )
        : [],
    };
  });
  // Sort before pagination so thumbnails and the viewer share one chronology.
  const shotTime = (photo) => {
    for (const value of [photo.captured_at, photo.date]) {
      if (!value) continue;
      // Camera timestamps have no zone; treat them consistently across visitors.
      const timestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(value)
        ? `${value}Z`
        : value;
      const parsed = Date.parse(timestamp);
      if (Number.isFinite(parsed)) return parsed;
    }
    return -Infinity;
  };
  return photos.sort((a, b) => {
    const left = shotTime(a);
    const right = shotTime(b);
    return left === right ? 0 : left > right ? -1 : 1;
  });
}

export function selectAlbum(photos, album) {
  return album === null
    ? photos
    : photos.filter((photo) => photo.album === album);
}

export function pageOf(photos, offset, size = PAGE_SIZE) {
  if (
    !Number.isInteger(offset) ||
    offset < 0 ||
    !Number.isInteger(size) ||
    size < 1
  )
    throw new Error("Invalid photo page");
  return photos.slice(offset, offset + size);
}
