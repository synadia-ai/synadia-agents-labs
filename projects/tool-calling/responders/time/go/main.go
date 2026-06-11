// Command time is a plain-NATS responder on "tools.time". It is NOT the agent
// SDK — just request/reply. The simplest tool backend: no arguments in, the
// current UTC time out (something an LLM can't know on its own).
//
// request: (ignored)
// reply:   current UTC time, ISO-8601, e.g. "2026-06-07T19:30:00Z"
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
	"log"
	"os"
	"path/filepath"
	"time"

	"github.com/nats-io/nats.go"
)

const subject = "tools.time"

func main() {
	url, opts, err := connectOptions("time-responder")
	if err != nil {
		log.Fatalf("nats context: %v", err)
	}
	nc, err := nats.Connect(url, opts...)
	if err != nil {
		log.Fatalf("connect (%s): %v", url, err)
	}
	defer nc.Close()

	_, err = nc.Subscribe(subject, func(m *nats.Msg) {
		_ = m.Respond([]byte(time.Now().UTC().Format(time.RFC3339)))
	})
	if err != nil {
		log.Fatalf("subscribe: %v", err)
	}

	log.Printf("time responder (Go) answering %q on %s", subject, url)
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
