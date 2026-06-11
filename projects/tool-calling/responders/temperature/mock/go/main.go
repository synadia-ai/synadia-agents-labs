// Command temperature is a plain-NATS responder on "tools.temperature". It is
// NOT the agent SDK. This is the MOCK variant: a deterministic lookup table,
// fully offline. The live sibling (../live) answers the same subject from a real
// weather API.
//
// request: {"location": "Berlin"}
// reply:   the temperature as a string, e.g. "19°C"  (or "error: …")
//
// Connection resolution (same as every example in this repo):
//
//	$NATS_CONTEXT → $NATS_URL → nats://127.0.0.1:4222
//
// (Plain NATS on the wire — NATS_CONTEXT is read from the `nats` CLI's context
// file, e.g. to pick up the creds of a cloud server.)
package main

import (
	"encoding/json"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"strings"

	"github.com/nats-io/nats.go"
)

const subject = "tools.temperature"

var table = map[string]int{
	"berlin": 19, "tokyo": 27, "reykjavik": 4, "cairo": 34,
	"oslo": 8, "london": 15, "new york": 22, "sydney": 25,
}

type request struct {
	Location string `json:"location"`
}

func lookup(loc string) string {
	if t, ok := table[strings.ToLower(strings.TrimSpace(loc))]; ok {
		return fmt.Sprintf("%d°C", t)
	}
	return fmt.Sprintf("error: unknown location %q", loc)
}

func main() {
	url, opts, err := connectOptions("temperature-responder")
	if err != nil {
		log.Fatalf("nats context: %v", err)
	}
	nc, err := nats.Connect(url, opts...)
	if err != nil {
		log.Fatalf("connect (%s): %v", url, err)
	}
	defer nc.Close()

	_, err = nc.Subscribe(subject, func(m *nats.Msg) {
		out := "error: bad request"
		var r request
		if json.Unmarshal(m.Data, &r) == nil {
			out = lookup(r.Location)
		}
		_ = m.Respond([]byte(out))
	})
	if err != nil {
		log.Fatalf("subscribe: %v", err)
	}

	log.Printf("temperature responder (Go, mock) answering %q on %s", subject, url)
	log.Printf("press Ctrl+C to stop")
	select {} // block forever
}

// connectOptions resolves the connection like every example in this repo:
// $NATS_CONTEXT (a `nats` CLI context — URL + creds) → $NATS_URL → localhost.
// Context reading copied forward from projects/edge-sensor/bridge/go/main.go.
func connectOptions(name string) (string, []nats.Option, error) {
	opts := []nats.Option{nats.Name(name)}
	if ctx := os.Getenv("NATS_CONTEXT"); ctx != "" {
		url, creds, err := readContext(ctx)
		if err != nil {
			return "", nil, err
		}
		if creds != "" {
			opts = append(opts, nats.UserCredentials(creds))
		}
		return url, opts, nil
	}
	if url := os.Getenv("NATS_URL"); url != "" {
		return url, opts, nil
	}
	return nats.DefaultURL, opts, nil
}

// readContext loads URL + creds from ~/.config/nats/context/<name>.json.
func readContext(name string) (url, creds string, err error) {
	home, err := os.UserHomeDir()
	if err != nil {
		return "", "", err
	}
	path := filepath.Join(home, ".config", "nats", "context", name+".json")
	data, err := os.ReadFile(path)
	if err != nil {
		return "", "", err
	}
	var ctx struct {
		URL   string `json:"url"`
		Creds string `json:"creds"`
	}
	if err := json.Unmarshal(data, &ctx); err != nil {
		return "", "", err
	}
	if ctx.URL == "" {
		ctx.URL = nats.DefaultURL
	}
	return ctx.URL, ctx.Creds, nil
}
