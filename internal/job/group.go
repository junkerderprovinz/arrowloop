package job

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"regexp"
	"slices"
)

// Group gathers jobs under one heading in the list, where it can be folded
// away and run as a whole. A job joins one by naming its id.
type Group struct {
	ID    string `json:"id"`
	Name  string `json:"name"`
	Color string `json:"color,omitempty"`
}

// Colors are the names a job or a group may take as its colour. They are the
// interface's own row colours, so a chosen one works in light and dark and in
// every colour mode. A colour mixed outside them is written as #rrggbb.
var Colors = []string{"red", "orange", "sunflower", "green", "teal", "blue", "purple", "magenta"}

var mixedColor = regexp.MustCompile(`^#[0-9a-fA-F]{6}$`)

// Placed is where a list puts one job: the job's id or name, and the id of
// its group, empty for none.
type Placed struct {
	Job   string `json:"job"`
	Group string `json:"group"`
}

// SaveGroups writes the groups and puts the jobs in the order and the groups
// placed gives, all in one write, since a job dragged into a group changes
// both. A job missing from placed keeps its group and goes after the others,
// as SaveOrder keeps one. With nothing placed, as when a job's window adds a
// group, the jobs keep their order and the file does not take it as chosen.
func (c *Config) SaveGroups(groups []Group, placed []Placed) (*Config, error) {
	refs := make([]string, len(placed))
	into := map[string]string{}
	for i, p := range placed {
		refs[i] = p.Job
		if j, ok := c.Find(p.Job); ok {
			into[j.ID] = p.Group
		}
	}
	return c.save(func(doc map[string]any) {
		if len(groups) == 0 {
			delete(doc, "groups")
		} else {
			doc["groups"] = groups
		}
		jobs, _ := doc[jobsKey(doc)].([]any)
		for _, raw := range jobs {
			m, ok := raw.(map[string]any)
			if !ok {
				continue
			}
			g, ok := into[c.idIn(m)]
			switch {
			case !ok:
			case g == "":
				delete(m, "group")
			default:
				m["group"] = g
			}
		}
		if len(refs) > 0 {
			c.order(doc, refs)
		}
	})
}

// FindGroup returns the group with the id.
func (c *Config) FindGroup(id string) (Group, bool) {
	for _, g := range c.Groups {
		if g.ID == id {
			return g, true
		}
	}
	return Group{}, false
}

// GroupOf is the id of the group the job is in, or "" when it is in none. A
// job naming a group that has been deleted stands alone.
func (c *Config) GroupOf(j Job) string {
	if _, ok := c.FindGroup(j.Group); ok {
		return j.Group
	}
	return ""
}

// InGroup lists the group's jobs in the order the list shows them.
func (c *Config) InGroup(id string) []Job {
	var in []Job
	for _, j := range c.Jobs {
		if id != "" && j.Group == id {
			in = append(in, j)
		}
	}
	return in
}

// checkGroups gives a group without an id one derived from its name, and
// refuses a group without a name and a colour that is neither a palette name
// nor #rrggbb. It reports
// whether it gave an id, so the file gets written back with it.
func (c *Config) checkGroups() (gave bool, err error) {
	taken, named := map[string]bool{}, map[string]bool{}
	for i := range c.Groups {
		g := &c.Groups[i]
		if g.Name == "" {
			return false, fmt.Errorf("group %d has no name", i+1)
		}
		if named[g.Name] {
			return false, fmt.Errorf("two groups are both called %q", g.Name)
		}
		named[g.Name] = true
		if g.ID == "" || taken[g.ID] {
			g.ID = groupID(g.Name)
			gave = true
		}
		if taken[g.ID] {
			return false, fmt.Errorf("group %q has the id another group has", g.Name)
		}
		taken[g.ID] = true
		if err := checkColor("group", g.Name, g.Color); err != nil {
			return false, err
		}
	}
	for _, j := range c.Jobs {
		if err := checkColor("job", j.Name, j.Color); err != nil {
			return false, err
		}
	}
	return gave, nil
}

// groupID derives a group's id from its name, so a file that cannot be
// written gets the same id on every start.
func groupID(name string) string {
	sum := sha256.Sum256([]byte("group:" + name))
	return hex.EncodeToString(sum[:8])
}

// settleGroupIDs writes into the file the ids checkGroups gives.
func settleGroupIDs(doc map[string]any) {
	groups, _ := doc["groups"].([]any)
	taken := map[string]bool{}
	for _, raw := range groups {
		g, ok := raw.(map[string]any)
		if !ok {
			continue
		}
		id, _ := g["id"].(string)
		if id == "" || taken[id] {
			name, _ := g["name"].(string)
			id = groupID(name)
			g["id"] = id
		}
		taken[id] = true
	}
}

func checkColor(what, name, color string) error {
	if color == "" || slices.Contains(Colors, color) || mixedColor.MatchString(color) {
		return nil
	}
	return fmt.Errorf("%s %q says color %q; it has to be one of %v or #rrggbb", what, name, color, Colors)
}
