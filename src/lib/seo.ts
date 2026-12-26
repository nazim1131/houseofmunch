export const SITE_ORIGIN = "https://houseofmunch.in";

export function canonicalUrl(path: string): string {
  if (!path || path === "/") return `${SITE_ORIGIN}/`;
  return `${SITE_ORIGIN}${path.startsWith("/") ? path : `/${path}`}`;
}

export interface PublicSeoConfig {
  title: string;
  description: string;
  path: string;
  jsonLd?: Record<string, unknown> | readonly Record<string, unknown>[] | undefined;
}

export interface SeoHeadDescriptor {
  meta: Array<
    { title: string } | { name: string; content: string } | { property: string; content: string }
  >;
  links?: Array<{ rel: string; href: string }>;
  scripts?: Array<{ type: string; children: string }>;
}

export function publicHead({
  title,
  description,
  path,
  jsonLd,
}: PublicSeoConfig): SeoHeadDescriptor {
  const url = canonicalUrl(path);
  return {
    meta: [
      { title },
      { name: "description", content: description },
      { name: "robots", content: "index, follow" },
      { property: "og:site_name", content: "House of Munch" },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { property: "og:url", content: url },
      { name: "twitter:card", content: "summary" },
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
    ],
    links: [{ rel: "canonical", href: url }],
    ...(jsonLd
      ? {
          scripts: [
            {
              type: "application/ld+json",
              children: JSON.stringify(jsonLd),
            },
          ],
        }
      : {}),
  };
}

export function privateHead(title: string, description: string): SeoHeadDescriptor {
  return {
    meta: [
      { title },
      { name: "description", content: description },
      { name: "robots", content: "noindex, nofollow" },
      { name: "googlebot", content: "noindex, nofollow" },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
    ],
  };
}
