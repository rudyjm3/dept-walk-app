"use client";

import NextLink, { useLinkStatus } from "next/link";
import type { ComponentProps } from "react";
import { createPortal } from "react-dom";
import { loadingLabel } from "@/lib/loading-label";
import { WalkLoading } from "./WalkLoading";

function Pending({ href }: { href: string }) {
  const { pending } = useLinkStatus();
  return pending ? createPortal(
    // Drawn elsewhere on the page, but React still treats a tap here as a tap on the link.
    <div onClick={(e) => e.stopPropagation()}><WalkLoading label={loadingLabel(href)} /></div>, document.body) : null;
}

/** A link that shows someone walking an aisle when its page takes a moment. Use it for every link in the app. */
export function Link({ children, href, ...rest }: ComponentProps<typeof NextLink> & { href: string }) {
  return <NextLink href={href} {...rest}>{children}<Pending href={href} /></NextLink>;
}
