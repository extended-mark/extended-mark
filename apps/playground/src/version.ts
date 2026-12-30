// Says in the browser's console which xtmd the site was built with, once a page.

/** The version of @extended-mark/wasm, the compiler the site runs: build.mjs puts it in. */
declare const XTMD_VERSION: string;

if (typeof window !== "undefined") console.info(`%cxtmd ${XTMD_VERSION}`, "font-weight: bold; color: #bd3812");
