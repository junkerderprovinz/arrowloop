package state

import (
	"cmp"
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strconv"

	"github.com/junkerderprovinz/arrowloop/internal/pathid"
)

// foldsCase is the meta row that says whether the record's keys ignore case.
const foldsCase = "foldsCase"

// FoldsCase reports whether the record's keys ignore case. A record no run has
// settled that for says no.
func (d *DB) FoldsCase(ctx context.Context) (bool, error) {
	fold, _, err := d.foldsCase(ctx)
	return fold, err
}

func (d *DB) foldsCase(ctx context.Context) (fold, known bool, err error) {
	var v string
	err = d.sql.QueryRowContext(ctx, `SELECT value FROM meta WHERE key = ?`, foldsCase).Scan(&v)
	if errors.Is(err, sql.ErrNoRows) {
		return false, false, nil
	}
	if err != nil {
		return false, false, fmt.Errorf("read how the record matches names: %w", err)
	}
	return v == strconv.FormatBool(true), true, nil
}

// Names returns up to limit paths of recorded files as the left or the right
// side spells them.
func (d *DB) Names(ctx context.Context, left bool, limit int) ([]string, error) {
	column := "right_path"
	if left {
		column = "left_path"
	}
	rows, err := d.sql.QueryContext(ctx, `SELECT `+column+` FROM entries WHERE `+column+` != '' LIMIT ?`, limit)
	if err != nil {
		return nil, fmt.Errorf("read the recorded names: %w", err)
	}
	defer func() { _ = rows.Close() }()
	var names []string
	for rows.Next() {
		var name string
		if err := rows.Scan(&name); err != nil {
			return nil, fmt.Errorf("read the recorded names: %w", err)
		}
		names = append(names, name)
	}
	return names, rows.Err()
}

// MatchCase keys the record the way pathid.Key does under fold. Rows left
// under the other kind of key would read as files gone from both sides. Rows
// that come to share a key are dropped, since a side that ignores case held
// one file for them all along and nothing says which row describes it.
func (d *DB) MatchCase(ctx context.Context, fold bool) error {
	if now, known, err := d.foldsCase(ctx); err != nil || known && now == fold {
		return err
	}
	tx, err := d.sql.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("rekey the record: %w", err)
	}
	defer func() { _ = tx.Rollback() }()

	// A key that ignores case has lost the name's own spelling, which only
	// the tables that hold a side's path still know.
	spelled := map[string]string{}
	for _, table := range []string{"entries", "dirs", "flux", "kept", "asides"} {
		paths := `'', ''`
		if table == "entries" || table == "dirs" || table == "flux" {
			paths = `left_path, right_path`
		}
		if err := rekey(ctx, tx, table, paths, fold, spelled); err != nil {
			return fmt.Errorf("rekey the record's %s: %w", table, err)
		}
	}
	if _, err := tx.ExecContext(ctx, `INSERT INTO meta (key, value) VALUES (?, ?)
		ON CONFLICT(key) DO UPDATE SET value=excluded.value`, foldsCase, strconv.FormatBool(fold)); err != nil {
		return fmt.Errorf("rekey the record: %w", err)
	}
	return tx.Commit()
}

func rekey(ctx context.Context, tx *sql.Tx, table, paths string, fold bool, spelled map[string]string) error {
	rows, err := tx.QueryContext(ctx, `SELECT path, `+paths+` FROM `+table)
	if err != nil {
		return err
	}
	defer func() { _ = rows.Close() }()
	moved := map[string]string{}
	sharing := map[string]int{}
	for rows.Next() {
		var key, left, right string
		if err := rows.Scan(&key, &left, &right); err != nil {
			return err
		}
		name := cmp.Or(left, right, spelled[key], key)
		spelled[key] = name
		next := pathid.Key(name, fold)
		moved[key] = next
		sharing[next]++
	}
	if err := rows.Err(); err != nil {
		return err
	}
	for key, next := range moved {
		switch {
		case sharing[next] > 1:
			_, err = tx.ExecContext(ctx, `DELETE FROM `+table+` WHERE path = ?`, key)
		case next != key:
			_, err = tx.ExecContext(ctx, `UPDATE `+table+` SET path = ? WHERE path = ?`, next, key)
		}
		if err != nil {
			return err
		}
	}
	return nil
}
