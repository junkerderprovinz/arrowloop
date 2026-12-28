package remotes

import (
	"context"
	"path/filepath"
	"reflect"
	"testing"
)

func TestLocalMediaNotifications(t *testing.T) {
	ctx := context.Background()
	root := t.TempDir()
	f := openFs(t, root).(*localFs)
	var got []string
	f.notify = func(path string) { got = append(got, filepath.Base(path)) }
	const tmp = "photo.jpg.123.partial"
	if err := put(f, tmp, "data"); err != nil {
		t.Fatal(err)
	}
	o, err := f.NewObject(ctx, tmp)
	if err != nil {
		t.Fatal(err)
	}
	o, err = f.Features().Move(ctx, o, "photo.jpg")
	if err != nil {
		t.Fatal(err)
	}
	o, err = f.Features().Move(ctx, o, "new.jpg")
	if err != nil {
		t.Fatal(err)
	}
	if err = o.Remove(ctx); err != nil {
		t.Fatal(err)
	}
	if err = o.Remove(ctx); err == nil {
		t.Fatal("second remove succeeded")
	}
	if err = put(f, "direct.png", "data"); err != nil {
		t.Fatal(err)
	}
	want := []string{"photo.jpg", "photo.jpg", "new.jpg", "new.jpg", "direct.png"}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("notifications %q, want %q", got, want)
	}
}
