// Where the site stands: at its server's root, or in a folder, as on GitHub Pages (pages.mjs).

/** The folder, with no slash at its end: build.mjs puts it in. */
declare const SITE_BASE: string;

/** A path of the site's, as "/live", where it really is. Another site's address stays as it is. */
export const link = (path: string) => (path.startsWith("/") ? SITE_BASE + path : path);
