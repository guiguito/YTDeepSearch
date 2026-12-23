import NextLink from 'next/link';
import type { ComponentProps } from 'react';

/**
 * A link between pages of the app. It fetches nothing ahead: pages are files on this computer and take milliseconds,
 * and in the Windows web view a click on a page fetched ahead did nothing.
 */
const Link = (props: ComponentProps<typeof NextLink>) => <NextLink {...props} prefetch={false} />;
export default Link;
