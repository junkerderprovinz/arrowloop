package job

// NetworkHold is what a run condition holds a job with whose settings keep it
// off the network the machine is on, in the word the interface translates.
type NetworkHold string

const (
	HeldMobile      NetworkHold = "mobile"
	HeldRoaming     NetworkHold = "roaming"
	HeldOtherWifi   NetworkHold = "otherWifi"
	HeldUnknownWifi NetworkHold = "unknownWifi"
)

func (h NetworkHold) Error() string {
	switch h {
	case HeldMobile:
		return "this job does not use mobile data"
	case HeldRoaming:
		return "this job does not run while roaming"
	case HeldOtherWifi:
		return "this job does not run on this wifi"
	default:
		return "this job runs on certain wifis only, and the name of this one is not known"
	}
}

// LimitsNetwork reports whether the job's settings keep it off some networks.
func (j Job) LimitsNetwork() bool { return j.NoMobile || j.NoRoaming || len(j.Wifis) > 0 }
