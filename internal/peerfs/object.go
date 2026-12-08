package peerfs

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strconv"
	"time"

	"github.com/rclone/rclone/fs"
	"github.com/rclone/rclone/fs/hash"
	"github.com/rclone/rclone/lib/readers"

	"github.com/junkerderprovinz/arrowloop/internal/shares"
)

// Object is a file in a share of another instance.
type Object struct {
	fs      *Fs
	remote  string
	size    int64
	modTime time.Time
}

func (f *Fs) object(remote string, e shares.Entry) *Object {
	return &Object{fs: f, remote: remote, size: e.Size, modTime: time.Unix(0, e.ModTime)}
}

// Fs is the folder the file was found in.
func (o *Object) Fs() fs.Info { return o.fs }

func (o *Object) String() string {
	if o == nil {
		return "<nil>"
	}
	return o.remote
}

// Remote is the file's path below the folder.
func (o *Object) Remote() string { return o.remote }

// ModTime is the file's modification time.
func (o *Object) ModTime(context.Context) time.Time { return o.modTime }

// Size is the file's length in bytes.
func (o *Object) Size() int64 { return o.size }

// Hash is never known; see Fs.Hashes.
func (o *Object) Hash(context.Context, hash.Type) (string, error) { return "", hash.ErrUnsupported }

// Storable is true: every file in a share can be copied.
func (o *Object) Storable() bool { return true }

// SetModTime sets the file's modification time.
func (o *Object) SetModTime(ctx context.Context, t time.Time) error {
	var e shares.Entry
	if err := o.fs.post(ctx, "mtime", map[string]any{"path": o.fs.inShare(o.remote), "mtime": t.UnixNano()}, &e); err != nil {
		return err
	}
	o.modTime = time.Unix(0, e.ModTime)
	return nil
}

// Open reads the file, from the offset a SeekOption or RangeOption gives. The
// member sends the rest of the file, so the end of a range is cut here.
func (o *Object) Open(ctx context.Context, options ...fs.OpenOption) (io.ReadCloser, error) {
	p, err := peer()
	if err != nil {
		return nil, err
	}
	var offset int64
	limit := int64(-1)
	for _, option := range options {
		switch x := option.(type) {
		case *fs.SeekOption:
			offset = x.Offset
		case *fs.RangeOption:
			offset, limit = x.Decode(o.size)
		}
	}
	release, err := slot(ctx, false, o.fs.opt.Member)
	if err != nil {
		return nil, err
	}
	target := o.fs.filePath(o.remote) + "?offset=" + strconv.FormatInt(offset, 10)
	var body io.ReadCloser
	err = again(ctx, func() error {
		status, b, err := p.Stream(ctx, o.fs.opt.Member, target)
		if err != nil {
			return carried(ctx, err)
		}
		if status == http.StatusOK {
			body = b
			return nil
		}
		refusedBody, _ := io.ReadAll(io.LimitReader(b, 64<<10))
		_ = b.Close()
		return refusal(status, refusedBody)
	})
	if err != nil {
		release()
		return nil, err
	}
	if limit >= 0 {
		body = readers.NewLimitedReadCloser(body, limit)
	}
	return &released{ReadCloser: body, release: release}, nil
}

// released gives its slot back once the stream is closed.
type released struct {
	io.ReadCloser
	release func()
	done    bool
}

func (r *released) Close() error {
	err := r.ReadCloser.Close()
	if !r.done {
		r.done = true
		r.release()
	}
	return err
}

// Update sends in, which is src.Size() bytes long, over the file. The member
// keeps it only once all of it arrived.
func (o *Object) Update(ctx context.Context, in io.Reader, src fs.ObjectInfo, options ...fs.OpenOption) error {
	p, err := peer()
	if err != nil {
		return err
	}
	size := src.Size()
	if size < 0 {
		return errors.New("a paired device takes a file only when its size is known up front")
	}
	release, err := slot(ctx, true, o.fs.opt.Member)
	if err != nil {
		return err
	}
	defer release()
	target := o.fs.filePath(o.remote) + "?mtime=" + strconv.FormatInt(src.ModTime(ctx).UnixNano(), 10)
	// The body may be partly read even when the member turns the upload away,
	// so a busy member is left to rclone's retries, which open the source
	// again.
	status, answer, err := p.Upload(ctx, o.fs.opt.Member, target, in, size)
	if err != nil {
		return carried(ctx, err)
	}
	if status != http.StatusOK {
		return refusal(status, answer)
	}
	var e shares.Entry
	if err := json.Unmarshal(answer, &e); err != nil {
		return err
	}
	o.size, o.modTime = e.Size, time.Unix(0, e.ModTime)
	return nil
}

// Remove deletes the file.
func (o *Object) Remove(ctx context.Context) error {
	return o.fs.post(ctx, "delete", map[string]any{"path": o.fs.inShare(o.remote)}, nil)
}

var _ fs.Object = (*Object)(nil)
