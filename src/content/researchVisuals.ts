import inventory from "../../public/research/source-inventory.json" with { type: "json" };
import type { ContentItem } from "../types/cms";

// These are publisher-hosted previews, never copies of their photographs.
// The original article, attribution and publication context stay attached.
const reviewedPhotos = new Map(
  inventory.images
    .filter(
      (image) =>
        image.scope === "school" &&
        image.status === "reviewed-image" &&
        image.visuallyReviewed &&
        !image.duplicateOf,
    )
    .map((image) => [image.id, image]),
);

export function researchPhotos(item: ContentItem) {
  if (!item.research || item.research.scope === "shared") return [];
  const ids = item.research.imageIds?.length
    ? item.research.imageIds
    : inventory.images
        .filter((image) =>
          item.research?.sourceIds.includes(image.sourceId),
        )
        .map((image) => image.id);
  return ids.flatMap((id) => {
    const image = reviewedPhotos.get(id);
    return image ? [image] : [];
  });
}

export function previewFor(item: ContentItem) {
  if (item.cover) return { url: item.cover, alt: item.alt, credit: item.credit, source: item.source };
  if (item.kind === "video" && item.research?.videoId)
    return {
      url: `https://i.ytimg.com/vi/${item.research.videoId}/hqdefault.jpg`,
      alt: item.title,
      credit: item.credit,
      source: item.media,
    };
  const photo = researchPhotos(item)[0];
  return photo
    ? { url: photo.url, alt: photo.title, credit: photo.credit, source: photo.sourceUrl }
    : null;
}

export function albumPhotos(album: ContentItem): ContentItem[] {
  if (album.kind !== "album") return [];
  return researchPhotos(album).map((photo) => ({
    ...album,
    id: `anwal-preview-${photo.id}`,
    kind: "photo",
    title: photo.title,
    alt: photo.title,
    cover: photo.url,
    source: photo.sourceUrl,
    credit: photo.credit,
    albumId: album.id,
  }));
}
