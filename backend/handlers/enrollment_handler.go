package handlers

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5"
	"sasake-backend/models"
	"sasake-backend/store"
)

type EnrollmentHandler struct {
	store store.EnrollmentStore
}

func NewEnrollmentHandler(store store.EnrollmentStore) *EnrollmentHandler {
	return &EnrollmentHandler{store: store}
}

// RegisterRoutes mounts enrollment endpoints onto a chi.Router
func (h *EnrollmentHandler) RegisterRoutes(r chi.Router) {
	r.Get("/", h.ListEnrollments)
	r.Post("/", h.EnrollStudent)
	r.Delete("/{id}", h.DeleteEnrollment)
	r.Delete("/", h.UnenrollStudent)
}

// RegisterStudentSubroutes attaches /{id}/classes endpoints to students router
func (h *EnrollmentHandler) RegisterStudentSubroutes(r chi.Router) {
	r.Get("/{id}/classes", h.GetStudentClasses)
	r.Post("/{id}/classes", h.SetStudentClasses)
}

// RegisterClassSubroutes attaches /{id}/students endpoints to classes router
func (h *EnrollmentHandler) RegisterClassSubroutes(r chi.Router) {
	r.Get("/{id}/students", h.GetClassStudents)
	r.Post("/{id}/students", h.SetClassStudents)
}

func (h *EnrollmentHandler) ListEnrollments(w http.ResponseWriter, r *http.Request) {
	studentID := strings.TrimSpace(r.URL.Query().Get("student_id"))
	classID := strings.TrimSpace(r.URL.Query().Get("class_id"))
	status := strings.TrimSpace(r.URL.Query().Get("status"))

	enrollments, err := h.store.GetAll(r.Context(), studentID, classID, status)
	if err != nil {
		writeJSONError(w, http.StatusInternalServerError, "failed to list enrollments: "+err.Error())
		return
	}

	if enrollments == nil {
		enrollments = []models.Enrollment{}
	}

	writeJSON(w, http.StatusOK, enrollments)
}

func (h *EnrollmentHandler) EnrollStudent(w http.ResponseWriter, r *http.Request) {
	var input models.CreateEnrollmentInput
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		writeJSONError(w, http.StatusBadRequest, "invalid request body: "+err.Error())
		return
	}

	input.StudentID = strings.TrimSpace(input.StudentID)
	input.ClassID = strings.TrimSpace(input.ClassID)

	if input.StudentID == "" || input.ClassID == "" {
		writeJSONError(w, http.StatusBadRequest, "student_id and class_id are required")
		return
	}

	enrollment, err := h.store.Enroll(r.Context(), input)
	if err != nil {
		writeJSONError(w, http.StatusInternalServerError, "failed to enroll student: "+err.Error())
		return
	}

	writeJSON(w, http.StatusCreated, enrollment)
}

func (h *EnrollmentHandler) DeleteEnrollment(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	if id == "" {
		writeJSONError(w, http.StatusBadRequest, "enrollment id is required")
		return
	}

	if err := h.store.Delete(r.Context(), id); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			writeJSONError(w, http.StatusNotFound, "enrollment not found")
			return
		}
		writeJSONError(w, http.StatusInternalServerError, "failed to delete enrollment: "+err.Error())
		return
	}

	w.WriteHeader(http.StatusNoContent)
}

func (h *EnrollmentHandler) UnenrollStudent(w http.ResponseWriter, r *http.Request) {
	studentID := strings.TrimSpace(r.URL.Query().Get("student_id"))
	classID := strings.TrimSpace(r.URL.Query().Get("class_id"))

	if studentID == "" || classID == "" {
		writeJSONError(w, http.StatusBadRequest, "student_id and class_id query parameters are required")
		return
	}

	if err := h.store.Unenroll(r.Context(), studentID, classID); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			writeJSONError(w, http.StatusNotFound, "enrollment not found")
			return
		}
		writeJSONError(w, http.StatusInternalServerError, "failed to unenroll student: "+err.Error())
		return
	}

	w.WriteHeader(http.StatusNoContent)
}

func (h *EnrollmentHandler) GetStudentClasses(w http.ResponseWriter, r *http.Request) {
	studentID := chi.URLParam(r, "id")
	if studentID == "" {
		writeJSONError(w, http.StatusBadRequest, "student id is required")
		return
	}

	enrollments, err := h.store.GetAll(r.Context(), studentID, "", "active")
	if err != nil {
		writeJSONError(w, http.StatusInternalServerError, "failed to get student enrollments: "+err.Error())
		return
	}

	if enrollments == nil {
		enrollments = []models.Enrollment{}
	}

	writeJSON(w, http.StatusOK, enrollments)
}

func (h *EnrollmentHandler) SetStudentClasses(w http.ResponseWriter, r *http.Request) {
	studentID := chi.URLParam(r, "id")
	if studentID == "" {
		writeJSONError(w, http.StatusBadRequest, "student id is required")
		return
	}

	var input models.SetStudentClassesInput
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		writeJSONError(w, http.StatusBadRequest, "invalid request body: "+err.Error())
		return
	}

	enrollments, err := h.store.SetStudentClasses(r.Context(), studentID, input.ClassIDs)
	if err != nil {
		writeJSONError(w, http.StatusInternalServerError, "failed to update student classes: "+err.Error())
		return
	}

	if enrollments == nil {
		enrollments = []models.Enrollment{}
	}

	writeJSON(w, http.StatusOK, enrollments)
}

func (h *EnrollmentHandler) GetClassStudents(w http.ResponseWriter, r *http.Request) {
	classID := chi.URLParam(r, "id")
	if classID == "" {
		writeJSONError(w, http.StatusBadRequest, "class id is required")
		return
	}

	enrollments, err := h.store.GetAll(r.Context(), "", classID, "active")
	if err != nil {
		writeJSONError(w, http.StatusInternalServerError, "failed to get class enrollments: "+err.Error())
		return
	}

	if enrollments == nil {
		enrollments = []models.Enrollment{}
	}

	writeJSON(w, http.StatusOK, enrollments)
}

func (h *EnrollmentHandler) SetClassStudents(w http.ResponseWriter, r *http.Request) {
	classID := chi.URLParam(r, "id")
	if classID == "" {
		writeJSONError(w, http.StatusBadRequest, "class id is required")
		return
	}

	var input models.SetClassStudentsInput
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		writeJSONError(w, http.StatusBadRequest, "invalid request body: "+err.Error())
		return
	}

	enrollments, err := h.store.SetClassStudents(r.Context(), classID, input.StudentIDs)
	if err != nil {
		writeJSONError(w, http.StatusInternalServerError, "failed to update class students: "+err.Error())
		return
	}

	if enrollments == nil {
		enrollments = []models.Enrollment{}
	}

	writeJSON(w, http.StatusOK, enrollments)
}
