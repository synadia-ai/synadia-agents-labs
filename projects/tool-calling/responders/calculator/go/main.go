// Command calculator is a plain-NATS responder on "tools.calculator". It is NOT
// the agent SDK — just request/reply. A tool-calling agent's tool reaches this
// subject; the responder can be in any language (see ../typescript, ../python).
//
// request: {"a": number, "op": "+|-|*|/", "b": number}
// reply:   the result as a string, e.g. "437"  (or "error: …")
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
	"strconv"
	"strings"

	"github.com/nats-io/nats.go"
)

const subject = "tools.calculator"

// Every calculator responder joins this queue group, so NATS delivers each
// request to exactly ONE member. With a single responder nothing changes; start
// several (any mix of languages, any machines) and they form a load-balanced
// fleet — kill one and the others keep serving.
const queue = "calculators"

// flexFloat accepts JSON numbers AND numeric strings — LLMs sometimes pass
// numbers as strings, and the fleet should answer either way.
type flexFloat float64

func (f *flexFloat) UnmarshalJSON(b []byte) error {
	v, err := strconv.ParseFloat(strings.Trim(string(b), `"`), 64)
	if err != nil {
		return err
	}
	*f = flexFloat(v)
	return nil
}

type request struct {
	A  flexFloat `json:"a"`
	Op string    `json:"op"`
	B  flexFloat `json:"b"`
}

func calculate(r request) string {
	a, b := float64(r.A), float64(r.B)
	switch r.Op {
	case "+":
		return num(a + b)
	case "-":
		return num(a - b)
	case "*":
		return num(a * b)
	case "/":
		if b == 0 {
			return "error: division by zero"
		}
		return num(a / b)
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
	url, opts, err := connectOptions("calculator-responder")
	if err != nil {
		log.Fatalf("nats context: %v", err)
	}
	nc, err := nats.Connect(url, opts...)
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
