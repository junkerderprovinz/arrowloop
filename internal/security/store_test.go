package security

import (
	"bytes"
	"encoding/hex"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"testing"
)

// fakeKeyStore is a KeyStore in memory that can be told to fail the way a real one
// does.
type fakeKeyStore struct {
	key    []byte
	getErr error
	setErr error
	// garble makes Set keep a key other than the one it was given.
	garble bool
	// dieAfterSet stands for the process ending once the key is stored.
	dieAfterSet bool
}

func (s *fakeKeyStore) Get() ([]byte, error) {
	if s.getErr != nil {
		return nil, s.getErr
	}
	if s.key == nil {
		return nil, ErrNotStored
	}
	return bytes.Clone(s.key), nil
}

func (s *fakeKeyStore) Set(key []byte) error {
	if s.setErr != nil {
		return s.setErr
	}
	s.key = bytes.Clone(key)
	if s.garble {
		s.key[0] ^= 0xff
	}
	if s.dieAfterSet {
		panic("died after storing the key")
	}
	return nil
}

func (s *fakeKeyStore) Delete() error {
	s.key = nil
	return nil
}

var (
	keyA = bytes.Repeat([]byte{0xaa}, 32)
	keyB = bytes.Repeat([]byte{0xbb}, 32)
)

func keyFile(key []byte) []byte {
	return []byte(hex.EncodeToString(key) + "\n")
}

// holds says what the store or the key file should hold after a start.
type holds int

const (
	nothing holds = iota
	theKeyInUse
	whatItHeld
)

func TestTheKeyStore(t *testing.T) {
	refused := errors.New("refused")
	for _, tc := range []struct {
		name    string
		file    []byte
		store   fakeKeyStore
		want    []byte
		inStore holds
		inFile  holds
		logs    int
	}{
		{
			name:    "a new install draws its key straight into the store",
			inStore: theKeyInUse,
		},
		{
			name:    "a key file moves into the store and is removed",
			file:    keyFile(keyA),
			want:    keyA,
			inStore: theKeyInUse,
			logs:    1,
		},
		{
			name:    "a key in the store is used",
			store:   fakeKeyStore{key: keyA},
			want:    keyA,
			inStore: theKeyInUse,
		},
		{
			name:    "a key file the store already holds is removed",
			file:    keyFile(keyA),
			store:   fakeKeyStore{key: keyA},
			want:    keyA,
			inStore: theKeyInUse,
		},
		{
			name:    "the store's key wins over another in the file, which is left alone",
			file:    keyFile(keyB),
			store:   fakeKeyStore{key: keyA},
			want:    keyA,
			inStore: theKeyInUse,
			inFile:  whatItHeld,
			logs:    1,
		},
		{
			name:    "a key file left unfinished gives way to a new key in the store",
			file:    []byte("3f9a"),
			inStore: theKeyInUse,
		},
		{
			name:   "a store that refuses the key leaves it in the file",
			file:   keyFile(keyA),
			store:  fakeKeyStore{setErr: refused},
			want:   keyA,
			inFile: whatItHeld,
			logs:   1,
		},
		{
			name:   "a store that refuses a new key leaves it in a new file",
			store:  fakeKeyStore{setErr: refused},
			inFile: theKeyInUse,
			logs:   1,
		},
		{
			name:   "a store that gives back another key is emptied and the file kept",
			file:   keyFile(keyA),
			store:  fakeKeyStore{garble: true},
			want:   keyA,
			inFile: whatItHeld,
			logs:   1,
		},
		{
			name:   "a store that cannot be reached leaves the key in the file",
			file:   keyFile(keyA),
			store:  fakeKeyStore{getErr: refused},
			want:   keyA,
			inFile: whatItHeld,
			logs:   1,
		},
		{
			name:   "a new install draws its key into the file while the store cannot be reached",
			store:  fakeKeyStore{getErr: refused},
			inFile: theKeyInUse,
			logs:   1,
		},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Setenv(KeyEnv, "")
			t.Setenv(passwordHashEnv, "")
			dir := t.TempDir()
			path := filepath.Join(dir, KeyFileName)
			if tc.file != nil {
				if err := os.WriteFile(path, tc.file, 0o600); err != nil {
					t.Fatal(err)
				}
			}
			store := tc.store
			var logged []string
			logf := func(format string, args ...any) { logged = append(logged, fmt.Sprintf(format, args...)) }

			key, err := LoadKeyFrom(filepath.Join(dir, "arrowloop.json"), &store, logf)
			if err != nil {
				t.Fatal(err)
			}
			if len(key) != 32 || tc.want != nil && !bytes.Equal(key, tc.want) {
				t.Fatalf("got key %x, want %x", key, tc.want)
			}

			switch tc.inStore {
			case nothing:
				if store.key != nil {
					t.Errorf("the store holds %x", store.key)
				}
			case theKeyInUse:
				if !bytes.Equal(store.key, key) {
					t.Errorf("the store holds %x, not the key in use", store.key)
				}
			}

			body, err := os.ReadFile(path)
			switch tc.inFile {
			case nothing:
				if !errors.Is(err, fs.ErrNotExist) {
					t.Errorf("the key file is still there: %q, %v", body, err)
				}
			case theKeyInUse:
				if !bytes.Equal(body, keyFile(key)) {
					t.Errorf("the key file holds %q, not the key in use", body)
				}
			case whatItHeld:
				if !bytes.Equal(body, tc.file) {
					t.Errorf("the key file holds %q, want %q", body, tc.file)
				}
			}

			if len(logged) != tc.logs {
				t.Errorf("logged %d lines, want %d: %q", len(logged), tc.logs, logged)
			}
		})
	}
}

func TestAStartThatDiesWhileMovingTheKeyLeavesItForTheNext(t *testing.T) {
	t.Setenv(KeyEnv, "")
	dir := t.TempDir()
	config := filepath.Join(dir, "arrowloop.json")
	path := filepath.Join(dir, KeyFileName)
	if err := os.WriteFile(path, keyFile(keyA), 0o600); err != nil {
		t.Fatal(err)
	}
	store := &fakeKeyStore{dieAfterSet: true}
	func() {
		defer func() { _ = recover() }()
		_, _ = LoadKeyFrom(config, store, t.Logf)
		t.Fatal("the start did not die")
	}()
	if body, err := os.ReadFile(path); err != nil || !bytes.Equal(body, keyFile(keyA)) {
		t.Fatalf("the key file did not survive: %q, %v", body, err)
	}

	store.dieAfterSet = false
	key, err := LoadKeyFrom(config, store, t.Logf)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(key, keyA) {
		t.Errorf("the next start got %x, want %x", key, keyA)
	}
	if _, err := os.Stat(path); !errors.Is(err, fs.ErrNotExist) {
		t.Errorf("the key file was not removed once the store held the key: %v", err)
	}
}

func TestNoKeyIsDrawnWhenSomethingDependsOnOneThatIsGone(t *testing.T) {
	for name, store := range map[string]*fakeKeyStore{
		"the store is empty":          {},
		"the store cannot be reached": {getErr: errors.New("no secret service")},
	} {
		t.Run(name, func(t *testing.T) {
			t.Setenv(KeyEnv, "")
			t.Setenv(passwordHashEnv, "")
			dir := t.TempDir()
			if err := os.WriteFile(filepath.Join(dir, "pairing.json"), []byte("{}\n"), 0o600); err != nil {
				t.Fatal(err)
			}
			if _, err := LoadKeyFrom(filepath.Join(dir, "arrowloop.json"), store, t.Logf); err == nil {
				t.Error("a new key was drawn although pairing.json was made with the one that is gone")
			}
			if store.key != nil {
				t.Errorf("the store holds %x", store.key)
			}
			if _, err := os.Stat(filepath.Join(dir, KeyFileName)); !errors.Is(err, fs.ErrNotExist) {
				t.Errorf("a key file was written: %v", err)
			}
		})
	}
}

func TestTheKeyFromTheEnvironmentLeavesTheStoreAlone(t *testing.T) {
	t.Setenv(KeyEnv, hex.EncodeToString(keyB))
	store := &fakeKeyStore{key: keyA}
	key, err := LoadKeyFrom(filepath.Join(t.TempDir(), "arrowloop.json"), store, t.Logf)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(key, keyB) || !bytes.Equal(store.key, keyA) {
		t.Errorf("got %x with the store holding %x", key, store.key)
	}
}
