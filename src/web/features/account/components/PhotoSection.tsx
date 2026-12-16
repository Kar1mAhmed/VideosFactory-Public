// Account → Photo: your profile photo, shown beside your name in the sidebar, on the Team page and
// in the "Made" columns. Upload one, replace it or remove it; without one your initials show.
import { useAuth } from "../../auth";
import { PHOTO_ACCEPT, usePhoto } from "../../team";
import { Avatar, Button, FileInput } from "../../../ui";

export function PhotoSection() {
  const { user } = useAuth();
  const photo = usePhoto(user);
  return (
    <section className="account-photo" aria-labelledby="photo-title">
      <Avatar name={user.name} src={user.avatarUrl} size="xl" decorative />
      <div className="account-photo-text">
        <h2 className="h2" id="photo-title">
          Photo
        </h2>
        <p className="muted small">Shown beside your name across the dashboard. JPG, PNG, WebP or GIF, up to 2 MB.</p>
        <div className="row account-photo-actions">
          <Button variant="soft" size="sm" pending={photo.upload.pending} pendingLabel="Uploading…" onClick={photo.choose}>
            {user.avatarUrl ? "Change photo" : "Upload photo"}
          </Button>
          {user.avatarUrl ? (
            <Button variant="ghost" size="sm" pending={photo.remove.pending} onClick={() => void photo.remove.run()}>
              Remove
            </Button>
          ) : null}
        </div>
        <FileInput ref={photo.inputRef} accept={PHOTO_ACCEPT} aria-label="Your photo" onChange={photo.onFile} />
      </div>
    </section>
  );
}
