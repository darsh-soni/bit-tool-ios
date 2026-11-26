/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/vanillajs" />

declare const __APP_VERSION__: string;
declare const __GIT_SHA__: string;
declare const __BUILD_DATE__: string;

declare module 'virtual:library-index' {
  export interface LibraryIndexEntry {
    slug: string;
    title: string;
    pack: string;
    tags: string[];
    headings: string[];
  }
  const pages: LibraryIndexEntry[];
  export default pages;
}
