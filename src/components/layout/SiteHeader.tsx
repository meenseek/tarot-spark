import { AttributionLink as Link } from "@/components/layout/AttributionLink";
import type { ReactNode } from "react";
import { brandLinkClassName } from "@/components/visual/class-names";

type SiteHeaderProps = {
  readonly brand: string;
  readonly brandHref: string;
  readonly brandNavigation?: "client" | "document";
  readonly localeControl: ReactNode;
};

export function SiteHeader({
  brand,
  brandHref,
  brandNavigation = "client",
  localeControl,
}: SiteHeaderProps) {
  const BrandLink = brandNavigation === "document" ? "a" : Link;

  return (
    <header
      className="flex flex-wrap items-center justify-between gap-2 border-b border-ts-divider pb-3 sm:pb-6"
      data-testid="site-header"
    >
      <BrandLink className={brandLinkClassName} href={brandHref}>
        {brand}
      </BrandLink>
      {localeControl}
    </header>
  );
}
