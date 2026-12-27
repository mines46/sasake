package database

import (
	"context"
	"fmt"
	"log"
	"os"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"sasake-backend/utils"
)

var spanishMonths = []string{
	"Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
	"Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
}

func countScheduledSessionsInMonth(year int, month time.Month, isoWeekdays ...int) int {
	allowed := make(map[int]bool, len(isoWeekdays))
	for _, d := range isoWeekdays {
		allowed[d] = true
	}
	count := 0
	firstDay := time.Date(year, month, 1, 0, 0, 0, 0, time.UTC)
	for cur := firstDay; cur.Month() == month; cur = cur.AddDate(0, 0, 1) {
		isoDay := int(cur.Weekday())
		if isoDay == 0 {
			isoDay = 7
		}
		if allowed[isoDay] {
			count++
		}
	}
	return count
}

// CheckAndSeedDevelopmentData checks if the environment is development (ENV=development or SEED_MOCK_DATA=true).
// If in development and the database is empty, it automatically populates the full mock dataset.
func CheckAndSeedDevelopmentData(ctx context.Context, pool *pgxpool.Pool) error {
	envMode := strings.ToLower(strings.TrimSpace(os.Getenv("ENV")))
	seedMock := strings.ToLower(strings.TrimSpace(os.Getenv("SEED_MOCK_DATA")))

	if seedMock == "false" || seedMock == "0" {
		log.Println("[INFO] SEED_MOCK_DATA=false explicitly set. Skipping mock data seeding.")
		return nil
	}

	isDev := envMode == "development" || envMode == "dev" || seedMock == "true" || seedMock == "1"
	if !isDev {
		log.Println("[INFO] Production environment detected. Running clean without mock data.")
		return nil
	}

	// Check if database already contains students
	var studentCount int
	err := pool.QueryRow(ctx, "SELECT COUNT(*) FROM students").Scan(&studentCount)
	if err != nil {
		return fmt.Errorf("failed to check student count: %w", err)
	}

	if studentCount > 0 {
		log.Printf("[INFO] Development database already has %d students. Skipping mock auto-seed.", studentCount)
		return nil
	}

	log.Println("[INFO] Development environment with empty database detected. Seeding full mock dataset...")
	return SeedMockData(ctx, pool)
}

// SeedMockData populates the database with the complete development dataset
func SeedMockData(ctx context.Context, pool *pgxpool.Pool) error {
	tx, err := pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("failed to begin seed transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	// 1. Seed Users (admin & teacher)
	adminHash, err := utils.HashPassword("admin123")
	if err != nil {
		return err
	}
	teacherHash, err := utils.HashPassword("profesor123")
	if err != nil {
		return err
	}

	usersSQL := `
		INSERT INTO users (id, email, username, password_hash, full_name, role, is_active, created_at, updated_at)
		VALUES 
		('00000000-0000-0000-0000-000000000001', 'admin@encina.com', 'admin', $1, 'Administrador Encina', 'admin', TRUE, NOW(), NOW()),
		('00000000-0000-0000-0000-000000000002', 'profesor@encina.com', 'profesor', $2, 'Profesor Encina', 'teacher', TRUE, NOW(), NOW())
		ON CONFLICT (username) DO NOTHING;
	`
	if _, err := tx.Exec(ctx, usersSQL, adminHash, teacherHash); err != nil {
		return fmt.Errorf("failed to seed users: %w", err)
	}

	// 2. Seed Classes (with current academic year start/end dates so they appear cleanly on the timetable)
	nowYear := time.Now().Year()
	courseStart := fmt.Sprintf("%04d-09-01", nowYear)
	courseEnd := fmt.Sprintf("%04d-06-30", nowYear+1)
	if time.Now().Month() < time.September {
		courseStart = fmt.Sprintf("%04d-09-01", nowYear-1)
		courseEnd = fmt.Sprintf("%04d-06-30", nowYear)
	}

	classesSQL := fmt.Sprintf(`
		INSERT INTO classes (id, name, description, instructor_name, capacity, cost_per_session_cents, price_cents, billing_period, class_type, start_date, end_date, is_active, created_at)
		VALUES 
		('11111111-1111-1111-1111-111111111111', 'Matemáticas Avanzadas (Selectividad)', 'Preparación intensiva para EBAU / Selectividad. Cálculo, matrices y geometría.', 'Dr. Arthur Vance', 16, 2500, 20000, 'monthly', 'group', '%[1]s', '%[2]s', TRUE, NOW()),
		('22222222-2222-2222-2222-222222222222', 'Programación Python & Robótica 101', 'Programación aplicada, microcontroladores Arduino y algoritmos prácticos.', 'Sarah Jenkins', 12, 3000, 24000, 'monthly', 'group', '%[1]s', '%[2]s', TRUE, NOW()),
		('33333333-3333-3333-3333-333333333333', 'Inglés B2 First (Cambridge)', 'Gramática, vocabulario y speaking enfocado a certificaciones oficiales de Cambridge.', 'Takeshi Yamada', 14, 2000, 16000, 'monthly', 'group', '%[1]s', '%[2]s', TRUE, NOW()),
		('44444444-4444-4444-4444-444444444444', 'Arte Digital & Ilustración', 'Composición, teoría del color, modelado 2D y técnicas digitales modernas.', 'Maya Lin', 10, 2200, 17600, 'monthly', 'group', '%[1]s', '%[2]s', TRUE, NOW()),
		('55555555-5555-5555-5555-555555555555', 'Masterclass Individual de Piano', 'Clases particulares de técnica acústica y repertorio para pianistas.', 'Julian Cole', 1, 3500, 28000, 'monthly', 'individual', '%[1]s', '%[2]s', TRUE, NOW()),
		('66666666-6666-6666-6666-666666666666', 'Clase Particular de Física y Química', 'Refuerzo individualizado de cinemática, termodinámica y estequiometría.', 'Dr. Marcos Valdés', 1, 3000, 24000, 'monthly', 'individual', '%[1]s', '%[2]s', TRUE, NOW())
		ON CONFLICT (id) DO NOTHING;
	`, courseStart, courseEnd)
	if _, err := tx.Exec(ctx, classesSQL); err != nil {
		return fmt.Errorf("failed to seed classes: %w", err)
	}

	// 3. Seed Schedules
	schedulesSQL := `
		INSERT INTO class_schedules (class_id, day_of_week, start_time, end_time, room)
		VALUES 
		('11111111-1111-1111-1111-111111111111', 2, '09:00:00', '10:30:00', 'Aula 101'),
		('11111111-1111-1111-1111-111111111111', 5, '09:00:00', '10:30:00', 'Aula 101'),
		('22222222-2222-2222-2222-222222222222', 1, '11:00:00', '12:30:00', 'Lab Robótica'),
		('22222222-2222-2222-2222-222222222222', 3, '11:00:00', '12:30:00', 'Lab Robótica'),
		('33333333-3333-3333-3333-333333333333', 2, '16:00:00', '17:30:00', 'Aula 102'),
		('33333333-3333-3333-3333-333333333333', 4, '16:00:00', '17:30:00', 'Aula 102'),
		('44444444-4444-4444-4444-444444444444', 6, '10:00:00', '13:00:00', 'Aula Multimedia'),
		('55555555-5555-5555-5555-555555555555', 4, '17:30:00', '18:30:00', 'Sala Música 1'),
		('66666666-6666-6666-6666-666666666666', 3, '18:00:00', '19:00:00', 'Aula 103');
	`
	if _, err := tx.Exec(ctx, schedulesSQL); err != nil {
		return fmt.Errorf("failed to seed schedules: %w", err)
	}

	// 4. Seed 20 Students
	studentsSQL := `
		INSERT INTO students (id, first_name, last_name, email, phone, is_minor, guardian_name, guardian_phone, course, academic_year, school_name, status, created_at, updated_at)
		VALUES 
		-- Menores (Requieren tutor)
		('f873752e-5612-4f36-9b51-3cfd81b37991', 'Elena', 'Rostova', 'elena.rostova@encina.com', '+34 611 234 567', TRUE, 'Mikhail Rostov', '+34 611 234 500', 'Bachillerato', '2º año', 'IES Virgen Blanca', 'active', NOW(), NOW()),
		('a12e345b-6789-4def-0123-456789abcdef', 'Kenji', 'Sato', 'kenji.sato@encina.com', '+34 622 345 678', TRUE, 'Aoi Sato', '+34 622 345 600', 'ESO', '4º año', 'Colegio San Viator', 'active', NOW(), NOW()),
		('d45b678e-901c-4012-3456-789012def012', 'Lucía', 'Fernández', 'lucia.fernandez@encina.com', '+34 655 678 901', TRUE, 'Carlos Fernández', '+34 655 678 900', 'Bachillerato', '1º año', 'IES Federico Baraibar', 'active', NOW(), NOW()),
		('f67d8901-123e-4234-5678-901234f01234', 'Sofía', 'Navarro', 'sofia.navarro@encina.com', '+34 677 890 123', TRUE, 'Andrés Navarro', '+34 677 890 100', 'ESO', '3º año', 'Colegio Sagrado Corazón', 'active', NOW(), NOW()),
		('52334567-7894-4890-1234-567890567890', 'Daniel', 'Romero', 'daniel.romero@encina.com', '+34 643 456 789', TRUE, 'Javier Romero', '+34 643 456 700', 'ESO', '2º año', 'IES Los Herrán', 'active', NOW(), NOW()),

		-- Mayores de edad (+18 años, contacto directo, sin tutor)
		('b23f456c-789a-4ef0-1234-567890bcdef0', 'Amara', 'Okafor', 'amara.okafor@encina.com', '+34 633 456 789', FALSE, NULL, NULL, 'Grado en Biología', '2º año', 'ULE', 'active', NOW(), NOW()),
		('c34a567d-890b-4f01-2345-678901cdef01', 'Mateo', 'García', 'mateo.garcia@encina.com', '+34 644 567 890', FALSE, NULL, NULL, 'Bachillerato', '2º año', 'IES Francisco de Vitoria', 'active', NOW(), NOW()),
		('e56c789f-012d-4123-4567-890123ef0123', 'Carlos', 'Morales', 'carlos.morales@encina.com', '+34 666 789 012', FALSE, NULL, NULL, 'Grado en ADE', '2º año', 'UPV/EHU', 'active', NOW(), NOW()),
		('078e9012-234f-4345-6789-012345012345', 'Alejandro', 'Gómez', 'alejandro.gomez@encina.com', '+34 688 901 234', FALSE, NULL, NULL, 'Bachillerato', '1º año', 'IES Mendebaldea', 'active', NOW(), NOW()),
		('189f0123-3450-4456-7890-123456123456', 'Carmen', 'Ruiz', 'carmen.ruiz@encina.com', '+34 699 012 345', FALSE, NULL, NULL, 'Grado en Filología', '4º año', 'Universidad de Deusto', 'active', NOW(), NOW()),
		('29001234-4561-4567-8901-234567234567', 'David', 'Torres', 'david.torres@encina.com', '+34 610 123 456', FALSE, NULL, NULL, 'FP Superior DAW', '2º año', 'CIFP Ciudad Jardín', 'active', NOW(), NOW()),
		('30112345-5672-4678-9012-345678345678', 'Javier', 'Martín', 'javier.martin@encina.com', '+34 621 234 567', FALSE, NULL, NULL, 'Bachillerato', '2º año', 'IES Virgen Blanca', 'active', NOW(), NOW()),
		('41223456-6783-4789-0123-456789456789', 'Paula', 'Sánchez', 'paula.sanchez@encina.com', '+34 632 345 678', FALSE, NULL, NULL, 'Grado en Medicina', '3º año', 'ULE', 'active', NOW(), NOW()),
		('63445678-8905-4901-2345-678901678901', 'Alba', 'Vega', 'alba.vega@encina.com', '+34 654 567 890', FALSE, NULL, NULL, 'FP Superior DAM', '2º año', 'CIFP Mendizabala', 'active', NOW(), NOW()),
		('74556789-9016-4012-3456-789012789012', 'Hugo', 'Navarro', 'hugo.navarro@encina.com', '+34 665 678 901', FALSE, NULL, NULL, 'Bachillerato', '1º año', 'IES Koldo Mitxelena', 'active', NOW(), NOW()),
		('85667890-0127-4123-4567-890123890123', 'Irene', 'Delgado', 'irene.delgado@encina.com', '+34 676 789 012', FALSE, NULL, NULL, 'Conservatorio Profesional', '3º año', 'Conservatorio Jesús Guridi', 'active', NOW(), NOW()),
		('96778901-1238-4234-5678-901234901234', 'Gonzalo', 'Castillo', 'gonzalo.castillo@encina.com', '+34 687 890 123', FALSE, NULL, NULL, 'Bachillerato', '2º año', 'Colegio San Prudencio', 'active', NOW(), NOW()),
		('a7889012-2349-4345-6789-012345012346', 'Marina', 'Ortiz', 'marina.ortiz@encina.com', '+34 698 901 234', FALSE, NULL, NULL, 'Bachillerato', '2º año', 'IES Ekialdea', 'active', NOW(), NOW()),
		('b8990123-345a-4456-7890-123456123457', 'Pablo', 'Serrano', 'pablo.serrano@encina.com', '+34 619 012 345', FALSE, NULL, NULL, 'ESO', '4º año', 'Colegio Presentación de María', 'active', NOW(), NOW()),
		('c9aa1234-456b-4567-8901-234567234568', 'Claudia', 'Reyes', 'claudia.reyes@encina.com', '+34 620 123 456', FALSE, NULL, NULL, 'ESO', '3º año', 'Colegio Vera Cruz', 'active', NOW(), NOW())
		ON CONFLICT (id) DO NOTHING;
	`
	if _, err := tx.Exec(ctx, studentsSQL); err != nil {
		return fmt.Errorf("failed to seed students: %w", err)
	}

	// 5. Seed Enrollments
	enrollmentsSQL := `
		INSERT INTO enrollments (student_id, class_id, enrolled_at, status)
		VALUES 
		('f873752e-5612-4f36-9b51-3cfd81b37991', '11111111-1111-1111-1111-111111111111', NOW(), 'active'),
		('f873752e-5612-4f36-9b51-3cfd81b37991', '55555555-5555-5555-5555-555555555555', NOW(), 'active'),
		('a12e345b-6789-4def-0123-456789abcdef', '22222222-2222-2222-2222-222222222222', NOW(), 'active'),
		('b23f456c-789a-4ef0-1234-567890bcdef0', '33333333-3333-3333-3333-333333333333', NOW(), 'active'),
		('b23f456c-789a-4ef0-1234-567890bcdef0', '66666666-6666-6666-6666-666666666666', NOW(), 'active'),
		('c34a567d-890b-4f01-2345-678901cdef01', '11111111-1111-1111-1111-111111111111', NOW(), 'active'),
		('d45b678e-901c-4012-3456-789012def012', '55555555-5555-5555-5555-555555555555', NOW(), 'active'),
		('e56c789f-012d-4123-4567-890123ef0123', '44444444-4444-4444-4444-444444444444', NOW(), 'active'),
		('f67d8901-123e-4234-5678-901234f01234', '11111111-1111-1111-1111-111111111111', NOW(), 'active'),
		('078e9012-234f-4345-6789-012345012345', '22222222-2222-2222-2222-222222222222', NOW(), 'active'),
		('189f0123-3450-4456-7890-123456123456', '33333333-3333-3333-3333-333333333333', NOW(), 'active'),
		('29001234-4561-4567-8901-234567234567', '44444444-4444-4444-4444-444444444444', NOW(), 'active'),
		('30112345-5672-4678-9012-345678345678', '11111111-1111-1111-1111-111111111111', NOW(), 'active'),
		('41223456-6783-4789-0123-456789456789', '22222222-2222-2222-2222-222222222222', NOW(), 'active'),
		('52334567-7894-4890-1234-567890567890', '33333333-3333-3333-3333-333333333333', NOW(), 'active'),
		('63445678-8905-4901-2345-678901678901', '44444444-4444-4444-4444-444444444444', NOW(), 'active'),
		('74556789-9016-4012-3456-789012789012', '11111111-1111-1111-1111-111111111111', NOW(), 'active'),
		('85667890-0127-4123-4567-890123890123', '55555555-5555-5555-5555-555555555555', NOW(), 'active'),
		('96778901-1238-4234-5678-901234901234', '66666666-6666-6666-6666-666666666666', NOW(), 'active'),
		('a7889012-2349-4345-6789-012345012346', '33333333-3333-3333-3333-333333333333', NOW(), 'active'),
		('b8990123-345a-4456-7890-123456123457', '11111111-1111-1111-1111-111111111111', NOW(), 'active'),
		('c9aa1234-456b-4567-8901-234567234568', '22222222-2222-2222-2222-222222222222', NOW(), 'active')
		ON CONFLICT (student_id, class_id) DO NOTHING;
	`
	if _, err := tx.Exec(ctx, enrollmentsSQL); err != nil {
		return fmt.Errorf("failed to seed enrollments: %w", err)
	}

	// Dynamic current-month dates and exact scheduled session counts for Tarifa fija classes
	now := time.Now()
	year := now.Year()
	month := now.Month()
	monthPrefix := fmt.Sprintf("%04d-%02d", year, int(month))
	monthLabel := fmt.Sprintf("Mensualidad %s %d", spanishMonths[int(month)-1], year)
	issueDate := now.Format("2006-01-02")
	dueDate := now.AddDate(0, 0, 5).Format("2006-01-02")

	// Compute real scheduled sessions in the current month matching class_schedules
	mathSessions := countScheduledSessionsInMonth(year, month, 2, 5)   // Tue & Fri (25.00 €/session)
	mathTotal := mathSessions * 2500
	pythonSessions := countScheduledSessionsInMonth(year, month, 1, 3) // Mon & Wed (30.00 €/session)
	pythonTotal := pythonSessions * 3000
	englishSessions := countScheduledSessionsInMonth(year, month, 2, 4) // Tue & Thu (20.00 €/session)
	englishTotal := englishSessions * 2000
	artSessions := countScheduledSessionsInMonth(year, month, 6) // Sat (22.00 €/session)
	artTotal := artSessions * 2200

	// 6. Seed Attendance Records (current month)
	attendanceSQL := fmt.Sprintf(`
		INSERT INTO attendance (student_id, class_id, date, status, notes, recorded_at)
		VALUES 
		('f873752e-5612-4f36-9b51-3cfd81b37991', '55555555-5555-5555-5555-555555555555', '%[1]s-01', 'present', 'Sesión completada', NOW()),
		('f873752e-5612-4f36-9b51-3cfd81b37991', '55555555-5555-5555-5555-555555555555', '%[1]s-08', 'present', 'Sesión completada', NOW()),
		('f873752e-5612-4f36-9b51-3cfd81b37991', '55555555-5555-5555-5555-555555555555', '%[1]s-15', 'late', 'Retraso de 10 min, clase recuperada', NOW()),
		('f873752e-5612-4f36-9b51-3cfd81b37991', '55555555-5555-5555-5555-555555555555', '%[1]s-22', 'absent', 'Inasistencia sin avisar - Facturable', NOW()),
		('f873752e-5612-4f36-9b51-3cfd81b37991', '55555555-5555-5555-5555-555555555555', '%[1]s-26', 'excused', 'Cita médica justificada con volante - Exenta', NOW()),
		('b23f456c-789a-4ef0-1234-567890bcdef0', '66666666-6666-6666-6666-666666666666', '%[1]s-03', 'present', 'Sesión completada', NOW()),
		('b23f456c-789a-4ef0-1234-567890bcdef0', '66666666-6666-6666-6666-666666666666', '%[1]s-10', 'present', 'Sesión completada', NOW()),
		('b23f456c-789a-4ef0-1234-567890bcdef0', '66666666-6666-6666-6666-666666666666', '%[1]s-17', 'present', 'Sesión completada', NOW()),
		('b23f456c-789a-4ef0-1234-567890bcdef0', '66666666-6666-6666-6666-666666666666', '%[1]s-24', 'present', 'Sesión completada', NOW()),
		('d45b678e-901c-4012-3456-789012def012', '55555555-5555-5555-5555-555555555555', '%[1]s-01', 'present', 'Sesión completada', NOW()),
		('d45b678e-901c-4012-3456-789012def012', '55555555-5555-5555-5555-555555555555', '%[1]s-08', 'present', 'Sesión completada', NOW()),
		('d45b678e-901c-4012-3456-789012def012', '55555555-5555-5555-5555-555555555555', '%[1]s-15', 'absent', 'Sin justificar - Facturable', NOW()),
		('d45b678e-901c-4012-3456-789012def012', '55555555-5555-5555-5555-555555555555', '%[1]s-22', 'present', 'Sesión completada', NOW()),
		('85667890-0127-4123-4567-890123890123', '55555555-5555-5555-5555-555555555555', '%[1]s-05', 'present', 'Sesión completada', NOW()),
		('85667890-0127-4123-4567-890123890123', '55555555-5555-5555-5555-555555555555', '%[1]s-12', 'present', 'Sesión completada', NOW()),
		('85667890-0127-4123-4567-890123890123', '55555555-5555-5555-5555-555555555555', '%[1]s-19', 'present', 'Sesión completada', NOW()),
		('96778901-1238-4234-5678-901234901234', '66666666-6666-6666-6666-666666666666', '%[1]s-04', 'present', 'Sesión completada', NOW()),
		('96778901-1238-4234-5678-901234901234', '66666666-6666-6666-6666-666666666666', '%[1]s-18', 'present', 'Sesión completada', NOW())
		ON CONFLICT (student_id, class_id, date) DO NOTHING;
	`, monthPrefix)
	if _, err := tx.Exec(ctx, attendanceSQL); err != nil {
		return fmt.Errorf("failed to seed attendance: %w", err)
	}

	// 7. Seed Invoices (strictly 1 receipt per class -> student, totals matching real current-month sessions)
	invoicesSQL := fmt.Sprintf(`
		INSERT INTO invoices (id, invoice_number, student_id, issue_date, due_date, subtotal_cents, discount_cents, total_cents, status, paid_at, notes, created_at)
		VALUES 
		('00000000-0000-0000-0004-000000000001', '%[1]d-0001', 'f873752e-5612-4f36-9b51-3cfd81b37991', '%[2]s', '%[3]s', %[5]d, 0, %[5]d, 'paid', NOW(), '%[4]s — Matemáticas Avanzadas (Tarifa fija)', NOW()),
		('00000000-0000-0000-0004-000000000002', '%[1]d-0002', 'f873752e-5612-4f36-9b51-3cfd81b37991', '%[2]s', '%[3]s', 14000, 0, 14000, 'paid', NOW(), '%[4]s — Masterclass Individual de Piano (Según asistencia)', NOW()),
		('00000000-0000-0000-0004-000000000003', '%[1]d-0003', 'a12e345b-6789-4def-0123-456789abcdef', '%[2]s', '%[3]s', %[6]d, 0, %[6]d, 'paid', NOW(), '%[4]s — Programación Python & Robótica 101 (Tarifa fija)', NOW()),
		('00000000-0000-0000-0004-000000000004', '%[1]d-0004', 'b23f456c-789a-4ef0-1234-567890bcdef0', '%[2]s', '%[3]s', %[7]d, 0, %[7]d, 'pending', NULL, '%[4]s — Inglés B2 First (Cambridge) (Tarifa fija)', NOW()),
		('00000000-0000-0000-0004-000000000005', '%[1]d-0005', 'b23f456c-789a-4ef0-1234-567890bcdef0', '%[2]s', '%[3]s', 12000, 0, 12000, 'pending', NULL, '%[4]s — Clase Particular de Física y Química (Según asistencia)', NOW()),
		('00000000-0000-0000-0004-000000000006', '%[1]d-0006', 'c34a567d-890b-4f01-2345-678901cdef01', '%[2]s', '%[3]s', %[5]d, 0, %[5]d, 'paid', NOW(), '%[4]s — Matemáticas Avanzadas (Tarifa fija)', NOW()),
		('00000000-0000-0000-0004-000000000007', '%[1]d-0007', 'd45b678e-901c-4012-3456-789012def012', '%[2]s', '%[3]s', 14000, 0, 14000, 'paid', NOW(), '%[4]s — Masterclass Individual de Piano (Según asistencia)', NOW()),
		('00000000-0000-0000-0004-000000000008', '%[1]d-0008', 'e56c789f-012d-4123-4567-890123ef0123', '%[2]s', '%[3]s', %[8]d, 0, %[8]d, 'pending', NULL, '%[4]s — Arte Digital & Ilustración (Tarifa fija)', NOW()),
		('00000000-0000-0000-0004-000000000009', '%[1]d-0009', 'f67d8901-123e-4234-5678-901234f01234', '%[2]s', '%[3]s', %[5]d, 0, %[5]d, 'paid', NOW(), '%[4]s — Matemáticas Avanzadas (Tarifa fija)', NOW()),
		('00000000-0000-0000-0004-000000000010', '%[1]d-0010', '078e9012-234f-4345-6789-012345012345', '%[2]s', '%[3]s', %[6]d, 0, %[6]d, 'pending', NULL, '%[4]s — Programación Python & Robótica 101 (Tarifa fija)', NOW())
		ON CONFLICT (id) DO NOTHING;
	`, year, issueDate, dueDate, monthLabel, mathTotal, pythonTotal, englishTotal, artTotal)
	if _, err := tx.Exec(ctx, invoicesSQL); err != nil {
		return fmt.Errorf("failed to seed invoices: %w", err)
	}

	// 8. Seed Line Items (1 item per invoice, linked by class_id, exact current-month counts)
	invoiceItemsSQL := fmt.Sprintf(`
		INSERT INTO invoice_items (invoice_id, class_id, description, quantity, unit_price_cents, total_cents)
		VALUES 
		('00000000-0000-0000-0004-000000000001', '11111111-1111-1111-1111-111111111111', 'Matemáticas Avanzadas (Selectividad) (Tarifa fija) — Cuota mensual adelantada (%[1]d sesiones)', %[1]d, 2500, %[2]d),
		('00000000-0000-0000-0004-000000000002', '55555555-5555-5555-5555-555555555555', 'Masterclass Individual de Piano (Según asistencia) — 4 sesiones (3 asistidas, 1 no justificada facturada)', 4, 3500, 14000),
		('00000000-0000-0000-0004-000000000003', '22222222-2222-2222-2222-222222222222', 'Programación Python & Robótica 101 (Tarifa fija) — Cuota mensual adelantada (%[3]d sesiones)', %[3]d, 3000, %[4]d),
		('00000000-0000-0000-0004-000000000004', '33333333-3333-3333-3333-333333333333', 'Inglés B2 First (Cambridge) (Tarifa fija) — Cuota mensual adelantada (%[5]d sesiones)', %[5]d, 2000, %[6]d),
		('00000000-0000-0000-0004-000000000005', '66666666-6666-6666-6666-666666666666', 'Clase Particular de Física y Química (Según asistencia) — 4 sesiones (4 asistidas)', 4, 3000, 12000),
		('00000000-0000-0000-0004-000000000006', '11111111-1111-1111-1111-111111111111', 'Matemáticas Avanzadas (Selectividad) (Tarifa fija) — Cuota mensual adelantada (%[1]d sesiones)', %[1]d, 2500, %[2]d),
		('00000000-0000-0000-0004-000000000007', '55555555-5555-5555-5555-555555555555', 'Masterclass Individual de Piano (Según asistencia) — 4 sesiones (3 asistidas, 1 no justificada facturada)', 4, 3500, 14000),
		('00000000-0000-0000-0004-000000000008', '44444444-4444-4444-4444-444444444444', 'Arte Digital & Ilustración (Tarifa fija) — Cuota mensual adelantada (%[7]d sesiones)', %[7]d, 2200, %[8]d),
		('00000000-0000-0000-0004-000000000009', '11111111-1111-1111-1111-111111111111', 'Matemáticas Avanzadas (Selectividad) (Tarifa fija) — Cuota mensual adelantada (%[1]d sesiones)', %[1]d, 2500, %[2]d),
		('00000000-0000-0000-0004-000000000010', '22222222-2222-2222-2222-222222222222', 'Programación Python & Robótica 101 (Tarifa fija) — Cuota mensual adelantada (%[3]d sesiones)', %[3]d, 3000, %[4]d);
	`, mathSessions, mathTotal, pythonSessions, pythonTotal, englishSessions, englishTotal, artSessions, artTotal)
	if _, err := tx.Exec(ctx, invoiceItemsSQL); err != nil {
		return fmt.Errorf("failed to seed invoice items: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("failed to commit seed transaction: %w", err)
	}

	log.Println("[SUCCESS] Development mock dataset populated successfully (classes, schedules, 20 students, enrollments, attendance, invoices, users).")
	return nil
}

