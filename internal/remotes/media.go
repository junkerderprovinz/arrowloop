package remotes

import (
	"encoding/json"
	"net"
	"strings"
	"time"

	rclonefs "github.com/rclone/rclone/fs"
)

// Only the Android host sets this. Indexing must never fail a transfer or
// wait for MediaStore. Docs.kt batches the paths and filters by media type.
func (f *localFs) mediaChanged(remote string) {
	if f.notify == nil || strings.HasSuffix(remote, ".partial") {
		return
	}
	f.notify(f.path(remote))
}

func notifyMedia(mediaSocket, path string) {
	if !strings.HasPrefix(path, "/storage/") && !strings.HasPrefix(path, "/sdcard/") {
		return
	}
	deadline := time.Now().Add(100 * time.Millisecond)
	dialer := net.Dialer{Deadline: deadline}
	conn, err := dialer.Dial("unix", mediaSocket)
	if err != nil {
		return
	}
	defer conn.Close()
	_ = conn.SetWriteDeadline(deadline)
	_ = json.NewEncoder(conn).Encode(map[string]string{"op": "scan", "path": path})
}

// Multi-threaded transfers bypass Put and Update.
type mediaWriter struct {
	rclonefs.WriterAtCloser
	fs     *localFs
	remote string
}

func (w *mediaWriter) Close() error {
	err := w.WriterAtCloser.Close()
	if err == nil {
		w.fs.mediaChanged(w.remote)
	}
	return err
}
