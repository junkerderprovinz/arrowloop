package engine

import (
	"context"
	"errors"
	"path"
	"strings"

	"github.com/rclone/rclone/fs"

	"github.com/junkerderprovinz/arrowloop/internal/apply"
	"github.com/junkerderprovinz/arrowloop/internal/plan"
	"github.com/junkerderprovinz/arrowloop/internal/scan"
	"github.com/junkerderprovinz/arrowloop/internal/state"
)

// findFoldCase decides whether names are matched case-insensitively, one
// answer for the whole job (see pathid.Key). A Windows share mounted on Linux
// says that case counts when it does not, and so do phone storage, SFTP and a
// paired device, so a side that says so is asked for one of its files under
// another spelling. Where that settles nothing the record's own answer stands.
func findFoldCase(ctx context.Context, ends apply.Ends, db *state.DB, opt Options) (bool, error) {
	if opt.ForceFoldCase != nil {
		return *opt.ForceFoldCase, nil
	}
	if caseInsensitive(ends.Left) || caseInsensitive(ends.Right) {
		return true, nil
	}
	settled := true
	for _, side := range []plan.Side{plan.Left, plan.Right} {
		f := ends.Left
		if side == plan.Right {
			f = ends.Right
		}
		names, err := db.Names(ctx, side == plan.Left, 20)
		if err != nil {
			return false, err
		}
		fold, sure := opensAnyCase(ctx, f, names)
		if fold {
			return true, nil
		}
		settled = settled && sure
	}
	if settled {
		return false, nil
	}
	return db.FoldsCase(ctx)
}

// recordedFoldCase is the answer the job's record is keyed by, for a look at
// the record outside a run.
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

// opensAnyCase reports whether f opens a file whatever the case of its name,
// and whether that could be found out. names are files f is known to have
// held. Object stores, and drives that keep two files under one name, know
// their own answer and are not asked.
func opensAnyCase(ctx context.Context, f fs.Fs, names []string) (fold, sure bool) {
	if features := f.Features(); features.BucketBased || features.DuplicateFiles {
		return false, true
	}
	for _, name := range append(names, sample(ctx, f)...) {
		other, ok := respelled(name)
		if !ok {
			continue
		}
		file, err := f.NewObject(ctx, name)
		if err != nil {
			continue
		}
		same, err := f.NewObject(ctx, other)
		if errors.Is(err, fs.ErrorObjectNotFound) {
			return false, true
		}
		if err != nil {
			continue
		}
		return same.Size() == file.Size() && same.ModTime(ctx).Equal(file.ModTime(ctx)), true
	}
	return false, false
}

// sample returns a few files of f, from its root or the first folders below.
func sample(ctx context.Context, f fs.Fs) []string {
	dir := ""
	for range 5 {
		entries, err := f.List(ctx, dir)
		if err != nil {
			return nil
		}
		var names []string
		next := ""
		for _, e := range entries {
			_, isFile := e.(fs.Object)
			switch {
			case isFile && len(names) < 5:
				if _, ok := respelled(e.Remote()); ok {
					names = append(names, e.Remote())
				}
			case !isFile && next == "" && e.Remote() != scan.MetaDir:
				next = e.Remote()
			}
		}
		if len(names) > 0 || next == "" {
			return names
		}
		dir = next
	}
	return nil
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
