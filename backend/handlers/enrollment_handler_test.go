package handlers

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/go-chi/chi/v5"
	"sasake-backend/models"
	"sasake-backend/store"
)

type mockEnrollmentStore struct {
	enrollments map[string]models.Enrollment
}

func newMockEnrollmentStore() *mockEnrollmentStore {
	return &mockEnrollmentStore{
		enrollments: make(map[string]models.Enrollment),
	}
}

func (m *mockEnrollmentStore) GetAll(ctx context.Context, studentID, classID, status string) ([]models.Enrollment, error) {
	var list []models.Enrollment
	for _, e := range m.enrollments {
		if studentID != "" && e.StudentID != studentID {
			continue
		}
		if classID != "" && e.ClassID != classID {
			continue
		}
		if status != "" && status != "all" && string(e.Status) != status {
			continue
		}
		list = append(list, e)
	}
	return list, nil
}

func (m *mockEnrollmentStore) GetByID(ctx context.Context, id string) (*models.Enrollment, error) {
	e, ok := m.enrollments[id]
	if !ok {
		return nil, store.ErrNotFound
	}
	return &e, nil
}

func (m *mockEnrollmentStore) Enroll(ctx context.Context, input models.CreateEnrollmentInput) (*models.Enrollment, error) {
	st := models.EnrollmentStatusActive
	if input.Status != nil && *input.Status != "" {
		st = *input.Status
	}
	key := input.StudentID + ":" + input.ClassID
	en := models.Enrollment{
		ID:         "enr-" + key,
		StudentID:  input.StudentID,
		ClassID:    input.ClassID,
		EnrolledAt: time.Now(),
		Status:     st,
	}
	m.enrollments[key] = en
	return &en, nil
}

func (m *mockEnrollmentStore) Unenroll(ctx context.Context, studentID, classID string) error {
	key := studentID + ":" + classID
	if _, ok := m.enrollments[key]; !ok {
		return store.ErrNotFound
	}
	delete(m.enrollments, key)
	return nil
}

func (m *mockEnrollmentStore) Delete(ctx context.Context, id string) error {
	for k, v := range m.enrollments {
		if v.ID == id {
			delete(m.enrollments, k)
			return nil
		}
	}
	return store.ErrNotFound
}

func (m *mockEnrollmentStore) SetStudentClasses(ctx context.Context, studentID string, classIDs []string) ([]models.Enrollment, error) {
	for k, v := range m.enrollments {
		if v.StudentID == studentID {
			delete(m.enrollments, k)
		}
	}
	var res []models.Enrollment
	for _, cid := range classIDs {
		key := studentID + ":" + cid
		en := models.Enrollment{
			ID:         "enr-" + key,
			StudentID:  studentID,
			ClassID:    cid,
			EnrolledAt: time.Now(),
			Status:     models.EnrollmentStatusActive,
		}
		m.enrollments[key] = en
		res = append(res, en)
	}
	return res, nil
}

func (m *mockEnrollmentStore) SetClassStudents(ctx context.Context, classID string, studentIDs []string) ([]models.Enrollment, error) {
	for k, v := range m.enrollments {
		if v.ClassID == classID {
			delete(m.enrollments, k)
		}
	}
	var res []models.Enrollment
	for _, sid := range studentIDs {
		key := sid + ":" + classID
		en := models.Enrollment{
			ID:         "enr-" + key,
			StudentID:  sid,
			ClassID:    classID,
			EnrolledAt: time.Now(),
			Status:     models.EnrollmentStatusActive,
		}
		m.enrollments[key] = en
		res = append(res, en)
	}
	return res, nil
}

func setupEnrollmentTestRouter(st *mockEnrollmentStore) *chi.Mux {
	r := chi.NewRouter()
	handler := NewEnrollmentHandler(st)
	r.Route("/api/enrollments", func(sub chi.Router) {
		handler.RegisterRoutes(sub)
	})
	r.Route("/api/students", func(sub chi.Router) {
		handler.RegisterStudentSubroutes(sub)
	})
	r.Route("/api/classes", func(sub chi.Router) {
		handler.RegisterClassSubroutes(sub)
	})
	return r
}

func TestEnrollAndList(t *testing.T) {
	st := newMockEnrollmentStore()
	r := setupEnrollmentTestRouter(st)

	payload := models.CreateEnrollmentInput{
		StudentID: "std-1",
		ClassID:   "cls-1",
	}
	body, _ := json.Marshal(payload)
	req := httptest.NewRequest(http.MethodPost, "/api/enrollments", bytes.NewBuffer(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusCreated {
		t.Fatalf("expected status 201, got %d", w.Code)
	}

	// List
	listReq := httptest.NewRequest(http.MethodGet, "/api/enrollments?student_id=std-1", nil)
	listW := httptest.NewRecorder()
	r.ServeHTTP(listW, listReq)

	if listW.Code != http.StatusOK {
		t.Fatalf("expected status 200, got %d", listW.Code)
	}

	var enrollments []models.Enrollment
	if err := json.NewDecoder(listW.Body).Decode(&enrollments); err != nil {
		t.Fatalf("failed to decode response: %v", err)
	}
	if len(enrollments) != 1 {
		t.Fatalf("expected 1 enrollment, got %d", len(enrollments))
	}
	if enrollments[0].ClassID != "cls-1" {
		t.Errorf("expected class_id 'cls-1', got %s", enrollments[0].ClassID)
	}
}

func TestSetStudentClasses(t *testing.T) {
	st := newMockEnrollmentStore()
	r := setupEnrollmentTestRouter(st)

	payload := models.SetStudentClassesInput{
		ClassIDs: []string{"cls-1", "cls-2", "cls-3"},
	}
	body, _ := json.Marshal(payload)
	req := httptest.NewRequest(http.MethodPost, "/api/students/std-1/classes", bytes.NewBuffer(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("expected status 200, got %d", w.Code)
	}

	var enrollments []models.Enrollment
	if err := json.NewDecoder(w.Body).Decode(&enrollments); err != nil {
		t.Fatalf("failed to decode response: %v", err)
	}
	if len(enrollments) != 3 {
		t.Fatalf("expected 3 enrollments, got %d", len(enrollments))
	}
}

func TestUnenrollStudent(t *testing.T) {
	st := newMockEnrollmentStore()
	r := setupEnrollmentTestRouter(st)

	_, _ = st.Enroll(context.Background(), models.CreateEnrollmentInput{
		StudentID: "std-1",
		ClassID:   "cls-1",
	})

	req := httptest.NewRequest(http.MethodDelete, "/api/enrollments?student_id=std-1&class_id=cls-1", nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusNoContent {
		t.Fatalf("expected status 204, got %d", w.Code)
	}
}
