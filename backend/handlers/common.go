package handlers

import (
	"encoding/json"
	"net/http"
	"strings"
)

func writeJSON(w http.ResponseWriter, statusCode int, data any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(statusCode)
	_ = json.NewEncoder(w).Encode(data)
}

func writeJSONError(w http.ResponseWriter, statusCode int, message string) {
	writeJSON(w, statusCode, map[string]string{"error": message})
}

func isDBConnError(err error) bool {
	if err == nil {
		return false
	}
	s := strings.ToLower(err.Error())
	return strings.Contains(s, "connection refused") ||
		strings.Contains(s, "failed to connect") ||
		strings.Contains(s, "broken pipe") ||
		strings.Contains(s, "connection reset") ||
		strings.Contains(s, "no such host") ||
		strings.Contains(s, "server closed the connection") ||
		strings.Contains(s, "network is unreachable") ||
		strings.Contains(s, "i/o timeout") ||
		strings.Contains(s, "timeout") ||
		strings.Contains(s, "pool is closed") ||
		strings.Contains(s, "closed pool") ||
		strings.Contains(s, "cannot assign requested address") ||
		strings.Contains(s, "database connection")
}

func writeDBError(w http.ResponseWriter, prefix string, err error) {
	if isDBConnError(err) {
		writeJSONError(w, http.StatusServiceUnavailable, "database connection temporarily unavailable, attempting to reconnect...")
		return
	}
	writeJSONError(w, http.StatusInternalServerError, prefix+": "+err.Error())
}
