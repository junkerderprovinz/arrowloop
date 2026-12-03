package security

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"strings"
	"testing"

	"filippo.io/age"
)

// sealedBeforeAge is sampleSecret as a build that sealed with AES-GCM wrote it
// under testKey.
const sealedBeforeAge = "sealed:yNHkgSvmGcFDzYQbwBYTSsoYxb9+RQgcCQlePlW14rvlWIFOuSdZ+iKFG6A"

var otherKey = bytes.Repeat([]byte{1}, 32)

func TestBech32MatchesTheReferenceVectors(t *testing.T) {
	if got := bech32("A", nil); got != "A12UEL5L" {
		t.Errorf("the empty BIP 173 vector encodes as %q", got)
	}
	got := bech32("AGE-SECRET-KEY-", bytes.Repeat([]byte{0x42}, 32))
	if _, err := age.ParseX25519Identity(got); err != nil {
		t.Fatalf("age refuses %q: %v", got, err)
	}
	if want := "AGE-SECRET-KEY-1GFPYYSJZGFPYYSJZGFPYYSJZGFPYYSJZGFPYYSJZGFPYYSJZGFPQ4EGAEX"; got != want {
		t.Errorf("got %q, want %q", got, want)
	}
}

func TestTheAgeKeyFollowsFromTheInstallsKeyAlone(t *testing.T) {
	first, err := deriveAgeKey(testKey)
	if err != nil {
		t.Fatal(err)
	}
	second, err := deriveAgeKey(testKey)
	if err != nil {
		t.Fatal(err)
	}
	if first.String() != second.String() {
		t.Fatal("the same key gave two age keys")
	}
	sum := sha256.Sum256([]byte(first.Recipient().String()))
	if got, want := hex.EncodeToString(sum[:]), "5c82bdcc6fbe9ec584d22b79c90273a8c30bf259b4ce716dee745141c24dc7b3"; got != want {
		t.Errorf("the recipient of testKey hashes to %s, want %s: a restored key would not open what this one sealed", got, want)
	}
	other, err := deriveAgeKey(otherKey)
	if err != nil {
		t.Fatal(err)
	}
	if other.String() == first.String() {
		t.Error("two keys gave the same age key")
	}
}

func TestAValueSealedWithAgeOpensWithItsKeyOnly(t *testing.T) {
	sealed, err := Seal(testKey, sampleSecret)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(sealed, agePrefix) || strings.Contains(sealed, sampleSecret) {
		t.Fatalf("Seal wrote %q", sealed)
	}
	if Outdated(sealed) {
		t.Error("a value sealed with age counts as outdated")
	}
	if got, err := Unseal(testKey, sealed); err != nil || got != sampleSecret {
		t.Errorf("Unseal = %q, %v", got, err)
	}
	if _, err := Unseal(otherKey, sealed); !errors.Is(err, ErrWrongKey) {
		t.Errorf("another key gave %v, want ErrWrongKey", err)
	}
}

func TestAValueSealedBeforeAgeStillOpens(t *testing.T) {
	if got, err := Unseal(testKey, sealedBeforeAge); err != nil || got != sampleSecret {
		t.Errorf("Unseal = %q, %v", got, err)
	}
	if _, err := Unseal(otherKey, sealedBeforeAge); !errors.Is(err, ErrWrongKey) {
		t.Errorf("another key gave %v, want ErrWrongKey", err)
	}
	if !Outdated(sealedBeforeAge) {
		t.Error("a value sealed with AES-GCM is not marked to be sealed again")
	}
}

func TestAValueInClearOpensAsItIs(t *testing.T) {
	if got, err := Unseal(testKey, sampleSecret); err != nil || got != sampleSecret {
		t.Errorf("Unseal = %q, %v", got, err)
	}
	if !Outdated(sampleSecret) {
		t.Error("a value in clear is not marked to be sealed")
	}
	if Outdated("") {
		t.Error("an empty value is marked to be sealed")
	}
}
