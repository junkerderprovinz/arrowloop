package web_test

import (
	"net/http"
	"sync"
	"testing"
	"time"
)

// The phone's engine service asks what is under way to tell whether to keep
// the app in the foreground, and what to say in its notification.
func TestWorkingListsAPreviewUnderWay(t *testing.T) {
	h := newHarness(t)
	open := make(chan struct{})
	var once sync.Once
	release := func() { once.Do(func() { close(open) }) }
	t.Cleanup(release)
	h.runner.SetAccess(func(string) error {
		<-open
		return nil
	})

	answered := make(chan int, 1)
	go func() {
		resp, err := h.srv.Client().Get(h.srv.URL + "/api/jobs/photos/plan")
		if err != nil {
			answered <- 0
			return
		}
		resp.Body.Close()
		answered <- resp.StatusCode
	}()

	type work struct {
		Job     string `json:"job"`
		Preview bool   `json:"preview"`
		Queued  bool   `json:"queued"`
	}
	var working []work
	deadline := time.Now().Add(5 * time.Second)
	for {
		h.get(t, "/api/working", &working)
		if len(working) > 0 {
			break
		}
		if time.Now().After(deadline) {
			t.Fatal("the preview never showed as under way")
		}
		time.Sleep(10 * time.Millisecond)
	}
	if len(working) != 1 || working[0] != (work{Job: "photos", Preview: true}) {
		t.Errorf("under way while photos is previewed: %+v", working)
	}

	release()
	if code := <-answered; code != http.StatusOK {
		t.Fatalf("the preview answered %d", code)
	}
	h.get(t, "/api/working", &working)
	if len(working) != 0 {
		t.Errorf("a finished preview is still under way: %+v", working)
	}
}

func TestWorkingListsARunUnderWay(t *testing.T) {
	h := newHarness(t)
	open := make(chan struct{})
	var once sync.Once
	release := func() { once.Do(func() { close(open) }) }
	t.Cleanup(release)
	h.runner.SetAccess(func(string) error {
		<-open
		return nil
	})
	resp := h.post(t, "/api/jobs/photos/run", ``)
	resp.Body.Close()

	type work struct {
		Job     string `json:"job"`
		Preview bool   `json:"preview"`
		Speed   int64  `json:"speed"`
	}
	var working []work
	deadline := time.Now().Add(5 * time.Second)
	for {
		h.get(t, "/api/working", &working)
		if len(working) > 0 {
			break
		}
		if time.Now().After(deadline) {
			t.Fatal("the run never showed as under way")
		}
		time.Sleep(10 * time.Millisecond)
	}
	if len(working) != 1 || working[0] != (work{Job: "photos"}) {
		t.Errorf("under way while photos runs: %+v", working)
	}
	release()
	waitForRun(t, h, 1)
}
