// Command bridge is a NATS microservice that bridges two NATS systems.
//
// It serves a request/reply endpoint on a CLOUD NATS so a cloud-side agent can
// call it as a tool. On each call it reaches DOWN to a separate EDGE NATS to
// read a chip-temperature sensor, then replies to the cloud caller.
//
//	cloud agent ──tool──▶  [cloud: sensors.chip_temp]  ──▶ bridge
//	                                                         │
//	                       [edge: ionode-01.hal.chip_temp] ◀── sensor
//
// The two connections are the whole point: the agent never knows the sensor
// lives on a different NATS domain — it just calls a subject.
//
// Cloud connection: NATS_URL (+ optional NATS_CREDS), or a `nats` CLI context
//   via NATS_CONTEXT, else nats://127.0.0.1:4222.
// Edge  connection: EDGE_NATS_URL, default nats://127.0.0.1:4223.
package main

import (
	"encoding/json"
	"log"
	"os"
	"path/filepath"
	"time"

	"github.com/nats-io/nats.go"
	"github.com/nats-io/nats.go/micro"
)

const (
	cloudSubject = "sensors.chip_temp"       // what the agent's tool calls (cloud)
	edgeSubject  = "ionode-01.hal.chip_temp" // what the sensor answers on (edge)
)

func main() {
	cloud, err := connectCloud()
	if err != nil {
		log.Fatalf("cloud connect: %v", err)
	}
	defer cloud.Close()

	edgeURL := getenv("EDGE_NATS_URL", "nats://127.0.0.1:4223")
	edge, err := nats.Connect(edgeURL, nats.Name("edge-sensor-bridge (edge)"))
	if err != nil {
		log.Fatalf("edge connect (%s): %v", edgeURL, err)
	}
	defer edge.Close()

	// Register a microservice on the CLOUD so it shows up in `nats micro ls`.
	svc, err := micro.AddService(cloud, micro.Config{
		Name:        "edge-sensor-bridge",
		Version:     "0.1.0",
		Description: "Bridges a cloud agent to a chip-temp sensor on a separate edge NATS",
	})
	if err != nil {
		log.Fatalf("add service: %v", err)
	}

	err = svc.AddEndpoint("chip_temp",
		micro.HandlerFunc(func(req micro.Request) {
			// Reach down to the sensor on the EDGE NATS; pass the reading up.
			msg, err := edge.Request(edgeSubject, nil, 2*time.Second)
			if err != nil {
				log.Printf("edge read failed: %v", err)
				_ = req.Error("503", "sensor unavailable", nil)
				return
			}
			log.Printf("chip_temp -> %s", msg.Data)
			_ = req.Respond(msg.Data)
		}),
		micro.WithEndpointSubject(cloudSubject),
	)
	if err != nil {
		log.Fatalf("add endpoint: %v", err)
	}

	log.Printf("edge-sensor-bridge up")
	log.Printf("  cloud endpoint : %s  (serving the agent)", cloudSubject)
	log.Printf("  edge sensor    : %s  (reading the sensor at %s)", edgeSubject, edgeURL)
	log.Printf("press Ctrl+C to stop")
	select {} // block forever
}

// connectCloud connects to the cloud NATS: NATS_URL (+ optional NATS_CREDS)
// wins; otherwise a `nats` CLI context via NATS_CONTEXT; otherwise localhost.
func connectCloud() (*nats.Conn, error) {
	const name = "edge-sensor-bridge (cloud)"
	if url := os.Getenv("NATS_URL"); url != "" {
		opts := []nats.Option{nats.Name(name)}
		if creds := os.Getenv("NATS_CREDS"); creds != "" {
			opts = append(opts, nats.UserCredentials(creds))
		}
		return nats.Connect(url, opts...)
	}
	if ctx := os.Getenv("NATS_CONTEXT"); ctx != "" {
		url, creds, err := readContext(ctx)
		if err != nil {
			return nil, err
		}
		opts := []nats.Option{nats.Name(name)}
		if creds != "" {
			opts = append(opts, nats.UserCredentials(creds))
		}
		return nats.Connect(url, opts...)
	}
	return nats.Connect(nats.DefaultURL, nats.Name(name)) // nats://127.0.0.1:4222
}

// readContext reads ~/.config/nats/context/<name>.json — the same context files
// the `nats` CLI and the TS agent use.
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

func getenv(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}
