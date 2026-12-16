// Where a video is posted, as the dashboard and the tools see it: the per-platform state and the
// publications, added to the video's own view (VideoWithPublishState in shared/contracts/media.ts).
import type { VideoWithPublishState } from "../../../../shared/contracts/media";
import type { PublishStateView } from "../../../../shared/contracts/publishing";
import { videoView } from "../media";
import type { PublishState, VideoWithState } from "./publish-state.service";
import { publicationView } from "./publications.view";

const publishStateView = (s: PublishState): PublishStateView => ({ platforms: s.platforms, publications: s.publications.map(publicationView) });

export const videoWithStateView = (v: VideoWithState): VideoWithPublishState => ({ ...videoView(v.row), ...publishStateView(v.state) });
