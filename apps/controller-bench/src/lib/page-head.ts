import { m } from "@/paraglide/messages.js";
import {
  baseLocale,
  getLocale,
  getUrlOrigin,
  locales,
  localizeHref,
} from "@/paraglide/runtime.js";

const OG_LOCALES = { en: "en_US", "pt-BR": "pt_BR" };

/**
 * A route's localized `head`: title, description, canonical, the same page in
 * the other languages and Open Graph. `path` has no locale prefix.
 */
export const pageHead = ({
  path,
  title,
  description = m.shell_meta_description(),
}: {
  path: string;
  title: string;
  description?: string;
}) => {
  const origin = getUrlOrigin();
  const locale = getLocale();
  const urlIn = (target: (typeof locales)[number]) =>
    new URL(localizeHref(path, { locale: target }), origin).href;
  const url = urlIn(locale);
  const image = new URL("/apple-touch-icon.png", origin).href;
  return {
    links: [
      { href: url, rel: "canonical" },
      ...locales.map((target) => ({
        href: urlIn(target),
        hrefLang: target,
        rel: "alternate",
      })),
      { href: urlIn(baseLocale), hrefLang: "x-default", rel: "alternate" },
    ],
    meta: [
      { title },
      { content: description, name: "description" },
      { content: "website", property: "og:type" },
      { content: m.shell_product(), property: "og:site_name" },
      { content: title, property: "og:title" },
      { content: description, property: "og:description" },
      { content: url, property: "og:url" },
      { content: image, property: "og:image" },
      { content: OG_LOCALES[locale], property: "og:locale" },
      { content: "summary", name: "twitter:card" },
    ],
  };
};
