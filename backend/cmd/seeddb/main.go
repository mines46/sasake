package main

import (
	"context"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"time"

	"github.com/joho/godotenv"
	"sasake-backend/database"
)

func main() {
	fmt.Println("==================================================")
	fmt.Println("       SasaKe Database Reset & Fresh Seed Engine   ")
	fmt.Println("==================================================")

	// 1. Try finding and loading .env
	envPaths := []string{".env", "../.env", "../../.env"}
	for _, p := range envPaths {
		if err := godotenv.Load(p); err == nil {
			fmt.Printf(" Loaded environment from: %s\n", p)
			break
		}
	}

	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()

	pool, err := database.ConnectPool(ctx)
	if err != nil {
		log.Fatalf("❌ Failed to connect to PostgreSQL: %v", err)
	}
	defer pool.Close()
	fmt.Println(" Live connection to PostgreSQL established.")

	// 2. Ensure schema definitions are updated
	schemaPaths := []string{
		"database/schema.sql",
		"../database/schema.sql",
		"../../database/schema.sql",
	}
	var schemaContent []byte
	for _, sp := range schemaPaths {
		abs, _ := filepath.Abs(sp)
		data, err := os.ReadFile(abs)
		if err == nil {
			schemaContent = data
			break
		}
	}
	if schemaContent != nil {
		if _, err := pool.Exec(ctx, string(schemaContent)); err != nil {
			log.Fatalf("❌ Failed to verify schema: %v", err)
		}
		fmt.Println(" Schema structures and constraints verified.")
	}

	// 3. Clear existing old data
	fmt.Println(" Purging old data (TRUNCATE CASCADE)...")
	truncateQuery := `
		TRUNCATE TABLE 
			invoice_items, 
			invoices, 
			attendance, 
			class_schedules, 
			enrollments, 
			classes, 
			students, 
			users 
		CASCADE;
	`
	if _, err := pool.Exec(ctx, truncateQuery); err != nil {
		log.Fatalf("❌ Failed to truncate old data: %v", err)
	}
	fmt.Println(" All previous records cleared successfully.")

	// 4. Seed fresh development dataset using current dates
	if err := database.SeedMockData(ctx, pool); err != nil {
		log.Fatalf("❌ Failed to seed database: %v", err)
	}

	fmt.Println("\n==================================================")
	fmt.Println(" ✅ Database reset & freshly seeded successfully! ")
	fmt.Println("==================================================")
	fmt.Println(" Summary of new data:")
	fmt.Println("   - Users:        2 accounts (admin & profesor)")
	fmt.Println("   - Classes:      6 courses (4 Tarifa fija, 2 Según asistencia)")
	fmt.Println("   - Schedules:    9 weekly recurring slots")
	fmt.Println("   - Students:     20 students (exact multiple of 10 for batch A4 printing)")
	fmt.Println("   - Enrollments:  22 active student enrollments")
	fmt.Println("   - Attendance:   18 current-month session logs (present, late, unexcused, excused)")
	fmt.Println("   - Invoices:     10 official recibos (dated today, ready for 10-per-A4 grid print)")
	fmt.Println("==================================================")
}

