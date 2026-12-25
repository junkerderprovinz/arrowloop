package job

import (
	"encoding/json"
	"time"

	"github.com/junkerderprovinz/arrowloop/internal/plan"
)

// inTodaysShape converts a raw configuration and reports whether anything in
// it was in the shape of an older version. An unparseable document comes back
// untouched, so the decoder reports the real error.
func inTodaysShape(data []byte) ([]byte, bool) {
	var doc map[string]any
	if err := json.Unmarshal(data, &doc); err != nil || !convert(doc) {
		return data, false
	}
	out, err := json.Marshal(doc)
	if err != nil {
		return data, false
	}
	return out, true
}

// convert rewrites the settings of doc that older versions kept in another
// shape and reports whether there were any.
func convert(doc map[string]any) bool {
	found := inheritDefaults(doc)
	for _, j := range docJobs(doc) {
		found = joinTries(j) || found
	}
	return found
}

// triesLadder is how the pauses grew while a job set its number of tries and
// the longest pause between them.
var triesLadder = []time.Duration{
	5 * time.Second, 10 * time.Second, 20 * time.Second, 30 * time.Second, time.Minute,
	2 * time.Minute, 5 * time.Minute, 10 * time.Minute, 20 * time.Minute, 30 * time.Minute, time.Hour,
}

// joinTries turns the tries after a lost connection and the longest pause
// between them into the wait they added up to, and reports whether j had
// either. A value outside the limits it had counts as left out.
func joinTries(j map[string]any) bool {
	rawTries, rawPause := lookup(j, "reconnectTries"), lookup(j, "reconnectPause")
	if rawTries == nil && rawPause == nil {
		return false
	}
	drop(j, "reconnectTries")
	drop(j, "reconnectPause")
	if !isBlank(lookup(j, "reconnectFor")) {
		return true
	}

	tries, longest := 6, time.Minute
	if n, ok := rawTries.(float64); ok && n >= 1 && n <= 100 {
		tries = int(n)
	}
	text, _ := rawPause.(string)
	if d, err := time.ParseDuration(text); err == nil && d >= 5*time.Second && d <= time.Hour {
		longest = d
	}
	var wait time.Duration
	for i := range tries {
		wait += min(triesLadder[min(i, len(triesLadder)-1)], longest)
	}
	if wait > time.Minute {
		wait = wait.Round(time.Minute)
	}
	if wait != plan.DefaultOptions().ReconnectFor {
		put(j, "reconnectFor", wait.String())
	}
	return true
}
