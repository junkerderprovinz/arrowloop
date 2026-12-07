package daemon

import (
	"encoding/json"
	"testing"
	"time"
)

func TestTheSpeedIsTheBytesOverTheLastFewSeconds(t *testing.T) {
	var gauge speedometer
	start := time.Date(2027, 3, 1, 12, 0, 0, 0, time.UTC)
	gauge.read(start, 0)

	// A steady megabyte a second, read twice a second.
	for i := 1; i <= 200; i++ {
		got := gauge.read(start.Add(time.Duration(i)*500*time.Millisecond), int64(i)*512*1024)
		if got != 1024*1024 {
			t.Fatalf("%.1f s into a steady megabyte a second the speed reads %d", float64(i)/2, got)
		}
	}
	if len(gauge.steps) > int(speedSpan/(500*time.Millisecond))+1 {
		t.Errorf("the gauge keeps %d steps, which is more than its span needs", len(gauge.steps))
	}
}

// Nothing moving is no speed, once the last bytes are older than the span, so
// the card shows none instead of the last one for ever.
func TestTheSpeedFallsToNothingWhenTheBytesStop(t *testing.T) {
	var gauge speedometer
	start := time.Date(2027, 3, 1, 12, 0, 0, 0, time.UTC)
	gauge.read(start, 0)
	gauge.read(start.Add(time.Second), 4096)

	var got int64
	for i := 2; i <= 2+int(speedSpan/time.Second)+1; i++ {
		got = gauge.read(start.Add(time.Duration(i)*time.Second), 4096)
	}
	if got != 0 {
		t.Errorf("with no bytes for longer than the span the speed reads %d", got)
	}
}

// rclone may reset its counters; a negative speed would read as nonsense.
func TestACountThatGoesDownStartsTheMeasurementAgain(t *testing.T) {
	var gauge speedometer
	start := time.Date(2027, 3, 1, 12, 0, 0, 0, time.UTC)
	gauge.read(start, 10_000)
	if got := gauge.read(start.Add(time.Second), 100); got != 0 {
		t.Errorf("a reset count reads %d", got)
	}
	if got := gauge.read(start.Add(2*time.Second), 1100); got != 1000 {
		t.Errorf("after the reset a kilobyte a second reads %d", got)
	}
}

func TestAMovingFrameCarriesTheSpeedOnlyWhileBytesMove(t *testing.T) {
	raw, err := json.Marshal(Event{Job: "Fotos", Phase: "moving", Speed: 3_500_000})
	if err != nil {
		t.Fatalf("marshal: %v", err)
	}
	var back map[string]any
	if err := json.Unmarshal(raw, &back); err != nil {
		t.Fatalf("unmarshal: %v", err)
	}
	if back["speed"] != float64(3_500_000) {
		t.Errorf("the speed came back as %v: %s", back["speed"], raw)
	}

	still, err := json.Marshal(Event{Job: "Fotos", Phase: "moving"})
	if err != nil {
		t.Fatalf("marshal: %v", err)
	}
	var second map[string]any
	if err := json.Unmarshal(still, &second); err != nil {
		t.Fatalf("unmarshal: %v", err)
	}
	if _, there := second["speed"]; there {
		t.Errorf("a frame with nothing moving carried a speed: %s", still)
	}
}

// Google Drive and other chunked uploads read a whole chunk at once and then
// send it for seconds, so rclone's count climbs in steps.
func TestTheSpeedStaysSteadyWhileAnUploadSendsItsChunks(t *testing.T) {
	var gauge speedometer
	start := time.Date(2027, 3, 1, 12, 0, 0, 0, time.UTC)
	const chunk = 8 << 20
	const ticksPerChunk = 7
	want := float64(chunk) / (ticksPerChunk * 0.5)

	var bytes int64
	for i := 0; i <= 120; i++ {
		if i%ticksPerChunk == 0 {
			bytes += chunk
		}
		got := gauge.read(start.Add(time.Duration(i)*500*time.Millisecond), bytes)
		if i < 2*ticksPerChunk {
			continue
		}
		if ratio := float64(got) / want; ratio < 0.85 || ratio > 1.15 {
			t.Fatalf("%.1f s into the upload the speed reads %d, the line carries %.0f", float64(i)/2, got, want)
		}
	}
}

func TestTheSpeedCarriesOnAcrossTheGapBetweenTwoFiles(t *testing.T) {
	var gauge speedometer
	start := time.Date(2027, 3, 1, 12, 0, 0, 0, time.UTC)
	at := func(tick int) time.Time { return start.Add(time.Duration(tick) * 500 * time.Millisecond) }
	const perTick = 512 << 10

	var bytes int64
	gauge.read(at(0), 0)
	for i := 1; i <= 10; i++ {
		bytes += perTick
		gauge.read(at(i), bytes)
	}
	// The first file is across; its checksum and the second file's opening
	// move nothing for three seconds.
	for i := 11; i <= 16; i++ {
		if got := gauge.read(at(i), bytes); got < 1<<20/2 {
			t.Fatalf("%.1f s after the first file the speed reads %d", float64(i-10)/2, got)
		}
	}
	for i := 17; i <= 20; i++ {
		bytes += perTick
		if got := gauge.read(at(i), bytes); got < 1<<20/2 {
			t.Fatalf("the second file starts at a speed of %d", got)
		}
	}
}

func TestTheSpeedHoldsOnALineWhereOneChunkTakesLongerThanTheSpan(t *testing.T) {
	var gauge speedometer
	start := time.Date(2027, 3, 1, 12, 0, 0, 0, time.UTC)
	const chunk = 8 << 20
	const ticksPerChunk = 33

	var bytes int64
	for i := 0; i <= 200; i++ {
		if i%ticksPerChunk == 0 {
			bytes += chunk
		}
		got := gauge.read(start.Add(time.Duration(i)*500*time.Millisecond), bytes)
		if i >= 2*ticksPerChunk && got == 0 {
			t.Fatalf("%.1f s into a slow upload the speed reads nothing", float64(i)/2)
		}
	}
}

func TestTheSpeedFallsToNothingWhenASteadyRunStalls(t *testing.T) {
	var gauge speedometer
	start := time.Date(2027, 3, 1, 12, 0, 0, 0, time.UTC)
	at := func(tick int) time.Time { return start.Add(time.Duration(tick) * 500 * time.Millisecond) }

	for i := 0; i <= 40; i++ {
		gauge.read(at(i), int64(i)*512*1024)
	}
	got := gauge.read(at(40+int(speedSpan/(500*time.Millisecond))+1), 40*512*1024)
	if got != 0 {
		t.Errorf("a run that moved nothing for longer than the span reads %d", got)
	}
}
