package database

import (
	"context"
	"fmt"
	"log"
	"os"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// ConnectPool establishes a resilient connection pool to PostgreSQL using pgxpool.
// Configured for non-blocking startup and aggressive health-checking so the application
// can boot before the database and automatically reconnect after external drive or container restarts.
func ConnectPool(ctx context.Context) (*pgxpool.Pool, error) {
	connStr := os.Getenv("DATABASE_URL")
	if connStr == "" {
		host := os.Getenv("DB_HOST")
		if host == "" {
			host = "localhost"
		}
		port := os.Getenv("DB_PORT")
		if port == "" {
			port = "5432"
		}
		user := os.Getenv("DB_USER")
		password := os.Getenv("DB_PASSWORD")
		dbname := os.Getenv("DB_NAME")
		sslmode := os.Getenv("DB_SSLMODE")
		if sslmode == "" {
			sslmode = "disable"
		}

		connStr = fmt.Sprintf(
			"postgres://%s:%s@%s:%s/%s?sslmode=%s",
			user, password, host, port, dbname, sslmode,
		)
	}

	config, err := pgxpool.ParseConfig(connStr)
	if err != nil {
		return nil, fmt.Errorf("failed to parse database config: %w", err)
	}

	config.MaxConns = 25
	// MinConns = 0 allows the pool to initialize lazily without blocking at boot if DB is temporarily offline
	config.MinConns = 0
	config.MaxConnLifetime = 30 * time.Minute
	config.MaxConnIdleTime = 5 * time.Minute
	// HealthCheckPeriod ensures broken sockets from restarted DBs or disconnected drives are purged within 2 seconds
	config.HealthCheckPeriod = 2 * time.Second

	pool, err := pgxpool.NewWithConfig(ctx, config)
	if err != nil {
		return nil, fmt.Errorf("failed to create connection pool: %w", err)
	}

	// Verify connectivity at startup, but do not close pool or exit if DB is not ready yet
	pingCtx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()

	if err := pool.Ping(pingCtx); err != nil {
		log.Printf("[WARNING] PostgreSQL is not reachable at startup (%v). Resilient pool active: SasaKe will start and automatically reconnect as soon as database is ready.", err)
	} else {
		log.Println("[SUCCESS] Connected to PostgreSQL pool successfully.")
	}

	return pool, nil
}
