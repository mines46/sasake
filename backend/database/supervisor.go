package database

import (
	"context"
	"log"
	"os"
	"sync/atomic"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"sasake-backend/store"
)

var (
	isDBConnected  atomic.Bool
	schemaVerified atomic.Bool
)

// IsConnected returns whether the database pool is currently reachable
func IsConnected() bool {
	return isDBConnected.Load()
}

// StartSupervisor begins background health checks and auto-reconnection.
// It applies schema definitions and default credentials as soon as the database becomes available.
func StartSupervisor(ctx context.Context, pool *pgxpool.Pool, userStore store.UserStore) {
	// Attempt connection immediately on launch
	attemptInit(ctx, pool, userStore)

	ticker := time.NewTicker(3 * time.Second)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			attemptInit(ctx, pool, userStore)
		}
	}
}

func attemptInit(ctx context.Context, pool *pgxpool.Pool, userStore store.UserStore) {
	pingCtx, cancel := context.WithTimeout(ctx, 2*time.Second)
	err := pool.Ping(pingCtx)
	cancel()

	if err != nil {
		if isDBConnected.Load() {
			log.Printf("[WARNING] PostgreSQL connection lost (%v). SasaKe will automatically reconnect when database becomes reachable...", err)
			isDBConnected.Store(false)
			// Reset schema verification so when DB comes back online we verify tables
			schemaVerified.Store(false)
		}
		return
	}

	// Ping succeeded
	if !isDBConnected.Load() {
		log.Println("[SUCCESS] PostgreSQL database is reachable and healthy.")
		isDBConnected.Store(true)
	}

	// If schema has not been verified yet on this connection, verify schema & default accounts
	if !schemaVerified.Load() {
		applySchemaAndSeeds(ctx, pool, userStore)
	}
}

func applySchemaAndSeeds(ctx context.Context, pool *pgxpool.Pool, userStore store.UserStore) {
	schemaPaths := []string{
		"database/schema.sql",
		"../database/schema.sql",
		"../../database/schema.sql",
	}

	schemaApplied := false
	for _, sp := range schemaPaths {
		if data, err := os.ReadFile(sp); err == nil {
			log.Printf("[INFO] Ensuring database schema from %s", sp)
			initCtx, initCancel := context.WithTimeout(ctx, 15*time.Second)
			if _, execErr := pool.Exec(initCtx, string(data)); execErr != nil {
				log.Printf("[WARNING] Could not apply schema definitions: %v", execErr)
			} else {
				log.Println("[SUCCESS] Database schema verified and active.")
				schemaApplied = true
			}
			initCancel()
			break
		}
	}

	if schemaApplied {
		if userStore != nil {
			seedCtx, seedCancel := context.WithTimeout(ctx, 10*time.Second)
			if err := userStore.SeedDefaultUsers(seedCtx); err != nil {
				log.Printf("[WARNING] Could not verify default users: %v", err)
			} else {
				log.Println("[INFO] Default administrative account verified.")
			}
			seedCancel()
		}

		devCtx, devCancel := context.WithTimeout(ctx, 15*time.Second)
		if err := CheckAndSeedDevelopmentData(devCtx, pool); err != nil {
			log.Printf("[WARNING] Could not auto-seed development data: %v", err)
		}
		devCancel()

		schemaVerified.Store(true)
	}
}
