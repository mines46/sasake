package main

import (
	"context"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"strings"
	"syscall"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"
	"github.com/joho/godotenv"

	"sasake-backend/database"
	"sasake-backend/handlers"
	"sasake-backend/store"
)

func main() {
	// 1. Load environment variables
	if err := godotenv.Load("../.env"); err != nil {
		_ = godotenv.Load(".env")
	}

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}

	// 2. Connect to PostgreSQL (Resilient non-blocking connection pool)
	pool, err := database.ConnectPool(context.Background())
	if err != nil {
		log.Fatalf("[FATAL] Could not initialize PostgreSQL configuration: %v", err)
	}
	defer pool.Close()

	// 3. Initialize Stores
	studentStore := store.NewStudentStore(pool)
	classStore := store.NewClassStore(pool)
	attendanceStore := store.NewAttendanceStore(pool)
	invoiceStore := store.NewInvoiceStore(pool)
	userStore := store.NewUserStore(pool)
	enrollmentStore := store.NewEnrollmentStore(pool)

	// 4. Start Background Connection, Reconnect & Schema Supervisor
	go database.StartSupervisor(context.Background(), pool, userStore)

	// 5. Initialize Handlers
	authHandler := handlers.NewAuthHandler(userStore)
	studentHandler := handlers.NewStudentHandler(studentStore)
	classHandler := handlers.NewClassHandler(classStore)
	enrollmentHandler := handlers.NewEnrollmentHandler(enrollmentStore)
	attendanceHandler := handlers.NewAttendanceHandler(attendanceStore)
	invoiceHandler := handlers.NewInvoiceHandler(invoiceStore)

	// 6. Setup chi Router & Middlewares
	r := chi.NewRouter()

	r.Use(middleware.RequestID)
	r.Use(middleware.RealIP)
	r.Use(middleware.Logger)
	r.Use(middleware.Recoverer)
	r.Use(middleware.Timeout(60 * time.Second))

	// CORS configuration
	allowedOrigins := []string{"http://localhost:*", "http://127.0.0.1:*"}
	if envOrigins := os.Getenv("ALLOWED_ORIGINS"); envOrigins != "" {
		for _, o := range strings.Split(envOrigins, ",") {
			if trimmed := strings.TrimSpace(o); trimmed != "" {
				allowedOrigins = append(allowedOrigins, trimmed)
			}
		}
	}

	r.Use(cors.Handler(cors.Options{
		AllowedOrigins: allowedOrigins,
		AllowOriginFunc: func(r *http.Request, origin string) bool {
			if os.Getenv("ALLOWED_ORIGINS") == "" {
				return true
			}
			return false
		},
		AllowedMethods:   []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		AllowedHeaders:   []string{"Accept", "Authorization", "Content-Type", "X-CSRF-Token", "X-User-Role", "X-User-Id"},
		ExposedHeaders:   []string{"Link"},
		AllowCredentials: true,
		MaxAge:           300,
	}))

	// Health check endpoint
	r.Get("/api/health", func(w http.ResponseWriter, r *http.Request) {
		dbStatus := "connected"
		pingCtx, cancel := context.WithTimeout(r.Context(), 1*time.Second)
		defer cancel()
		if pool.Ping(pingCtx) != nil {
			dbStatus = "disconnected"
		}
		w.Header().Set("Content-Type", "application/json")
		fmt.Fprintf(w, `{"status":"ok","app":"sasake-backend","database":"%s","time":"%s"}`+"\n", dbStatus, time.Now().Format(time.RFC3339))
	})

	// Mount Subrouters (Always active and resilient)
	r.Route("/api/auth", func(sub chi.Router) {
		authHandler.RegisterAuthRoutes(sub)
	})

	r.Route("/api/users", func(sub chi.Router) {
		authHandler.RegisterUserRoutes(sub)
	})

	r.Route("/api/students", func(sub chi.Router) {
		studentHandler.RegisterRoutes(sub)
		enrollmentHandler.RegisterStudentSubroutes(sub)
	})

	r.Route("/api/classes", func(sub chi.Router) {
		classHandler.RegisterRoutes(sub)
		enrollmentHandler.RegisterClassSubroutes(sub)
	})

	r.Route("/api/schedules", func(sub chi.Router) {
		classHandler.RegisterScheduleRoutes(sub)
	})

	r.Route("/api/enrollments", func(sub chi.Router) {
		enrollmentHandler.RegisterRoutes(sub)
	})

	r.Route("/api/attendance", func(sub chi.Router) {
		attendanceHandler.RegisterRoutes(sub)
	})

	r.Route("/api/invoices", func(sub chi.Router) {
		invoiceHandler.RegisterRoutes(sub)
	})

	// 5. Serve Frontend Static Assets (Single-Port Unified Deployment)
	distCandidates := []string{
		"../frontend/dist",
		"./frontend/dist",
		"dist",
	}
	var distDir string
	for _, candidate := range distCandidates {
		if stat, err := os.Stat(candidate); err == nil && stat.IsDir() {
			distDir = candidate
			break
		}
	}

	if distDir != "" {
		log.Printf("[INFO] Serving static frontend application from: %s", distDir)
		fs := http.FileServer(http.Dir(distDir))
		r.HandleFunc("/*", func(w http.ResponseWriter, r *http.Request) {
			if strings.HasPrefix(r.URL.Path, "/api") {
				http.NotFound(w, r)
				return
			}
			filePath := filepath.Join(distDir, filepath.Clean(r.URL.Path))
			if stat, err := os.Stat(filePath); err == nil && !stat.IsDir() {
				fs.ServeHTTP(w, r)
				return
			}
			// SPA Client-Side Route Fallback
			http.ServeFile(w, r, filepath.Join(distDir, "index.html"))
		})
	} else {
		log.Println("[INFO] Frontend dist directory not found. Serving API endpoints only.")
	}

	// 6. Start Server with Graceful Shutdown
	srv := &http.Server{
		Addr:         ":" + port,
		Handler:      r,
		ReadTimeout:  15 * time.Second,
		WriteTimeout: 15 * time.Second,
		IdleTimeout:  60 * time.Second,
	}

	go func() {
		log.Printf("SasaKe backend server listening on port :%s", port)
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("Server error: %v", err)
		}
	}()

	// Wait for interrupt signal
	stop := make(chan os.Signal, 1)
	signal.Notify(stop, os.Interrupt, syscall.SIGTERM)
	<-stop

	log.Println("Shutting down server gracefully...")
	shutdownCtx, shutdownCancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer shutdownCancel()

	if err := srv.Shutdown(shutdownCtx); err != nil {
		log.Printf("Server shutdown error: %v", err)
	}
	log.Println("Server stopped.")
}
