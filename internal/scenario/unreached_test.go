package scenario

import (
	"context"
	"net"
	"testing"
	"time"

	rclonefs "github.com/rclone/rclone/fs"

	_ "github.com/rclone/rclone/backend/webdav"

	"github.com/junkerderprovinz/arrowloop/internal/engine"
	"github.com/junkerderprovinz/arrowloop/internal/failure"
)

// A server that takes the connection and never answers costs a run about one
// connect timeout, and the run names it as out of reach.
func TestAServerThatNeverAnswersEndsTheRunWithinAboutOneConnectTimeout(t *testing.T) {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatalf("listen: %v", err)
	}
	t.Cleanup(func() { ln.Close() })
	go func() {
		for {
			conn, err := ln.Accept()
			if err != nil {
				return
			}
			t.Cleanup(func() { conn.Close() })
		}
	}()

	ctx, ci := rclonefs.AddConfig(context.Background())
	ci.ConnectTimeout = rclonefs.Duration(200 * time.Millisecond)
	j := newJob(t, quick())
	right, err := rclonefs.NewFs(ctx, ":webdav,url='http://"+ln.Addr().String()+"':")
	if err != nil {
		t.Fatalf("right fs: %v", err)
	}
	j.ends.Right = right

	done := make(chan error, 1)
	go func() {
		_, _, err := engine.Prepare(ctx, j.ends, j.db, j.opt)
		done <- err
	}()
	select {
	case err := <-done:
		if f := failure.OfError(err); f == nil || f.Code != failure.Unreachable {
			t.Fatalf("got %v, want a server out of reach", err)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("the run still waits for a server that never answers")
	}
}
