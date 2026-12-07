package web_test

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/rclone/rclone/fs"
	"github.com/rclone/rclone/fs/accounting"
	"github.com/rclone/rclone/fs/operations"
	"github.com/rclone/rclone/fs/sync"

	"github.com/coder/websocket"
	"github.com/junkerderprovinz/parleyport/kit/relay"

	"github.com/junkerderprovinz/arrowloop/internal/peerfs"
	"github.com/junkerderprovinz/arrowloop/internal/remotes"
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

// relayWithBridges is a relay that opens bridges, and returns the address the
// instances connect to.
func relayWithBridges(t *testing.T) string {
	t.Helper()
	r := relay.New()
	mux := http.NewServeMux()
	mux.Handle("/relay/connect", r)
	mux.HandleFunc("/relay/bridge", r.ServeBridge)
	srv := httptest.NewServer(mux)
	t.Cleanup(srv.Close)
	return srv.URL + "/relay/connect"
}

// checkPairedTarget pairs two instances on relayURL, makes a share of the
// first a target of the second and checks that target there.
func checkPairedTarget(t *testing.T, relayURL string) checkAnswer {
	t.Helper()
	withRcloneConfig(t)
	a := newNode(t, relayURL)
	b := newNode(t, relayURL)
	aID, _ := pair(t, a, b)
	a.share(t, t.TempDir())
	peerfs.Use(b.server.Peer)
	t.Cleanup(func() { peerfs.Use(nil) })
	if err := remotes.Save("cellar", peerfs.Name, map[string]string{"member": aID, "share": "docs"}); err != nil {
		t.Fatal(err)
	}
	var got checkAnswer
	eventually(t, "the share listed from the other instance", func() bool {
		got = postCheck(t, b.srv, "/api/remotes/cellar/check", nil)
		return got.OK
	})
	return got
}

func TestAPairedDeviceABridgeReachesIsSimplyConnected(t *testing.T) {
	if got := checkPairedTarget(t, relayWithBridges(t)); got.RelayOnly != "" {
		t.Errorf("check %+v, want files to get through the bridge", got)
	}
}

func TestAPairedDeviceOnARelayWithoutBridgesIsReachableOnlyThroughTheRelay(t *testing.T) {
	if got := checkPairedTarget(t, testRelay(t)); got.RelayOnly != "noRoute" {
		t.Errorf("check %+v, want it reachable only through the relay, with no route for files", got)
	}
}

// spentRelay is a relay whose group has used up the day's allowance, so it
// turns every bridge away in its own words as the bridge opens.
func spentRelay(t *testing.T) string {
	t.Helper()
	mux := http.NewServeMux()
	mux.Handle("/relay/connect", relay.New())
	mux.HandleFunc("/relay/bridge", func(w http.ResponseWriter, r *http.Request) {
		c, err := websocket.Accept(w, r, nil)
		if err != nil {
			return
		}
		if _, _, err := c.Read(r.Context()); err == nil {
			_ = c.Close(websocket.StatusPolicyViolation, "this relay carries no more for this group today, or for anyone this month")
		}
	})
	srv := httptest.NewServer(mux)
	t.Cleanup(srv.Close)
	return srv.URL + "/relay/connect"
}

func TestAPairedDeviceBehindASpentRelayIsReachableOnlyThroughTheRelay(t *testing.T) {
	if got := checkPairedTarget(t, spentRelay(t)); got.RelayOnly != "limit" {
		t.Errorf("check %+v, want it reachable only through the relay, whose limit is used up", got)
	}
}
