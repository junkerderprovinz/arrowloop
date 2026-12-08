package watch

import (
	"runtime"
	"sync"
	"unsafe"

	"golang.org/x/sys/windows"
)

const (
	wmDeviceChange             = 0x0219
	dbtDeviceQueryRemove       = 0x8001
	dbtDeviceQueryRemoveFailed = 0x8002
	dbtDeviceRemovePending     = 0x8003
	dbtDeviceRemoveComplete    = 0x8004
	dbtCustomEvent             = 0x8006
	dbtDevtypHandle            = 6
)

// hwndMessage as a parent makes a window that only receives messages.
const hwndMessage = ^uintptr(2)

var (
	user32                          = windows.NewLazySystemDLL("user32.dll")
	procRegisterClassExW            = user32.NewProc("RegisterClassExW")
	procCreateWindowExW             = user32.NewProc("CreateWindowExW")
	procDefWindowProcW              = user32.NewProc("DefWindowProcW")
	procGetMessageW                 = user32.NewProc("GetMessageW")
	procDispatchMessageW            = user32.NewProc("DispatchMessageW")
	procRegisterDeviceNotificationW = user32.NewProc("RegisterDeviceNotificationW")
	procUnregisterDeviceNotify      = user32.NewProc("UnregisterDeviceNotification")
)

type devBroadcastHdr struct {
	size, devicetype, reserved uint32
}

type devBroadcastHandle struct {
	size, devicetype, reserved uint32
	handle                     windows.Handle
	hdevnotify                 windows.Handle
	eventguid                  windows.GUID
	nameoffset                 int32
	data                       [1]byte
}

type wndClassEx struct {
	size       uint32
	style      uint32
	wndProc    uintptr
	clsExtra   int32
	wndExtra   int32
	instance   windows.Handle
	icon       windows.Handle
	cursor     windows.Handle
	background windows.Handle
	menuName   *uint16
	className  *uint16
	iconSm     windows.Handle
}

type msg struct {
	hwnd    windows.HWND
	message uint32
	wParam  uintptr
	lParam  uintptr
	time    uint32
	pt      struct{ x, y int32 }
	private uint32
}

// removable is a watched root as the drive under it sees it.
type removable interface {
	// release closes the root's handle before the drive goes.
	release()
	// rewatch opens it again after the removal was refused.
	rewatch()
	// gone forgets a root whose drive was removed.
	gone()
}

// devices is the window that hears about drives being removed, and the roots
// each registration stands for. Windows refuses to eject a drive while a
// handle on it is open, and a watch is one, but it asks first whoever
// registered a handle, so the watch can be closed in time.
type devices struct {
	once sync.Once
	err  error
	hwnd windows.HWND

	mu     sync.Mutex
	owners map[windows.Handle]removable
}

// removals serves every watcher in the process, since the window and its
// callback live as long as the process does.
var removals = devices{owners: map[windows.Handle]removable{}}

// watch asks Windows to tell r before the drive holding h goes, and returns
// the registration.
func (d *devices) watch(h windows.Handle, r removable) (windows.Handle, error) {
	d.once.Do(func() {
		ready := make(chan error)
		go d.loop(ready)
		d.err = <-ready
	})
	if d.err != nil {
		return 0, d.err
	}
	filter := devBroadcastHandle{devicetype: dbtDevtypHandle, handle: h}
	filter.size = uint32(unsafe.Sizeof(filter))
	n, _, err := procRegisterDeviceNotificationW.Call(uintptr(d.hwnd), uintptr(unsafe.Pointer(&filter)), 0)
	if n == 0 {
		return 0, err
	}
	notify := windows.Handle(n)
	d.mu.Lock()
	d.owners[notify] = r
	d.mu.Unlock()
	return notify, nil
}

func (d *devices) unwatch(notify windows.Handle) {
	if notify == 0 {
		return
	}
	d.mu.Lock()
	delete(d.owners, notify)
	d.mu.Unlock()
	procUnregisterDeviceNotify.Call(uintptr(notify))
}

// loop runs the window. A window belongs to the thread that made it, and only
// that thread receives its messages, so the goroutine keeps its thread.
func (d *devices) loop(ready chan<- error) {
	runtime.LockOSThread()

	var instance windows.Handle
	if err := windows.GetModuleHandleEx(0, nil, &instance); err != nil {
		ready <- err
		return
	}
	name, _ := windows.UTF16PtrFromString("ArrowLoopDriveRemoval")
	class := wndClassEx{wndProc: windows.NewCallback(windowProc), instance: instance, className: name}
	class.size = uint32(unsafe.Sizeof(class))
	if n, _, err := procRegisterClassExW.Call(uintptr(unsafe.Pointer(&class))); n == 0 {
		ready <- err
		return
	}
	hwnd, _, err := procCreateWindowExW.Call(0, uintptr(unsafe.Pointer(name)), uintptr(unsafe.Pointer(name)),
		0, 0, 0, 0, 0, hwndMessage, 0, uintptr(instance), 0)
	if hwnd == 0 {
		ready <- err
		return
	}
	d.hwnd = windows.HWND(hwnd)
	ready <- nil

	for {
		var m msg
		r, _, _ := procGetMessageW.Call(uintptr(unsafe.Pointer(&m)), 0, 0, 0)
		if int32(r) <= 0 {
			return
		}
		procDispatchMessageW.Call(uintptr(unsafe.Pointer(&m)))
	}
}

func windowProc(hwnd windows.HWND, message uint32, wParam, lParam uintptr) uintptr {
	if message == wmDeviceChange && lParam != 0 {
		removals.change(wParam, *(**devBroadcastHdr)(unsafe.Pointer(&lParam)))
		// Yes to a question about removing the drive.
		return 1
	}
	r, _, _ := procDefWindowProcW.Call(uintptr(hwnd), uintptr(message), wParam, lParam)
	return r
}

// change acts on one message about a registered handle. The removal waits
// for the answer, so a root is closed before it returns.
func (d *devices) change(event uintptr, hdr *devBroadcastHdr) {
	if hdr.devicetype != dbtDevtypHandle {
		return
	}
	m := (*devBroadcastHandle)(unsafe.Pointer(hdr))
	d.mu.Lock()
	r := d.owners[m.hdevnotify]
	d.mu.Unlock()
	if r == nil {
		return
	}
	switch event {
	case dbtDeviceQueryRemove:
		r.release()
	case dbtDeviceQueryRemoveFailed:
		r.rewatch()
	case dbtDeviceRemovePending, dbtDeviceRemoveComplete:
		r.gone()
	}
}
