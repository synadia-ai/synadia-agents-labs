// Command calculator is a plain-NATS responder on "tools.calculator". It is NOT
// the agent SDK — just request/reply. A tool-calling agent's tool reaches this
// subject; the responder can be in any language (see ../typescript, ../python).
//
// request: {"a": number, "op": "+|-|*|/", "b": number}
// reply:   the result as a string, e.g. "437"  (or "error: …")
//
// Connection: $NATS_URL (default nats://127.0.0.1:4222).
package main

import (
	"encoding/json"
	"fmt"
	"log"
	"os"
	"strconv"

	"github.com/nats-io/nats.go"
)

const subject = "tools.calculator"

// Every calculator responder joins this queue group, so NATS delivers each
// request to exactly ONE member. With a single responder nothing changes; start
// several (any mix of languages, any machines) and they form a load-balanced
// fleet — kill one and the others keep serving.
const queue = "calculators"

type request struct {
	A  float64 `json:"a"`
	Op string  `json:"op"`
	B  float64 `json:"b"`
}

func calculate(r request) string {
	switch r.Op {
	case "+":
		return num(r.A + r.B)
	case "-":
		return num(r.A - r.B)
	case "*":
		return num(r.A * r.B)
	case "/":
		if r.B == 0 {
			return "error: division by zero"
		}
		return num(r.A / r.B)
	default:
		return fmt.Sprintf("error: unknown operator %q", r.Op)
	}
}

// num prints whole numbers without a trailing ".0" and never in scientific
// notation (e.g. 38193337, not 3.8193337e+07).
func num(f float64) string {
	return strconv.FormatFloat(f, 'f', -1, 64)
}

func main() {
	url := getenv("NATS_URL", nats.DefaultURL)
	nc, err := nats.Connect(url, nats.Name("calculator-responder"))
	if err != nil {
		log.Fatalf("connect (%s): %v", url, err)
	}
	defer nc.Close()

	_, err = nc.QueueSubscribe(subject, queue, func(m *nats.Msg) {
		out := "error: bad request"
		var r request
		if err := json.Unmarshal(m.Data, &r); err == nil {
			out = calculate(r)
		}
		_ = m.Respond([]byte(out))
		// In a fleet, this line shows WHICH member served the request.
		log.Printf("served: %s -> %s", m.Data, out)
	})
	if err != nil {
		log.Fatalf("subscribe: %v", err)
	}

	log.Printf("calculator responder (Go) answering %q on %s (queue %q)", subject, url, queue)
	log.Printf("press Ctrl+C to stop")
	select {} // block forever
}

func getenv(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}
