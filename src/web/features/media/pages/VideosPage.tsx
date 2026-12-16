// The Videos page: every video the factory has made, with its filters and the video dialog.
import { PageHead } from "../../../ui";
import { VideosList } from "../components/VideosList";

export function VideosPage() {
  return (
    <div className="page">
      <PageHead title="Videos" lead="Every video the factory has made, newest first. A video arrives in review; approve it here when it is ready to publish." />
      <VideosList />
    </div>
  );
}
