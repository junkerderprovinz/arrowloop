package security

import (
	"bytes"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
)

// ErrNotStored is what a KeyStore returns from Get while it holds no key.
var ErrNotStored = errors.New("no key is stored")

// KeyStore keeps the key outside the configuration folder, such as in the
// operating system's credential store, so a copy of the folder opens nothing.
type KeyStore interface {
	Get() ([]byte, error)
	Set(key []byte) error
	Delete() error
}

// LoadKeyFrom returns the key from KeyEnv or from store, moving the key file
// beside the configuration into the store. While the store cannot be used the
// key stays in the file, as with LoadKey.
func LoadKeyFrom(configPath string, store KeyStore, logf func(format string, args ...any)) ([]byte, error) {
	if key, set, err := envKey(); set {
		return key, err
	}

	path := filepath.Join(filepath.Dir(configPath), KeyFileName)
	unlock, err := lockKey(path)
	if err != nil {
		return nil, err
	}
	defer unlock()

	err = takeRestored(filepath.Dir(path), func(key []byte) error {
		if err := storeKey(store, key); err != nil {
			return writeKey(path, key)
		}
		if err := os.Remove(path); !errors.Is(err, fs.ErrNotExist) {
			return err
		}
		return nil
	})
	if err != nil {
		return nil, err
	}

	stored, err := store.Get()
	switch {
	case err == nil:
		keepStored(path, stored, logf)
		return stored, nil
	case errors.Is(err, ErrNotStored):
		return moveIntoStore(path, store, logf)
	}
	logf("the key stays in %s, since the key store cannot be used: %v", path, err)
	key, err := readKey(path)
	if !needsKey(err) {
		return key, err
	}
	if used := keyInUse(filepath.Dir(path)); used != "" {
		return nil, fmt.Errorf("%s holds no key and the key store cannot be used, but %s was made with a key: let ArrowLoop reach the key store or set %s to the key", path, used, KeyEnv)
	}
	return drawKeyFile(path)
}

// keepStored removes a key file that holds the stored key, which is what a
// start that died while moving the key leaves behind. A file with another key
// in it is left for whoever put it there.
func keepStored(path string, stored []byte, logf func(string, ...any)) {
	key, err := readKey(path)
	switch {
	case errors.Is(err, fs.ErrNotExist):
	case err == nil && bytes.Equal(key, stored):
		if err := os.Remove(path); err != nil {
			logf("remove %s: %v", path, err)
		}
	default:
		logf("%s does not hold the key in the key store, which is the one in use, so the file is left as it is", path)
	}
}

// moveIntoStore puts the key from the file, or a new one, into the store. The
// file goes only once the store has given the key back unchanged, since a key
// lost is everything sealed with it lost.
func moveIntoStore(path string, store KeyStore, logf func(string, ...any)) ([]byte, error) {
	key, err := readKey(path)
	fresh := needsKey(err)
	if fresh {
		if used := keyInUse(filepath.Dir(path)); used != "" {
			return nil, fmt.Errorf("neither the key store nor %s holds a key, but %s was made with one: put the file back or set %s to the key", path, used, KeyEnv)
		}
		key, err = drawKey()
	}
	if err != nil {
		return nil, err
	}

	if err := storeKey(store, key); err != nil {
		logf("the key stays in %s, since the key store did not keep it: %v", path, err)
		if fresh {
			if err := writeKey(path, key); err != nil {
				return nil, fmt.Errorf("write %s: %w", path, err)
			}
		}
		return key, nil
	}
	if fresh {
		os.Remove(path)
		return key, nil
	}
	if err := os.Remove(path); err != nil {
		logf("the key is in the key store, but %s could not be removed: %v", path, err)
		return key, nil
	}
	logf("moved the key from %s into the key store", path)
	return key, nil
}

// storeKey leaves the store empty unless it gives the key back unchanged.
func storeKey(store KeyStore, key []byte) error {
	if err := store.Set(key); err != nil {
		return err
	}
	back, err := store.Get()
	if err == nil && !bytes.Equal(back, key) {
		err = errors.New("it gave back another key")
	}
	if err != nil {
		return errors.Join(err, store.Delete())
	}
	return nil
}
