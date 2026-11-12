package models

import "time"

type EnrollmentStatus string

const (
	EnrollmentStatusActive    EnrollmentStatus = "active"
	EnrollmentStatusDropped   EnrollmentStatus = "dropped"
	EnrollmentStatusCompleted EnrollmentStatus = "completed"
)

// Enrollment represents a student-to-class enrollment record matching database/schema.sql
type Enrollment struct {
	ID         string           `json:"id"`
	StudentID  string           `json:"student_id"`
	ClassID    string           `json:"class_id"`
	EnrolledAt time.Time        `json:"enrolled_at"`
	Status     EnrollmentStatus `json:"status"`
}

// CreateEnrollmentInput defines payload to enroll a student in a class
type CreateEnrollmentInput struct {
	StudentID string            `json:"student_id"`
	ClassID   string            `json:"class_id"`
	Status    *EnrollmentStatus `json:"status,omitempty"`
}

// SetStudentClassesInput defines payload to batch assign classes to a student
type SetStudentClassesInput struct {
	ClassIDs []string `json:"class_ids"`
}

// SetClassStudentsInput defines payload to batch assign students to a class
type SetClassStudentsInput struct {
	StudentIDs []string `json:"student_ids"`
}
