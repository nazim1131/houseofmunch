import { siteContent, type SitePageKey } from "@/mocks/site-content";
import { privateHead, publicHead, SITE_ORIGIN } from "@/lib/seo";

const PUBLIC_PAGE_PATHS: Partial<Record<SitePageKey, string>> = {
  home: "/",
  menu: "/menu",
  contact: "/contact",
  privacyPolicy: "/privacy-policy",
  terms: "/terms",
  refundPolicy: "/refund-policy",
};

function publicJsonLd(page: SitePageKey) {
  if (page === "home") {
    return [
      {
        "@context": "https://schema.org",
        "@type": "WebSite",
        name: siteContent.branding.name,
        url: `${SITE_ORIGIN}/`,
      },
      {
        "@context": "https://schema.org",
        "@type": "Restaurant",
        name: siteContent.branding.name,
        url: `${SITE_ORIGIN}/`,
      },
    ];
  }
  if (page === "menu") {
    return {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: siteContent.seo.menu.title,
      description: siteContent.seo.menu.description,
      url: `${SITE_ORIGIN}/menu`,
    };
  }
  return undefined;
}

/**
 * Website content seam for the future CMS. Replace these bodies with calls to
 * the CMS API; pages only use these functions.
 */
export const siteContentService = {
  getBranding: () => siteContent.branding,
  getContact: () => siteContent.contact,
  getHome: () => siteContent.home,
  getSeo: (page: SitePageKey) => siteContent.seo[page],
  /** Route `head()` for a storefront page: public canonical/OG or private noindex. */
  head(page: SitePageKey) {
    const { title, description } = siteContent.seo[page];
    const publicPath = PUBLIC_PAGE_PATHS[page];
    if (publicPath) {
      const jsonLd = publicJsonLd(page);
      return publicHead({
        title,
        description,
        path: publicPath,
        ...(jsonLd ? { jsonLd } : {}),
      });
    }
    return privateHead(title, description);
  },
};
