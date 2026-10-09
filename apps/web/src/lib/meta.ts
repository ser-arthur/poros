import type { Metadata } from "next";

const IMAGE = {
  url: "/og-image.png",
  width: 2400,
  height: 1260,
  type: "image/png",
  alt: "Poros: put a number on the uncertainty. The Volve field's oil-in-place exceedance curve, with P90 12.9, P50 16.3 and P10 20.4 million Sm³.",
};

export function pageMetadata(title: string, description: string, extra: Metadata = {}): Metadata {
  return {
    title,
    description,
    openGraph: { title, description, siteName: "Poros", type: "website", locale: "en_GB", images: [IMAGE] },
    twitter: { card: "summary_large_image", title, description, images: [IMAGE] },
    ...extra,
  };
}
