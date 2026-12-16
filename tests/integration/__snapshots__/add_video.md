Registered video `<vid-id>` for Video project, linked to source `<src-id>` v1. Upload the video (MP4, MOV or WebM, up to 95 MB), then a poster frame (JPG, PNG or WebP, a clear frame from the hook):

```bash
curl -fsS -X PUT -H "Content-Type: video/mp4" --data-binary @"path/to/video.mp4" "https://videos.test/api/dl/videos/<vid-id>?exp=<exp>&sig=<sig>"
curl -fsS -X PUT -H "Content-Type: image/jpeg" --data-binary @"path/to/poster.jpg" "https://videos.test/api/dl/videos/<vid-id>/poster?exp=<exp>&sig=<sig>"
# the small preview copy (MP4, 540 px wide, up to 12 MB): ffmpeg -i video.mp4 -vf scale=540:-2 -c:v libx264 -preset slow -crf 30 -c:a aac -b:a 64k -movflags +faststart preview.mp4
curl -fsS -X PUT -H "Content-Type: video/mp4" --data-binary @"path/to/preview.mp4" "https://videos.test/api/dl/videos/<vid-id>/preview?exp=<exp>&sig=<sig>"
```

The links work for two hours. The video link takes one upload.