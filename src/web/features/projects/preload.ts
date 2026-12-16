// Starts loading the project page's code before a project is opened (a row hovered or focused).
// The same file is behind the route's lazy module, so the chunk is shared.
export const preloadProjectPage = () => {
  import("./pages/ProjectPage").catch(() => {});
};
