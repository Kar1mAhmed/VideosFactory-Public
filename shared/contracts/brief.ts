// What the production brief endpoint (GET /api/projects/:id/brief) sends: the Markdown
// document a Claude session reads before making a video. Pure types, shared by the Worker and the web.

export interface BriefView {
  brief: string;
}
