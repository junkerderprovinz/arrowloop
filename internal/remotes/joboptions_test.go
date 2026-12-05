package remotes_test

import (
	"testing"

	_ "github.com/rclone/rclone/backend/sftp"

	"github.com/junkerderprovinz/arrowloop/internal/remotes"
)

// A job's own switch decides whether links are kept, so the target form would
// only offer a second place for the same setting.
func TestSFTPFormLeavesOutTheLinksOption(t *testing.T) {
	for _, b := range remotes.Backends() {
		if b.Name != "sftp" {
			continue
		}
		for _, o := range b.Options {
			if o.Name == "links" {
				t.Fatal("the sftp form offers links, which the job sets")
			}
		}
		return
	}
	t.Fatal("sftp is not compiled in")
}
