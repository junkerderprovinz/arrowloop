package engine

import (
	"context"
	"errors"
	"path"
	"strings"

	"github.com/rclone/rclone/fs"

	"github.com/junkerderprovinz/arrowloop/internal/apply"
	"github.com/junkerderprovinz/arrowloop/internal/pathid"
	"github.com/junkerderprovinz/arrowloop/internal/scan"
	"github.com/junkerderprovinz/arrowloop/internal/state"
)

// recordedFoldCase is what is known without asking a side: the job's own
// answer, what the sides say about themselves, or how the record is keyed.
func recordedFoldCase(ctx context.Context, ends apply.Ends, db *state.DB, opt Options) (bool, error) {
	if opt.ForceFoldCase != nil {
		return *opt.ForceFoldCase, nil
	}
	if caseInsensitive(ends.Left) || caseInsensitive(ends.Right) {
		return true, nil
	}
	return db.FoldsCase(ctx)
}

func caseInsensitive(f fs.Fs) bool {
	if f == nil {
		return false
	}
	features := f.Features()
	return features != nil && features.CaseInsensitive
}

// listedFoldCase decides whether names are matched case-insensitively, one
// answer for the whole job (see pathid.Key). A Windows share mounted on Linux
// says that case counts when it does not, and so do phone storage, SFTP and a
// paired device, so a side that says so is asked for one of its files under
// another spelling. The listings are keyed by recorded, which stands where
// that settles nothing.
func listedFoldCase(ctx context.Context, ends apply.Ends, left, right *scan.Listing, recorded bool, opt Options) bool {
	if opt.ForceFoldCase != nil || caseInsensitive(ends.Left) || caseInsensitive(ends.Right) {
		return recorded
	}
	leftFolds, leftSure := opensAnyCase(ctx, ends.Left, left.Files, recorded)
	if leftFolds {
		return true
	}
	rightFolds, rightSure := opensAnyCase(ctx, ends.Right, right.Files, recorded)
	if rightFolds {
		return true
	}
	return recorded && (!leftSure || !rightSure)
}

// opensAnyCase reports whether f opens a file whatever the case of its name,
// and whether that could be found out. files is what f lists, with keys that
// ignore case if folded. Object stores, and drives that keep two files under
// one name, know their own answer and are not asked.
func opensAnyCase(ctx context.Context, f fs.Fs, files scan.Side, folded bool) (fold, sure bool) {
	if features := f.Features(); features.BucketBased || features.DuplicateFiles {
		return false, true
	}
	for _, file := range files {
		other, ok := respelled(file.Path)
		if !ok {
			continue
		}
		if twin, listed := files[pathid.Key(other, folded)]; listed && twin.Path == other {
			return false, true
		}
		_, err := f.NewObject(ctx, other)
		if err == nil {
			return true, true
		}
		if !errors.Is(err, fs.ErrorObjectNotFound) {
			return false, false
		}
		// A file deleted since the listing is not found under any spelling.
		_, err = f.NewObject(ctx, file.Path)
		return false, err == nil
	}
	return false, false
}

// respelled returns p with the letters of its file name in alternating case,
// a spelling nobody gives a second file. A name with too few letters for that
// has none.
func respelled(p string) (string, bool) {
	dir, base := path.Split(p)
	for _, upper := range []bool{false, true} {
		letters := 0
		other := strings.Map(func(r rune) rune {
			if r|0x20 < 'a' || r|0x20 > 'z' {
				return r
			}
			letters++
			if (letters%2 == 0) != upper {
				return r &^ 0x20
			}
			return r | 0x20
		}, base)
		if letters < 3 {
			return "", false
		}
		if other != base {
			return dir + other, true
		}
	}
	return "", false
}
