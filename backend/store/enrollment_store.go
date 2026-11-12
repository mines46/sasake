package store

import (
	"context"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5/pgxpool"
	"sasake-backend/models"
)

type EnrollmentStore interface {
	GetAll(ctx context.Context, studentID, classID, status string) ([]models.Enrollment, error)
	GetByID(ctx context.Context, id string) (*models.Enrollment, error)
	Enroll(ctx context.Context, input models.CreateEnrollmentInput) (*models.Enrollment, error)
	Unenroll(ctx context.Context, studentID, classID string) error
	Delete(ctx context.Context, id string) error
	SetStudentClasses(ctx context.Context, studentID string, classIDs []string) ([]models.Enrollment, error)
	SetClassStudents(ctx context.Context, classID string, studentIDs []string) ([]models.Enrollment, error)
}

type PostgresEnrollmentStore struct {
	pool *pgxpool.Pool
}

func NewEnrollmentStore(pool *pgxpool.Pool) *PostgresEnrollmentStore {
	return &PostgresEnrollmentStore{pool: pool}
}

func (s *PostgresEnrollmentStore) GetAll(ctx context.Context, studentID, classID, status string) ([]models.Enrollment, error) {
	query := `
		SELECT id, student_id, class_id, enrolled_at, status
		FROM enrollments
		WHERE 1=1
	`
	var args []any
	argIdx := 1

	if studentID != "" {
		query += fmt.Sprintf(" AND student_id = $%d", argIdx)
		args = append(args, studentID)
		argIdx++
	}

	if classID != "" {
		query += fmt.Sprintf(" AND class_id = $%d", argIdx)
		args = append(args, classID)
		argIdx++
	}

	if status != "" && status != "all" {
		query += fmt.Sprintf(" AND status = $%d", argIdx)
		args = append(args, status)
		argIdx++
	}

	query += " ORDER BY enrolled_at DESC"

	rows, err := s.pool.Query(ctx, query, args...)
	if err != nil {
		return nil, fmt.Errorf("failed to query enrollments: %w", err)
	}
	defer rows.Close()

	var list []models.Enrollment
	for rows.Next() {
		var e models.Enrollment
		if err := rows.Scan(&e.ID, &e.StudentID, &e.ClassID, &e.EnrolledAt, &e.Status); err != nil {
			return nil, fmt.Errorf("failed to scan enrollment: %w", err)
		}
		list = append(list, e)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("rows iteration error: %w", err)
	}

	return list, nil
}

func (s *PostgresEnrollmentStore) GetByID(ctx context.Context, id string) (*models.Enrollment, error) {
	query := `
		SELECT id, student_id, class_id, enrolled_at, status
		FROM enrollments
		WHERE id = $1
	`
	var e models.Enrollment
	err := s.pool.QueryRow(ctx, query, id).
		Scan(&e.ID, &e.StudentID, &e.ClassID, &e.EnrolledAt, &e.Status)
	if err != nil {
		return nil, ErrNotFound
	}
	return &e, nil
}

func (s *PostgresEnrollmentStore) Enroll(ctx context.Context, input models.CreateEnrollmentInput) (*models.Enrollment, error) {
	status := models.EnrollmentStatusActive
	if input.Status != nil && *input.Status != "" {
		status = *input.Status
	}

	query := `
		INSERT INTO enrollments (id, student_id, class_id, enrolled_at, status)
		VALUES (uuid_generate_v4(), $1, $2, NOW(), $3)
		ON CONFLICT (student_id, class_id) DO UPDATE SET
			status = EXCLUDED.status,
			enrolled_at = NOW()
		RETURNING id, student_id, class_id, enrolled_at, status
	`
	var e models.Enrollment
	err := s.pool.QueryRow(ctx, query, input.StudentID, input.ClassID, status).
		Scan(&e.ID, &e.StudentID, &e.ClassID, &e.EnrolledAt, &e.Status)
	if err != nil {
		return nil, fmt.Errorf("failed to enroll student in class: %w", err)
	}
	return &e, nil
}

func (s *PostgresEnrollmentStore) Unenroll(ctx context.Context, studentID, classID string) error {
	query := `DELETE FROM enrollments WHERE student_id = $1 AND class_id = $2`
	res, err := s.pool.Exec(ctx, query, studentID, classID)
	if err != nil {
		return fmt.Errorf("failed to unenroll student: %w", err)
	}
	if res.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

func (s *PostgresEnrollmentStore) Delete(ctx context.Context, id string) error {
	query := `DELETE FROM enrollments WHERE id = $1`
	res, err := s.pool.Exec(ctx, query, id)
	if err != nil {
		return fmt.Errorf("failed to delete enrollment: %w", err)
	}
	if res.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

func (s *PostgresEnrollmentStore) SetStudentClasses(ctx context.Context, studentID string, classIDs []string) ([]models.Enrollment, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("failed to begin transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	if len(classIDs) == 0 {
		_, err = tx.Exec(ctx, `DELETE FROM enrollments WHERE student_id = $1`, studentID)
		if err != nil {
			return nil, fmt.Errorf("failed to clear student enrollments: %w", err)
		}
	} else {
		_, err = tx.Exec(ctx, `DELETE FROM enrollments WHERE student_id = $1 AND NOT (class_id = ANY($2))`, studentID, classIDs)
		if err != nil {
			return nil, fmt.Errorf("failed to prune removed enrollments: %w", err)
		}
		for _, cid := range classIDs {
			if strings.TrimSpace(cid) == "" {
				continue
			}
			_, err = tx.Exec(ctx, `
				INSERT INTO enrollments (id, student_id, class_id, enrolled_at, status)
				VALUES (uuid_generate_v4(), $1, $2, NOW(), 'active')
				ON CONFLICT (student_id, class_id) DO UPDATE SET status = 'active'
			`, studentID, strings.TrimSpace(cid))
			if err != nil {
				return nil, fmt.Errorf("failed to upsert enrollment for class %s: %w", cid, err)
			}
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("failed to commit transaction: %w", err)
	}

	return s.GetAll(ctx, studentID, "", "active")
}

func (s *PostgresEnrollmentStore) SetClassStudents(ctx context.Context, classID string, studentIDs []string) ([]models.Enrollment, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("failed to begin transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	if len(studentIDs) == 0 {
		_, err = tx.Exec(ctx, `DELETE FROM enrollments WHERE class_id = $1`, classID)
		if err != nil {
			return nil, fmt.Errorf("failed to clear class enrollments: %w", err)
		}
	} else {
		_, err = tx.Exec(ctx, `DELETE FROM enrollments WHERE class_id = $1 AND NOT (student_id = ANY($2))`, classID, studentIDs)
		if err != nil {
			return nil, fmt.Errorf("failed to prune class enrollments: %w", err)
		}
		for _, sid := range studentIDs {
			if strings.TrimSpace(sid) == "" {
				continue
			}
			_, err = tx.Exec(ctx, `
				INSERT INTO enrollments (id, student_id, class_id, enrolled_at, status)
				VALUES (uuid_generate_v4(), $1, $2, NOW(), 'active')
				ON CONFLICT (student_id, class_id) DO UPDATE SET status = 'active'
			`, strings.TrimSpace(sid), classID)
			if err != nil {
				return nil, fmt.Errorf("failed to upsert enrollment for student %s: %w", sid, err)
			}
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("failed to commit transaction: %w", err)
	}

	return s.GetAll(ctx, "", classID, "active")
}
