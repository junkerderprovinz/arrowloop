package web_test

import (
	"context"
	"encoding/json"
	"net/http"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/rclone/rclone/fs"
	"github.com/rclone/rclone/fs/accounting"
	"github.com/rclone/rclone/fs/operations"
	"github.com/rclone/rclone/fs/sync"

	"github.com/junkerderprovinz/arrowloop/internal/peerfs"
	"github.com/junkerderprovinz/arrowloop/internal/shares"
)

func TestTheRelayBridgeExistsOnlyWhileServingAGroup(t *testing.T) {
	a := newNode(t, "")
	if status, _ := a.send(t, http.MethodGet, "/relay/bridge", ""); status != http.StatusNotFound {
		t.Errorf("the bridge with the switch off = %d, want 404", status)
	}
	a.saveRelay(t, `{"serve":true}`)
	makePhrase(t, a)
	if status, _ := a.send(t, http.MethodGet, "/relay/bridge", ""); status == http.StatusNotFound {
		t.Error("the bridge of an instance serving its group answers 404")
	}
}

// share makes folder the share "docs" of n, open for writing.
func (n *node) share(t *testing.T, folder string) {
	t.Helper()
	list, err := json.Marshal([]map[string]any{{"id": "docs", "name": "Documents", "path": folder, "write": true}})
	if err != nil {
		t.Fatal(err)
	}
	if status, body := n.send(t, http.MethodPut, "/api/settings", `{"shares":`+string(list)+`}`); status != http.StatusOK {
		t.Fatalf("saving the shares = %d %s", status, body)
	}
}

func TestAPairedInstanceSyncsIntoAFolderAnotherShares(t *testing.T) {
	// Paired through a relay one of them serves, so the files cross the
	// bridge there.
	a := newNode(t, "")
	a.saveRelay(t, `{"serve":true,"relayUrl":"`+a.srv.URL+`"}`)
	b := newNode(t, a.srv.URL+"/relay/connect")
	aID, _ := pair(t, a, b)
	shared := t.TempDir()
	a.share(t, shared)
	peerfs.Use(b.server.Peer)
	t.Cleanup(func() { peerfs.Use(nil) })

	src := t.TempDir()
	when := time.Date(2026, 7, 8, 9, 10, 11, 0, time.UTC)
	for name, content := range map[string]string{"a.txt": "from the cellar", "deep/b.txt": "from the attic"} {
		p := filepath.Join(src, filepath.FromSlash(name))
		if err := os.MkdirAll(filepath.Dir(p), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(p, []byte(content), 0o644); err != nil {
			t.Fatal(err)
		}
		if err := os.Chtimes(p, when, when); err != nil {
			t.Fatal(err)
		}
	}

	ctx := accounting.WithStatsGroup(context.Background(), t.Name())
	local, err := fs.NewFs(ctx, src)
	if err != nil {
		t.Fatal(err)
	}
	remote, err := fs.NewFs(ctx, ":arrowloop-peer,member="+aID+",share=docs:inbox")
	if err != nil {
		t.Fatal(err)
	}
	eventually(t, "the share listed from the other instance", func() bool {
		_, err := remote.List(ctx, "")
		return err == nil || err == fs.ErrorDirNotFound
	})
	if err := sync.Sync(ctx, remote, local, false); err != nil {
		t.Fatalf("sync into the share: %v", err)
	}
	raw, err := os.ReadFile(filepath.Join(shared, "inbox", "deep", "b.txt"))
	if err != nil || string(raw) != "from the attic" {
		t.Errorf("the shared folder holds %q, %v", raw, err)
	}
	if err := operations.CheckDownload(ctx, &operations.CheckOpt{Fdst: remote, Fsrc: local}); err != nil {
		t.Errorf("the share read back differs: %v", err)
	}
}

func TestTheTargetFormListsTheFoldersAPairedInstanceShares(t *testing.T) {
	url := testRelay(t)
	a := newNode(t, url)
	b := newNode(t, url)
	aID, _ := pair(t, a, b)
	a.share(t, t.TempDir())

	var listed []shares.Shared
	eventually(t, "the other instance's shares", func() bool {
		status, body := b.send(t, http.MethodGet, "/api/instances/"+aID+"/shares", "")
		return status == http.StatusOK && json.Unmarshal(body, &listed) == nil
	})
	want := shares.Shared{ID: "docs", Name: "Documents", Write: true}
	if len(listed) != 1 || listed[0] != want {
		t.Errorf("the shares listed = %+v, want %+v", listed, want)
	}
}
