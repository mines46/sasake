import axios from 'axios';
import type { Enrollment } from '../types';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 5000,
});

export const enrollmentApi = {
  async getAll(studentId?: string, classId?: string, status?: string): Promise<Enrollment[]> {
    const params = new URLSearchParams();
    if (studentId) params.append('student_id', studentId);
    if (classId) params.append('class_id', classId);
    if (status && status !== 'all') params.append('status', status);

    const res = await api.get<Enrollment[]>(`/enrollments?${params.toString()}`);
    return res.data;
  },

  async enroll(studentId: string, classId: string, status: string = 'active'): Promise<Enrollment> {
    const res = await api.post<Enrollment>('/enrollments', {
      student_id: studentId,
      class_id: classId,
      status,
    });
    return res.data;
  },

  async unenroll(studentId: string, classId: string): Promise<void> {
    await api.delete(`/enrollments?student_id=${encodeURIComponent(studentId)}&class_id=${encodeURIComponent(classId)}`);
  },

  async delete(id: string): Promise<void> {
    await api.delete(`/enrollments/${id}`);
  },

  async setStudentClasses(studentId: string, classIds: string[]): Promise<Enrollment[]> {
    const res = await api.post<Enrollment[]>(`/students/${studentId}/classes`, {
      class_ids: classIds,
    });
    return res.data;
  },

  async setClassStudents(classId: string, studentIds: string[]): Promise<Enrollment[]> {
    const res = await api.post<Enrollment[]>(`/classes/${classId}/students`, {
      student_ids: studentIds,
    });
    return res.data;
  },
};
