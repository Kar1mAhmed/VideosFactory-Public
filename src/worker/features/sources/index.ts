// What other features and the app may use from sources. Import from here, never from a file inside the folder.
// Components store their files the same way as source packages, so the package-file rules,
// blob storage and library matching are shared from here.
export { putBlob, saveSourceFromLink } from "./commit.service";
export { SHA, blobKey, cleanPath, fileMark, fileType, findPackageFile, imageSlugOf, isTextFile, mediaKind, pointerHelp, versionNumber } from "./sources.rules";
export type { SourceFile } from "./sources.rules";
export { serveSourceFile } from "./sources.files";
export { matchLibrary, readStoredText, storedBlobs } from "./library.service";
export { getSourceRow, linkVideoSource, loadSource } from "./sources.service";
export { SOURCE_RULE } from "./sources.markdown";
export { manifestFileView, packageFileView, shownVersionView } from "./sources.view";
