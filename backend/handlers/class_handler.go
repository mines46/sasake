package handlers

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"

	"github.com/go-chi/chi/v5"
	"sasake-backend/models"
	"sasake-backend/store"
)

type ClassHandler struct {
	store store.ClassStore
}

func NewClassHandler(store store.ClassStore) *ClassHandler {
	return &ClassHandler{store: store}
}

// RegisterRoutes mounts class REST endpoints onto a chi.Router
func (h *ClassHandler) RegisterRoutes(r chi.Router) {
	r.Get("/", h.ListClasses)
	r.Post("/", h.CreateClass)
	r.Get("/{id}", h.GetClass)
	r.Put("/{id}", h.UpdateClass)
	r.Delete("/{id}", h.DeleteClass)

	// Nested schedule routes
	r.Get("/{id}/schedules", h.GetClassSchedules)
	r.Post("/{id}/schedules", h.AddClassSchedule)
	r.Put("/{id}/schedules", h.ReplaceClassSchedules)
	r.Put("/{id}/schedules/{scheduleId}", h.UpdateClassSchedule)
	r.Delete("/{id}/schedules/{scheduleId}", h.DeleteClassSchedule)
}

// RegisterScheduleRoutes mounts global schedule routes (e.g. /api/schedules)
func (h *ClassHandler) RegisterScheduleRoutes(r chi.Router) {
	r.Get("/", h.ListAllSchedules)
}

func (h *ClassHandler) ListClasses(w http.ResponseWriter, r *http.Request) {
	search := r.URL.Query().Get("search")
	activeParam := r.URL.Query().Get("active")

	var activeOnly *bool
	if activeParam != "" {
		if val, err := strconv.ParseBool(activeParam); err == nil {
			activeOnly = &val
		}
	}

	classes, err := h.store.GetAll(r.Context(), activeOnly, search)
	if err != nil {
		writeDBError(w, "failed to list classes", err)
		return
	}

	if classes == nil {
		classes = []models.Class{}
	}

	writeJSON(w, http.StatusOK, classes)
}

func (h *ClassHandler) GetClass(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	if id == "" {
		writeJSONError(w, http.StatusBadRequest, "class id is required")
		return
	}

	c, err := h.store.GetByID(r.Context(), id)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			writeJSONError(w, http.StatusNotFound, "class not found")
			return
		}
		writeDBError(w, "failed to get class", err)
		return
	}

	writeJSON(w, http.StatusOK, c)
}

func (h *ClassHandler) CreateClass(w http.ResponseWriter, r *http.Request) {
	var input models.CreateClassInput
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		writeJSONError(w, http.StatusBadRequest, "invalid request body: "+err.Error())
		return
	}

	input.Name = strings.TrimSpace(input.Name)
	if input.Name == "" {
		writeJSONError(w, http.StatusBadRequest, "class name is required")
		return
	}

	if input.Capacity < 0 {
		writeJSONError(w, http.StatusBadRequest, "capacity cannot be negative")
		return
	}

	if input.CostPerSessionCents < 0 {
		writeJSONError(w, http.StatusBadRequest, "cost_per_session_cents cannot be negative")
		return
	}

	c, err := h.store.Create(r.Context(), input)
	if err != nil {
		writeDBError(w, "failed to create class", err)
		return
	}

	writeJSON(w, http.StatusCreated, c)
}

func (h *ClassHandler) UpdateClass(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	if id == "" {
		writeJSONError(w, http.StatusBadRequest, "class id is required")
		return
	}

	var input models.UpdateClassInput
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		writeJSONError(w, http.StatusBadRequest, "invalid request body: "+err.Error())
		return
	}

	if input.Name != nil {
		trimmed := strings.TrimSpace(*input.Name)
		if trimmed == "" {
			writeJSONError(w, http.StatusBadRequest, "class name cannot be empty")
			return
		}
		input.Name = &trimmed
	}

	if input.Capacity != nil && *input.Capacity <= 0 {
		writeJSONError(w, http.StatusBadRequest, "capacity must be greater than 0")
		return
	}

	if input.CostPerSessionCents != nil && *input.CostPerSessionCents < 0 {
		writeJSONError(w, http.StatusBadRequest, "cost_per_session_cents cannot be negative")
		return
	}

	c, err := h.store.Update(r.Context(), id, input)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			writeJSONError(w, http.StatusNotFound, "class not found")
			return
		}
		writeDBError(w, "failed to update class", err)
		return
	}

	writeJSON(w, http.StatusOK, c)
}

func (h *ClassHandler) DeleteClass(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	if id == "" {
		writeJSONError(w, http.StatusBadRequest, "class id is required")
		return
	}

	if err := h.store.Delete(r.Context(), id); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			writeJSONError(w, http.StatusNotFound, "class not found")
			return
		}
		writeDBError(w, "failed to delete class", err)
		return
	}

	w.WriteHeader(http.StatusNoContent)
}

func (h *ClassHandler) GetClassSchedules(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	if id == "" {
		writeJSONError(w, http.StatusBadRequest, "class id is required")
		return
	}

	schedules, err := h.store.GetSchedules(r.Context(), id)
	if err != nil {
		writeDBError(w, "failed to get schedules", err)
		return
	}

	if schedules == nil {
		schedules = []models.ClassSchedule{}
	}

	writeJSON(w, http.StatusOK, schedules)
}

func (h *ClassHandler) AddClassSchedule(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	if id == "" {
		writeJSONError(w, http.StatusBadRequest, "class id is required")
		return
	}

	var input models.CreateScheduleInput
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		writeJSONError(w, http.StatusBadRequest, "invalid request body: "+err.Error())
		return
	}

	if input.DayOfWeek < 1 || input.DayOfWeek > 7 {
		writeJSONError(w, http.StatusBadRequest, "day_of_week must be between 1 and 7")
		return
	}

	input.StartTime = strings.TrimSpace(input.StartTime)
	input.EndTime = strings.TrimSpace(input.EndTime)
	if input.StartTime == "" || input.EndTime == "" {
		writeJSONError(w, http.StatusBadRequest, "start_time and end_time are required")
		return
	}

	schedule, err := h.store.AddSchedule(r.Context(), id, input)
	if err != nil {
		writeDBError(w, "failed to add schedule", err)
		return
	}

	writeJSON(w, http.StatusCreated, schedule)
}

func (h *ClassHandler) ListAllSchedules(w http.ResponseWriter, r *http.Request) {
	schedules, err := h.store.GetAllSchedules(r.Context())
	if err != nil {
		writeDBError(w, "failed to list schedules", err)
		return
	}
	if schedules == nil {
		schedules = []models.ClassSchedule{}
	}
	writeJSON(w, http.StatusOK, schedules)
}

func (h *ClassHandler) UpdateClassSchedule(w http.ResponseWriter, r *http.Request) {
	scheduleId := chi.URLParam(r, "scheduleId")
	if scheduleId == "" {
		writeJSONError(w, http.StatusBadRequest, "schedule id is required")
		return
	}

	var input models.CreateScheduleInput
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		writeJSONError(w, http.StatusBadRequest, "invalid request body: "+err.Error())
		return
	}

	if input.DayOfWeek < 1 || input.DayOfWeek > 7 {
		writeJSONError(w, http.StatusBadRequest, "day_of_week must be between 1 and 7")
		return
	}

	input.StartTime = strings.TrimSpace(input.StartTime)
	input.EndTime = strings.TrimSpace(input.EndTime)
	if input.StartTime == "" || input.EndTime == "" {
		writeJSONError(w, http.StatusBadRequest, "start_time and end_time are required")
		return
	}

	updated, err := h.store.UpdateSchedule(r.Context(), scheduleId, input)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			writeJSONError(w, http.StatusNotFound, "schedule not found")
			return
		}
		writeDBError(w, "failed to update schedule", err)
		return
	}

	writeJSON(w, http.StatusOK, updated)
}

func (h *ClassHandler) ReplaceClassSchedules(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	if id == "" {
		writeJSONError(w, http.StatusBadRequest, "class id is required")
		return
	}

	var input models.ReplaceSchedulesInput
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		writeJSONError(w, http.StatusBadRequest, "invalid request body: "+err.Error())
		return
	}

	for i := range input.Schedules {
		if input.Schedules[i].DayOfWeek < 1 || input.Schedules[i].DayOfWeek > 7 {
			writeJSONError(w, http.StatusBadRequest, "day_of_week must be between 1 and 7")
			return
		}
		input.Schedules[i].StartTime = strings.TrimSpace(input.Schedules[i].StartTime)
		input.Schedules[i].EndTime = strings.TrimSpace(input.Schedules[i].EndTime)
		if input.Schedules[i].StartTime == "" || input.Schedules[i].EndTime == "" {
			writeJSONError(w, http.StatusBadRequest, "start_time and end_time are required for each schedule slot")
			return
		}
	}

	saved, err := h.store.ReplaceSchedules(r.Context(), id, input.Schedules)
	if err != nil {
		writeDBError(w, "failed to replace class schedules", err)
		return
	}
	if saved == nil {
		saved = []models.ClassSchedule{}
	}

	writeJSON(w, http.StatusOK, saved)
}

func (h *ClassHandler) DeleteClassSchedule(w http.ResponseWriter, r *http.Request) {
	scheduleId := chi.URLParam(r, "scheduleId")
	if scheduleId == "" {
		writeJSONError(w, http.StatusBadRequest, "schedule id is required")
		return
	}

	if err := h.store.DeleteSchedule(r.Context(), scheduleId); err != nil {
		if errors.Is(err, store.ErrNotFound) {
			writeJSONError(w, http.StatusNotFound, "schedule not found")
			return
		}
		writeDBError(w, "failed to delete schedule", err)
		return
	}

	w.WriteHeader(http.StatusNoContent)
}
