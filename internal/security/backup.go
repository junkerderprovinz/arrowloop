package security

import (
	"bytes"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"

	"filippo.io/age"
)

// backupKeyField is the member of a downloaded backup that carries the
// install's key, beside the configuration's own keys.
const backupKeyField = "appKey"

// backupWork is the scrypt work factor of a backup's password. Each step
// doubles the memory as well as the time, and a phone restores with it too.
const backupWork = 16

// ErrBackupLocked and ErrBackupPassword are why a backup with a password
// does not open: none was given, or another one.
var (
	ErrBackupLocked   = errors.New("this backup is locked with a password")
	ErrBackupPassword = errors.New("this password does not open the backup")
)

// backupKey is the key as a backup holds it: in the clear, or locked with
// age to the password.
type backupKey struct {
	Plain string `json:"plain,omitempty"`
	Age   string `json:"age,omitempty"`
}

// AddBackupKey puts key into the configuration doc for a download, locked
// with password unless that is empty. The rest of doc stays as it was
// written.
func AddBackupKey(doc, key []byte, password string) ([]byte, error) {
	var field backupKey
	if password == "" {
		field.Plain = hex.EncodeToString(key)
	} else {
		box, err := sealBackupKey(key, password)
		if err != nil {
			return nil, err
		}
		field.Age = base64.StdEncoding.EncodeToString(box)
	}
	member, err := json.Marshal(field)
	if err != nil {
		return nil, err
	}
	body, ok := bytes.CutPrefix(bytes.TrimLeft(doc, " \t\r\n"), []byte("{"))
	if !ok {
		return nil, errors.New("the configuration is not a JSON object")
	}
	sep := ","
	if bytes.HasPrefix(bytes.TrimSpace(body), []byte("}")) {
		sep = ""
	}
	out := fmt.Appendf(nil, "{\n  %q: %s%s", backupKeyField, member, sep)
	return append(out, body...), nil
}

// TakeBackupKey splits a backup into the configuration to restore and the
// key it carries, which is nil for a backup made before backups carried one.
// Such a backup comes back unchanged.
func TakeBackupKey(doc []byte, password string) (config, key []byte, err error) {
	var members map[string]json.RawMessage
	if json.Unmarshal(doc, &members) != nil {
		return doc, nil, nil
	}
	raw, ok := members[backupKeyField]
	if !ok {
		return doc, nil, nil
	}
	var field backupKey
	if err := json.Unmarshal(raw, &field); err != nil {
		return nil, nil, fmt.Errorf("the key in the backup is damaged: %w", err)
	}
	switch {
	case field.Age != "":
		key, err = openBackupKey(field.Age, password)
	case field.Plain != "":
		key, err = parseKey(field.Plain)
	default:
		err = errors.New("the backup names a key but holds none")
	}
	if err != nil {
		return nil, nil, err
	}
	delete(members, backupKeyField)
	config, err = json.Marshal(members)
	return config, key, err
}

func sealBackupKey(key []byte, password string) ([]byte, error) {
	to, err := age.NewScryptRecipient(password)
	if err != nil {
		return nil, err
	}
	to.SetWorkFactor(backupWork)
	var box bytes.Buffer
	w, err := age.Encrypt(&box, to)
	if err != nil {
		return nil, err
	}
	if _, err := w.Write(key); err != nil {
		return nil, err
	}
	if err := w.Close(); err != nil {
		return nil, err
	}
	return box.Bytes(), nil
}

func openBackupKey(encoded, password string) ([]byte, error) {
	box, err := base64.StdEncoding.DecodeString(encoded)
	if err != nil {
		return nil, fmt.Errorf("the key in the backup is damaged: %w", err)
	}
	if password == "" {
		return nil, ErrBackupLocked
	}
	id, err := age.NewScryptIdentity(password)
	if err != nil {
		return nil, err
	}
	// The file names its own cost, and age's ceiling lets one hold the
	// engine for seconds and gigabytes.
	id.SetMaxWorkFactor(backupWork)
	r, err := age.Decrypt(bytes.NewReader(box), id)
	if err != nil {
		var wrong *age.NoIdentityMatchError
		if errors.As(err, &wrong) {
			return nil, ErrBackupPassword
		}
		return nil, fmt.Errorf("the key in the backup is damaged: %w", err)
	}
	key, err := io.ReadAll(r)
	if err != nil {
		return nil, fmt.Errorf("the key in the backup is damaged: %w", err)
	}
	if len(key) != 32 {
		return nil, errors.New("the key in the backup is damaged")
	}
	return key, nil
}
