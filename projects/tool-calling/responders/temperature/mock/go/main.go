// Command temperature is a plain-NATS responder on "tools.temperature". It is
// NOT the agent SDK. This is the MOCK variant: a deterministic lookup table,
// fully offline. The live sibling (../live) answers the same subject from a real
// weather API.
//
// request: {"location": "Berlin"}
// reply:   the temperature as a string, e.g. "19°C"  (or "error: …")
//
// Connection: $NATS_URL (default nats://127.0.0.1:4222).
package main

import (
	"encoding/json"
	"fmt"
	"log"
	"os"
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
	url := getenv("NATS_URL", nats.DefaultURL)
	nc, err := nats.Connect(url, nats.Name("temperature-responder"))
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

func getenv(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}
