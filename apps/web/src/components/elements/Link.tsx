import NextLink from "next/link";
import type { ComponentProps } from "react";

/**
 * Use this instead of next/link. Next asks the server for every link on screen ahead of time, but our pages have no
 * loading.tsx, so the answer is always empty: 15-35 wasted requests per page view, and clicks weren't any faster.
 */
export default function Link(props: ComponentProps<typeof NextLink>) {
  return <NextLink prefetch={false} {...props} />;
}
