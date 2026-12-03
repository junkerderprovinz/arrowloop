package main

import (
	"encoding/hex"
	"errors"

	"github.com/junkerderprovinz/arrowloop/internal/security"
	"github.com/zalando/go-keyring"
)

// systemKeyStore keeps the install's key in Credential Manager, the Keychain
// or the Secret Service, one entry per configuration folder, so a copy started
// on another configuration has a key of its own.
type systemKeyStore struct {
	folder string
}

func (s systemKeyStore) Get() ([]byte, error) {
	raw, err := keyring.Get(product, s.folder)
	if errors.Is(err, keyring.ErrNotFound) {
		return nil, security.ErrNotStored
	}
	if err != nil {
		return nil, err
	}
	key, err := hex.DecodeString(raw)
	if err != nil || len(key) != 32 {
		return nil, errors.New("the entry for " + s.folder + " holds no key")
	}
	return key, nil
}

func (s systemKeyStore) Set(key []byte) error {
	return keyring.Set(product, s.folder, hex.EncodeToString(key))
}

func (s systemKeyStore) Delete() error {
	return keyring.Delete(product, s.folder)
}
