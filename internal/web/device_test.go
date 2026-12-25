package web_test

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/junkerderprovinz/arrowloop/internal/hold"
	"github.com/junkerderprovinz/arrowloop/internal/job"
	"github.com/junkerderprovinz/arrowloop/internal/web"
)

// deviceServer is a server with a hold store, as the phone build has.
func deviceServer(t *testing.T) (*httptest.Server, *hold.Store) {
	t.Helper()
	h := newHarness(t)
	held := hold.New()
	s := &web.Server{History: h.history, Runner: h.runner, Hold: held}
	srv := httptest.NewServer(s.Handler())
	t.Cleanup(srv.Close)
	return srv, held
}

func TestWithoutAHoldStoreThereIsNoDeviceRoute(t *testing.T) {
	h := newHarness(t)
	resp, err := h.srv.Client().Get(h.srv.URL + "/api/device")
	if err != nil {
		t.Fatalf("GET: %v", err)
	}
	defer resp.Body.Close()
	// 404 rather than the interface's HTML with a 200.
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("a build with nothing to report to answered /api/device with %s", resp.Status)
	}
}

func TestAReportReachesTheConditionThatHoldsRuns(t *testing.T) {
	srv, held := deviceServer(t)

	req, _ := http.NewRequest(http.MethodPut, srv.URL+"/api/device",
		strings.NewReader(`{"reason":"this phone is on battery"}`))
	req.Header.Set("Content-Type", "application/json")
	resp, err := srv.Client().Do(req)
	if err != nil {
		t.Fatalf("PUT: %v", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("PUT /api/device: %s", resp.Status)
	}

	// What was posted has to reach the condition the runner asks, not only
	// the endpoint that reads it back.
	if err := held.Condition()(context.Background(), job.Job{Name: "photos"}); err == nil {
		t.Fatal("a reported reason did not reach the condition")
	}

	var state hold.State
	resp2, err := srv.Client().Get(srv.URL + "/api/device")
	if err != nil {
		t.Fatalf("GET: %v", err)
	}
	defer resp2.Body.Close()
	if err := json.NewDecoder(resp2.Body).Decode(&state); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if state.Reason != "this phone is on battery" {
		t.Fatalf("the reason read back wrong: %+v", state)
	}
}

func TestAReportThatChangesTheDeviceReachesTheOpenPages(t *testing.T) {
	h := newHarness(t)
	s := &web.Server{History: h.history, Runner: h.runner, Hold: hold.New()}
	events, stop := h.runner.Subscribe()
	defer stop()
	heard := func(body string) bool {
		t.Helper()
		rec := httptest.NewRecorder()
		s.Handler().ServeHTTP(rec, httptest.NewRequest(http.MethodPut, "/api/device", strings.NewReader(body)))
		if rec.Code != http.StatusOK {
			t.Fatalf("PUT /api/device: %d", rec.Code)
		}
		select {
		case ev := <-events:
			return ev.Phase == "device"
		default:
			return false
		}
	}
	const wifi = `{"wifi":{"name":"Home","addresses":["192.168.1.20"]}}`
	if !heard(wifi) {
		t.Error("the first report told nobody")
	}
	if heard(wifi) {
		t.Error("the same report again told the pages to read the jobs again")
	}
	if !heard(`{"mobile":true,"metered":true}`) {
		t.Error("going from wifi to mobile data told nobody")
	}
}

func TestCapabilitiesSayWhetherTheInstanceIsAPhone(t *testing.T) {
	h := newHarness(t)
	for deployment, phone := range map[string]bool{"phone": true, "container": false, "server": false, "desktop": false} {
		s := &web.Server{History: h.history, Runner: h.runner, Hold: hold.New(), Deployment: deployment}
		rec := httptest.NewRecorder()
		s.Handler().ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/capabilities", nil))
		var can map[string]any
		if err := json.NewDecoder(rec.Body).Decode(&can); err != nil {
			t.Fatalf("decode: %v", err)
		}
		if can["device"] != phone {
			t.Errorf("a %s answers %v, want %v", deployment, can["device"], phone)
		}
	}
}

func TestAReportedWifiReachesTheRunner(t *testing.T) {
	from := hold.Leaves()
	if len(from) == 0 {
		t.Skip("this machine has no route to leave by")
	}
	srv, held := deviceServer(t)
	body, _ := json.Marshal(map[string]any{"reason": "", "wifi": hold.Wifi{Name: "Home", Addresses: from}})
	req, _ := http.NewRequest(http.MethodPut, srv.URL+"/api/device", bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	resp, err := srv.Client().Do(req)
	if err != nil {
		t.Fatalf("PUT: %v", err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("PUT /api/device: %s", resp.Status)
	}
	if got := held.Wifi(); got != "Home" {
		t.Fatalf("the runner hears of the wifi %q, want Home", got)
	}
}

func TestTheReportedNetworkReachesTheCondition(t *testing.T) {
	srv, held := deviceServer(t)
	req, _ := http.NewRequest(http.MethodPut, srv.URL+"/api/device",
		strings.NewReader(`{"reason":"","mobile":true,"metered":true,"roaming":true}`))
	req.Header.Set("Content-Type", "application/json")
	resp, err := srv.Client().Do(req)
	if err != nil {
		t.Fatalf("PUT: %v", err)
	}
	_ = resp.Body.Close()
	ask := func(j job.Job) error {
		j.Left, j.Right = t.TempDir(), "cloud:photos"
		return held.Condition()(context.Background(), j)
	}
	if err := ask(job.Job{NoMobile: true}); !errors.Is(err, job.HeldMobile) {
		t.Errorf("a job kept off mobile data came to %v, want HeldMobile", err)
	}
	if err := ask(job.Job{NoRoaming: true}); !errors.Is(err, job.HeldRoaming) {
		t.Errorf("a job kept from roaming came to %v, want HeldRoaming", err)
	}
}

func TestTheJobListSaysWhichJobsWaitForAnotherNetwork(t *testing.T) {
	h := engineFor(t, `{"jobs":[
		{"name":"photos","left":"%[1]s/left","right":"cloud:photos","state":"%[1]s/a.db","schedule":"@hourly","noMobile":true},
		{"name":"notes","left":"%[1]s/left","right":"cloud:notes","state":"%[1]s/b.db","schedule":"@hourly"},
		{"name":"by hand","left":"%[1]s/left","right":"cloud:hand","state":"%[1]s/c.db","noMobile":true}]}`)
	held := hold.New()
	held.Report(hold.Device{Mobile: true, Metered: true})
	srv := httptest.NewServer((&web.Server{History: h.history, Runner: h.runner, Hold: held}).Handler())
	defer srv.Close()

	resp, err := srv.Client().Get(srv.URL + "/api/jobs")
	if err != nil {
		t.Fatalf("GET: %v", err)
	}
	defer func() { _ = resp.Body.Close() }()
	var jobs []struct{ Name, Held string }
	if err := json.NewDecoder(resp.Body).Decode(&jobs); err != nil {
		t.Fatalf("decode: %v", err)
	}
	want := map[string]string{"photos": "mobile", "notes": "", "by hand": ""}
	if len(jobs) != len(want) {
		t.Fatalf("the list has %d jobs, want %d", len(jobs), len(want))
	}
	for _, j := range jobs {
		if j.Held != want[j.Name] {
			t.Errorf("%s is held for %q, want %q", j.Name, j.Held, want[j.Name])
		}
	}
}

func TestAWakeUpForAChangeRunsTheWatchingJobs(t *testing.T) {
	h := engineFor(t, `{"jobs":[{"name":"camera","left":"%[1]s/left","right":"%[1]s/right","state":"%[1]s/camera.db","direction":"leftToRight","schedule":"0 * * * *","watch":true,"quietPeriod":"0s"}]}`)
	ran := func(body string) int {
		t.Helper()
		resp := h.post(t, "/api/run-due", body)
		defer resp.Body.Close()
		var due struct{ Ran int }
		if err := json.NewDecoder(resp.Body).Decode(&due); err != nil {
			t.Fatalf("decode: %v", err)
		}
		return due.Ran
	}
	ran(`{}`)

	if got := ran(`{}`); got != 0 {
		t.Fatalf("a wake-up by the clock ran %d jobs before their turn, want none", got)
	}
	if got := ran(`{"changed":true}`); got != 1 {
		t.Errorf("a wake-up for a change ran %d jobs, want the watching one", got)
	}
}

func TestAWakeUpForAChangeRunsOnlyTheJobThatHoldsTheFile(t *testing.T) {
	h := engineFor(t, `{"jobs":[{"name":"camera","left":"%[1]s/left","right":"%[1]s/right","state":"%[1]s/camera.db","direction":"leftToRight","schedule":"0 * * * *","watch":true,"quietPeriod":"0s"}]}`)
	ran := func(paths ...string) int {
		t.Helper()
		body, _ := json.Marshal(map[string]any{"changed": true, "paths": paths})
		resp := h.post(t, "/api/run-due", string(body))
		defer resp.Body.Close()
		var due struct{ Ran int }
		if err := json.NewDecoder(resp.Body).Decode(&due); err != nil {
			t.Fatalf("decode: %v", err)
		}
		return due.Ran
	}
	h.post(t, "/api/run-due", `{}`).Body.Close()

	if got := ran(h.dir + "/elsewhere/IMG_1.jpg"); got != 0 {
		t.Fatalf("a change outside the job's folder ran %d jobs, want none", got)
	}
	if got := ran(h.left + "/IMG_1.jpg"); got != 1 {
		t.Errorf("a change inside the job's folder ran %d jobs, want the job", got)
	}
}
