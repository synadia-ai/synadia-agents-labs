// Command time is a plain-NATS responder on "tools.time". It is NOT the agent
// SDK — just request/reply. The simplest tool backend: no arguments in, the
// current UTC time out (something an LLM can't know on its own).
//
// request: (ignored)
// reply:   current UTC time, ISO-8601, e.g. "2026-06-07T19:30:00Z"
//
// Connection: $NATS_URL (default nats://127.0.0.1:4222).
package main

import (
	"log"
	"os"
	"time"

	"github.com/nats-io/nats.go"
)

const subject = "tools.time"

func main() {
	url := getenv("NATS_URL", nats.DefaultURL)
	nc, err := nats.Connect(url, nats.Name("time-responder"))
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

func getenv(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}
