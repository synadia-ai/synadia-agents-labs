// Command mock-sensor stands in for a real chip-temperature sensor so the whole
// demo runs without hardware. It answers request/reply on the EDGE NATS subject
// the bridge reads, returning a temperature as a bare float string (e.g. "47.5").
//
// The value starts at MOCK_TEMP (default 45.0 °C) and, if MOCK_RISE_C_PER_S is
// set, climbs over time — handy for demoing the agent's verdict flipping from
// "fine" to "too hot".
//
// Connection: $NATS_URL, default nats://127.0.0.1:4223 (the EDGE NATS).
package main

import (
	"fmt"
	"log"
	"os"
	"strconv"
	"time"

	"github.com/nats-io/nats.go"
)

const edgeSubject = "ionode-01.hal.chip_temp"

func main() {
	url := getenv("NATS_URL", "nats://127.0.0.1:4223")
	nc, err := nats.Connect(url, nats.Name("mock-sensor"))
	if err != nil {
		log.Fatalf("connect (%s): %v", url, err)
	}
	defer nc.Close()

	base := envFloat("MOCK_TEMP", 45.0)
	rise := envFloat("MOCK_RISE_C_PER_S", 0.0)
	start := time.Now()

	_, err = nc.Subscribe(edgeSubject, func(m *nats.Msg) {
		t := base + rise*time.Since(start).Seconds()
		_ = m.Respond([]byte(fmt.Sprintf("%.1f", t)))
	})
	if err != nil {
		log.Fatalf("subscribe: %v", err)
	}

	log.Printf("mock-sensor answering %q on %s", edgeSubject, url)
	log.Printf("  base %.1f°C, rise %.2f°C/s", base, rise)
	log.Printf("press Ctrl+C to stop")
	select {} // block forever
}

func getenv(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}

func envFloat(k string, def float64) float64 {
	if v := os.Getenv(k); v != "" {
		if f, err := strconv.ParseFloat(v, 64); err == nil {
			return f
		}
	}
	return def
}
