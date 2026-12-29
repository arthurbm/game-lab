import { useLocation } from "@tanstack/react-router";

import { m } from "@/paraglide/messages.js";
import { getLocale, locales, localizeHref } from "@/paraglide/runtime.js";

const NAMES = {
  en: { full: "English", short: "EN" },
  "pt-BR": { full: "Português do Brasil", short: "PT" },
};

/** Plain links: each language is its own address, and they work without JS. */
export const LanguageSwitch = () => {
  const path = useLocation({
    select: ({ pathname, searchStr }) => pathname + searchStr,
  });
  const current = getLocale();
  return (
    <nav aria-label={m.shell_language()} className="flex">
      {locales.map((locale) => (
        <a
          key={locale}
          href={localizeHref(path, { locale })}
          hrefLang={locale}
          lang={locale}
          aria-label={`${NAMES[locale].short}, ${NAMES[locale].full}`}
          aria-current={locale === current ? "true" : undefined}
          className="flex min-h-9 min-w-9 items-center justify-center border border-rule text-sm font-semibold -outline-offset-2 not-first:border-l-0 hover:bg-accent focus-visible:outline-3 focus-visible:outline-ring aria-[current=true]:bg-primary aria-[current=true]:text-primary-foreground"
        >
          {NAMES[locale].short}
        </a>
      ))}
    </nav>
  );
};
