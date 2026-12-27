import React, { useState, useMemo } from 'react';
import {
  Calendar,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
  Users,
  CheckCircle2,
  Edit3,
  Trash2,
  X,
  AlertTriangle,
  Eye,
  Sparkles,
} from 'lucide-react';
import type { ClassItem, ClassSchedule, Enrollment, Student } from '../types';
import { formatDateSpanish, getLocalDateString } from '../utils/formatters';
import { AttendanceModal } from '../components/AttendanceModal';

const START_HOUR = 8;
const END_HOUR = 21;
const HOUR_HEIGHT_PX = 58;
const HOURS = Array.from({ length: END_HOUR - START_HOUR + 1 }, (_, i) => START_HOUR + i);

const DAYS_META = [
  { iso: 1, short: 'Lun', full: 'Lunes' },
  { iso: 2, short: 'Mar', full: 'Martes' },
  { iso: 3, short: 'Mié', full: 'Miércoles' },
  { iso: 4, short: 'Jue', full: 'Jueves' },
  { iso: 5, short: 'Vie', full: 'Viernes' },
  { iso: 6, short: 'Sáb', full: 'Sábado' },
  { iso: 7, short: 'Dom', full: 'Domingo' },
];

const SHORT_MONTHS = [
  'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun',
  'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic',
];

function getMondayOfWeek(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay(); // 0=Sun..6=Sat
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

function addDays(date: Date, days: number): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() + days);
  return d;
}

function parseTimeToMinutes(timeStr: string): number {
  const parts = (timeStr || '09:00').split(':');
  const h = parseInt(parts[0] || '9', 10);
  const m = parseInt(parts[1] || '0', 10);
  return h * 60 + m;
}

function formatShortTime(timeStr: string): string {
  const parts = (timeStr || '09:00').split(':');
  return `${(parts[0] || '09').padStart(2, '0')}:${(parts[1] || '00').padStart(2, '0')}`;
}

function toApiTime(timeStr: string): string {
  const parts = timeStr.split(':');
  if (parts.length === 2) return `${parts[0].padStart(2, '0')}:${parts[1].padStart(2, '0')}:00`;
  return timeStr;
}

interface EnrichedSlot {
  schedule: ClassSchedule;
  classItem: ClassItem;
  dateStr: string;
  startMin: number;
  endMin: number;
  enrolledCount: number;
  isWithinDates: boolean;
  hasOverlap: boolean;
  colIndex: number;
  colTotal: number;
}

interface SchedulePageProps {
  classes: ClassItem[];
  schedules: ClassSchedule[];
  students: Student[];
  enrollments: Enrollment[];
  onAddSchedule: (classId: string, schedule: Omit<ClassSchedule, 'id' | 'class_id'>) => Promise<void>;
  onUpdateSchedule: (
    classId: string,
    scheduleId: string,
    schedule: Omit<ClassSchedule, 'id' | 'class_id'>
  ) => Promise<void>;
  onDeleteSchedule: (classId: string, scheduleId: string) => Promise<void>;
}

export const SchedulePage: React.FC<SchedulePageProps> = ({
  classes,
  schedules,
  students,
  enrollments,
  onAddSchedule,
  onUpdateSchedule,
  onDeleteSchedule,
}) => {
  const [weekMonday, setWeekMonday] = useState<Date>(() => getMondayOfWeek(new Date()));
  const [showSunday, setShowSunday] = useState(false);
  const [showAllOutsideDates, setShowAllOutsideDates] = useState(false);
  const [modalityFilter, setModalityFilter] = useState<'all' | 'group' | 'individual'>('all');

  // Selected slot detail modal
  const [selectedSlot, setSelectedSlot] = useState<EnrichedSlot | null>(null);

  // Add / Edit slot modal
  const [isSlotModalOpen, setIsSlotModalOpen] = useState(false);
  const [editingSlot, setEditingSlot] = useState<ClassSchedule | null>(null);
  const [formClassId, setFormClassId] = useState('');
  const [formDayOfWeek, setFormDayOfWeek] = useState(1);
  const [formStartTime, setFormStartTime] = useState('09:00');
  const [formEndTime, setFormEndTime] = useState('10:30');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSavingSlot, setIsSavingSlot] = useState(false);

  // Attendance modal triggered directly from a slot
  const [attendanceTarget, setAttendanceTarget] = useState<{
    classItem: ClassItem;
    date: string;
  } | null>(null);

  const visibleDays = useMemo(() => {
    const list = showSunday ? DAYS_META : DAYS_META.slice(0, 6);
    return list.map((d, idx) => {
      const dateObj = addDays(weekMonday, idx);
      return {
        ...d,
        dateObj,
        dateStr: getLocalDateString(dateObj),
      };
    });
  }, [weekMonday, showSunday]);

  const todayStr = getLocalDateString();

  const weekRangeLabel = useMemo(() => {
    const first = visibleDays[0].dateObj;
    const last = visibleDays[visibleDays.length - 1].dateObj;
    const sameMonth = first.getMonth() === last.getMonth() && first.getFullYear() === last.getFullYear();
    if (sameMonth) {
      return `${first.getDate()} – ${last.getDate()} ${SHORT_MONTHS[last.getMonth()]} ${last.getFullYear()}`;
    }
    return `${first.getDate()} ${SHORT_MONTHS[first.getMonth()]} – ${last.getDate()} ${SHORT_MONTHS[last.getMonth()]} ${last.getFullYear()}`;
  }, [visibleDays]);

  const classMap = useMemo(() => {
    const map = new Map<string, ClassItem>();
    classes.forEach((c) => map.set(c.id, c));
    return map;
  }, [classes]);

  const enrollmentCountByClass = useMemo(() => {
    const counts = new Map<string, number>();
    enrollments.forEach((e) => {
      if (e.status === 'active') {
        counts.set(e.class_id, (counts.get(e.class_id) || 0) + 1);
      }
    });
    return counts;
  }, [enrollments]);

  // Build day-indexed enriched slots with overlap layout
  const slotsByDay = useMemo(() => {
    const map = new Map<number, EnrichedSlot[]>();

    visibleDays.forEach((day) => {
      const daySlots: EnrichedSlot[] = [];

      schedules.forEach((sch) => {
        if (sch.day_of_week !== day.iso) return;
        const cls = classMap.get(sch.class_id);
        if (!cls || !cls.is_active) return;

        if (modalityFilter !== 'all' && (cls.class_type || 'group') !== modalityFilter) {
          return;
        }

        const withinStart = !cls.start_date || day.dateStr >= cls.start_date;
        const withinEnd = !cls.end_date || day.dateStr <= cls.end_date;
        const isWithinDates = withinStart && withinEnd;

        if (!isWithinDates && !showAllOutsideDates) {
          return;
        }

        daySlots.push({
          schedule: sch,
          classItem: cls,
          dateStr: day.dateStr,
          startMin: parseTimeToMinutes(sch.start_time),
          endMin: parseTimeToMinutes(sch.end_time),
          enrolledCount: enrollmentCountByClass.get(cls.id) || 0,
          isWithinDates,
          hasOverlap: false,
          colIndex: 0,
          colTotal: 1,
        });
      });

      // Sort by start time, then end time
      daySlots.sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);

      // Assign side-by-side columns for overlapping groups
      let i = 0;
      while (i < daySlots.length) {
        const cluster: EnrichedSlot[] = [daySlots[i]];
        let clusterEnd = daySlots[i].endMin;
        let j = i + 1;
        while (j < daySlots.length && daySlots[j].startMin < clusterEnd) {
          cluster.push(daySlots[j]);
          clusterEnd = Math.max(clusterEnd, daySlots[j].endMin);
          j++;
        }

        if (cluster.length > 1) {
          const colEndTimes: number[] = [];
          cluster.forEach((slot) => {
            slot.hasOverlap = true;
            let assigned = colEndTimes.findIndex((endT) => endT <= slot.startMin);
            if (assigned === -1) {
              assigned = colEndTimes.length;
              colEndTimes.push(slot.endMin);
            } else {
              colEndTimes[assigned] = slot.endMin;
            }
            slot.colIndex = assigned;
          });
          const totalCols = colEndTimes.length;
          cluster.forEach((slot) => {
            slot.colTotal = totalCols;
          });
        }

        i = j;
      }

      map.set(day.iso, daySlots);
    });

    return map;
  }, [visibleDays, schedules, classMap, modalityFilter, showAllOutsideDates, enrollmentCountByClass]);

  const totalVisibleSlots = useMemo(() => {
    let total = 0;
    slotsByDay.forEach((arr) => {
      total += arr.length;
    });
    return total;
  }, [slotsByDay]);

  const totalOverlaps = useMemo(() => {
    let count = 0;
    slotsByDay.forEach((arr) => {
      arr.forEach((s) => {
        if (s.hasOverlap) count++;
      });
    });
    return count;
  }, [slotsByDay]);

  // Modal helpers
  const openAddModal = (prefillDay = 1, prefillHour = 9) => {
    setEditingSlot(null);
    setFormClassId(classes.find((c) => c.is_active)?.id || classes[0]?.id || '');
    setFormDayOfWeek(prefillDay);
    const startH = Math.min(Math.max(prefillHour, START_HOUR), END_HOUR - 1);
    setFormStartTime(`${String(startH).padStart(2, '0')}:00`);
    setFormEndTime(`${String(startH + 1).padStart(2, '0')}:00`);
    setFormError(null);
    setIsSlotModalOpen(true);
  };

  const openEditModal = (slot: ClassSchedule) => {
    setSelectedSlot(null);
    setEditingSlot(slot);
    setFormClassId(slot.class_id);
    setFormDayOfWeek(slot.day_of_week);
    setFormStartTime(formatShortTime(slot.start_time));
    setFormEndTime(formatShortTime(slot.end_time));
    setFormError(null);
    setIsSlotModalOpen(true);
  };

  // Detect overlap with existing schedules for warning banner inside modal
  const modalOverlappingClasses = useMemo(() => {
    if (!isSlotModalOpen || !formStartTime || !formEndTime || formEndTime <= formStartTime) {
      return [];
    }
    const sMin = parseTimeToMinutes(formStartTime);
    const eMin = parseTimeToMinutes(formEndTime);
    return schedules
      .filter((sch) => {
        if (editingSlot && sch.id === editingSlot.id) return false;
        if (sch.day_of_week !== formDayOfWeek) return false;
        const otherStart = parseTimeToMinutes(sch.start_time);
        const otherEnd = parseTimeToMinutes(sch.end_time);
        return sMin < otherEnd && eMin > otherStart;
      })
      .map((sch) => ({
        schedule: sch,
        className: classMap.get(sch.class_id)?.name || 'Clase',
      }));
  }, [isSlotModalOpen, formDayOfWeek, formStartTime, formEndTime, schedules, editingSlot, classMap]);

  const handleSaveSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!formClassId) {
      setFormError('Debes seleccionar una clase.');
      return;
    }
    if (!formStartTime || !formEndTime || formEndTime <= formStartTime) {
      setFormError('La hora de fin debe ser posterior a la hora de inicio.');
      return;
    }

    setIsSavingSlot(true);
    try {
      const payload: Omit<ClassSchedule, 'id' | 'class_id'> = {
        day_of_week: formDayOfWeek,
        start_time: toApiTime(formStartTime),
        end_time: toApiTime(formEndTime),
      };

      if (editingSlot) {
        await onUpdateSchedule(editingSlot.class_id, editingSlot.id, payload);
      } else {
        await onAddSchedule(formClassId, payload);
      }
      setIsSlotModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No se pudo guardar el horario.');
    } finally {
      setIsSavingSlot(false);
    }
  };

  const handleDeleteSlot = async (slot: EnrichedSlot) => {
    if (!window.confirm(`¿Eliminar esta franja horaria de "${slot.classItem.name}"?`)) {
      return;
    }
    await onDeleteSchedule(slot.schedule.class_id, slot.schedule.id);
    setSelectedSlot(null);
  };

  const gridTotalHeight = (END_HOUR - START_HOUR) * HOUR_HEIGHT_PX;

  return (
    <div className="space-y-5">
      {/* Top Banner & Week Navigator */}
      <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-2xs flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
              <CalendarDays className="w-6 h-6 text-indigo-600" />
              <span>Horario Semanal</span>
            </h1>
            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
              <Sparkles className="w-3 h-3 text-indigo-500" />
              {totalVisibleSlots} sesiones esta semana
            </span>
            {totalOverlaps > 0 && (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                <AlertTriangle className="w-3 h-3 text-amber-600" />
                Hay franjas solapadas
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Haz clic en cualquier clase para pasar asistencia o editar su horario, o pulsa una casilla vacía para añadir una franja.
          </p>
        </div>

        {/* Week Navigation & Primary Action */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-slate-50 p-1 rounded-xl border border-slate-200/80">
            <button
              type="button"
              onClick={() => setWeekMonday((prev) => addDays(prev, -7))}
              className="p-2 rounded-lg hover:bg-white hover:shadow-2xs text-slate-600 transition-colors cursor-pointer"
              title="Semana anterior"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="px-3 py-1 text-xs sm:text-sm font-semibold text-slate-800 flex items-center gap-1.5 min-w-[165px] justify-center">
              <Calendar className="w-4 h-4 text-indigo-600 shrink-0" />
              <span>{weekRangeLabel}</span>
            </div>
            <button
              type="button"
              onClick={() => setWeekMonday((prev) => addDays(prev, 7))}
              className="p-2 rounded-lg hover:bg-white hover:shadow-2xs text-slate-600 transition-colors cursor-pointer"
              title="Semana siguiente"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setWeekMonday(getMondayOfWeek(new Date()))}
            className="px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition-colors cursor-pointer"
          >
            Hoy
          </button>

          <button
            type="button"
            onClick={() => openAddModal(1, 9)}
            disabled={classes.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-xl shadow-md shadow-indigo-600/20 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Añadir Horario</span>
          </button>
        </div>
      </div>

      {/* Filter & View Controls Bar */}
      <div className="bg-white rounded-xl p-3.5 border border-slate-200/80 shadow-2xs flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          {/* Modality Filter */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
            {(
              [
                { id: 'all', label: 'Todas' },
                { id: 'group', label: 'Tarifa fija' },
                { id: 'individual', label: 'Según asistencia' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setModalityFilter(opt.id)}
                className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                  modalityFilter === opt.id
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Legend */}
          <div className="hidden sm:flex items-center gap-3 pl-2 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-indigo-600" />
              Tarifa fija
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-purple-600" />
              Según asistencia
            </span>
          </div>
        </div>

        {/* Toggles */}
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-1.5 font-medium text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showSunday}
              onChange={(e) => setShowSunday(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
            />
            <span>Mostrar Domingo</span>
          </label>

          <label
            className="inline-flex items-center gap-1.5 font-medium text-slate-700 cursor-pointer select-none"
            title="Muestra también clases cuyas fechas de inicio/fin quedan fuera de esta semana"
          >
            <input
              type="checkbox"
              checked={showAllOutsideDates}
              onChange={(e) => setShowAllOutsideDates(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
            />
            <Eye className="w-3.5 h-3.5 text-slate-400" />
            <span>Incluir fuera de fecha</span>
          </label>
        </div>
      </div>

      {/* Weekly Calendar Grid (08:00 - 21:00) */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <div className="min-w-[780px]">
            {/* Day Column Headers */}
            <div
              className="grid border-b border-slate-200 bg-slate-50/90 sticky top-0 z-10"
              style={{
                gridTemplateColumns: `64px repeat(${visibleDays.length}, minmax(0, 1fr))`,
              }}
            >
              <div className="p-3 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center justify-center border-r border-slate-200">
                Hora
              </div>
              {visibleDays.map((day) => {
                const isToday = day.dateStr === todayStr;
                const dayCount = slotsByDay.get(day.iso)?.length || 0;
                return (
                  <div
                    key={day.iso}
                    className={`p-3 text-center border-r last:border-r-0 border-slate-200 ${
                      isToday ? 'bg-indigo-50/70' : ''
                    }`}
                  >
                    <div className="flex items-center justify-center gap-1.5">
                      <span
                        className={`text-xs font-bold uppercase tracking-wider ${
                          isToday ? 'text-indigo-700' : 'text-slate-700'
                        }`}
                      >
                        {day.full}
                      </span>
                      {dayCount > 0 && (
                        <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-slate-200/80 text-slate-600">
                          {dayCount}
                        </span>
                      )}
                    </div>
                    <div
                      className={`text-[11px] mt-0.5 font-medium ${
                        isToday ? 'text-indigo-600 font-bold' : 'text-slate-400'
                      }`}
                    >
                      {day.dateObj.getDate()} {SHORT_MONTHS[day.dateObj.getMonth()]}
                      {isToday && ' • Hoy'}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Time Rows + Positioned Class Blocks */}
            <div
              className="grid relative"
              style={{
                gridTemplateColumns: `64px repeat(${visibleDays.length}, minmax(0, 1fr))`,
                height: `${gridTotalHeight}px`,
              }}
            >
              {/* Left Time Axis */}
              <div className="relative border-r border-slate-200 bg-slate-50/40 select-none">
                {HOURS.slice(0, -1).map((hour, idx) => (
                  <div
                    key={hour}
                    className="absolute left-0 right-0 flex items-start justify-center border-b border-slate-100 text-[11px] font-mono font-semibold text-slate-400 pt-1"
                    style={{
                      top: `${idx * HOUR_HEIGHT_PX}px`,
                      height: `${HOUR_HEIGHT_PX}px`,
                    }}
                  >
                    {String(hour).padStart(2, '0')}:00
                  </div>
                ))}
              </div>

              {/* Day Columns */}
              {visibleDays.map((day) => {
                const isToday = day.dateStr === todayStr;
                const daySlots = slotsByDay.get(day.iso) || [];

                return (
                  <div
                    key={day.iso}
                    className={`relative border-r last:border-r-0 border-slate-200 ${
                      isToday ? 'bg-indigo-50/20' : ''
                    }`}
                  >
                    {/* Clickable Empty Hour Cells */}
                    {HOURS.slice(0, -1).map((hour, idx) => (
                      <button
                        key={hour}
                        type="button"
                        onClick={() => openAddModal(day.iso, hour)}
                        title={`Añadir clase el ${day.full} a las ${String(hour).padStart(2, '0')}:00`}
                        className="absolute left-0 right-0 border-b border-slate-100 hover:bg-indigo-50/40 transition-colors cursor-pointer group text-left"
                        style={{
                          top: `${idx * HOUR_HEIGHT_PX}px`,
                          height: `${HOUR_HEIGHT_PX}px`,
                        }}
                      >
                        <span className="opacity-0 group-hover:opacity-100 transition-opacity text-[10px] font-semibold text-indigo-500 pl-2 pt-1 block">
                          + {String(hour).padStart(2, '0')}:00
                        </span>
                      </button>
                    ))}

                    {/* Positioned Schedule Cards */}
                    {daySlots.map((slot) => {
                      const clampedStart = Math.max(slot.startMin, START_HOUR * 60);
                      const clampedEnd = Math.min(slot.endMin, END_HOUR * 60);
                      const durationMin = Math.max(clampedEnd - clampedStart, 30);

                      const topPx = ((clampedStart - START_HOUR * 60) / 60) * HOUR_HEIGHT_PX;
                      const heightPx = Math.max((durationMin / 60) * HOUR_HEIGHT_PX - 3, 32);

                      const widthPct = 100 / slot.colTotal;
                      const leftPct = slot.colIndex * widthPct;

                      const isIndividual = slot.classItem.class_type === 'individual';
                      const isCompact = heightPx < 54;

                      return (
                        <button
                          key={slot.schedule.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedSlot(slot);
                          }}
                          className={`absolute z-[2] text-left rounded-lg border border-l-4 px-2 py-1.5 shadow-2xs hover:shadow-md transition-all overflow-hidden cursor-pointer flex flex-col justify-between ${
                            isIndividual
                              ? 'bg-purple-50/95 hover:bg-purple-100/90 border-purple-200 border-l-purple-600 text-purple-950'
                              : 'bg-indigo-50/95 hover:bg-indigo-100/90 border-indigo-200 border-l-indigo-600 text-indigo-950'
                          } ${!slot.isWithinDates ? 'opacity-55 border-dashed' : ''}`}
                          style={{
                            top: `${topPx + 1}px`,
                            height: `${heightPx}px`,
                            left: `calc(${leftPct}% + 3px)`,
                            width: `calc(${widthPct}% - 6px)`,
                          }}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[10px] font-mono font-bold opacity-80 truncate">
                                {formatShortTime(slot.schedule.start_time)}–{formatShortTime(slot.schedule.end_time)}
                              </span>
                              {slot.hasOverlap && (
                                <span title="Solapa con otra clase">
                                  <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0" />
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] font-bold leading-snug truncate mt-0.5">
                              {slot.classItem.name}
                            </div>
                          </div>

                          {!isCompact && (
                            <div className="flex items-center justify-between gap-1 text-[10px] opacity-75 mt-1">
                              <span className="inline-flex items-center gap-1 truncate">
                                <Users className="w-3 h-3 shrink-0" />
                                {slot.enrolledCount}/{slot.classItem.capacity}
                              </span>
                              <span className="font-semibold truncate">
                                {isIndividual ? 'Asistencia' : 'Tarifa fija'}
                              </span>
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Active Courses Date Summary */}
      {classes.some((c) => c.start_date || c.end_date) && (
        <div className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-2xs">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2.5 flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-indigo-500" />
            Fechas de Vigencia de los Cursos
          </h3>
          <div className="flex flex-wrap gap-2">
            {classes
              .filter((c) => c.is_active && (c.start_date || c.end_date))
              .map((cls) => (
                <div
                  key={cls.id}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      cls.class_type === 'individual' ? 'bg-purple-500' : 'bg-indigo-500'
                    }`}
                  />
                  <span className="font-semibold text-slate-800">{cls.name}</span>
                  <span className="text-slate-500 font-mono text-[11px]">
                    {cls.start_date ? formatDateSpanish(cls.start_date) : '…'} →{' '}
                    {cls.end_date ? formatDateSpanish(cls.end_date) : '…'}
                  </span>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* SLOT ACTION MODAL (Take Attendance / Edit / Delete)               */}
      {/* ================================================================= */}
      {selectedSlot && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs"
          onClick={() => setSelectedSlot(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-slate-100 flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                      selectedSlot.classItem.class_type === 'individual'
                        ? 'bg-purple-100 text-purple-800'
                        : 'bg-indigo-100 text-indigo-800'
                    }`}
                  >
                    {selectedSlot.classItem.class_type === 'individual'
                      ? 'Según asistencia'
                      : 'Tarifa fija'}
                  </span>
                  {selectedSlot.hasOverlap && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                      <AlertTriangle className="w-3 h-3" />
                      Solapada
                    </span>
                  )}
                </div>
                <h3 className="text-base font-bold text-slate-900 mt-1.5">
                  {selectedSlot.classItem.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSlot(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs text-slate-700">
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100">
                <span className="flex items-center gap-2 font-medium text-slate-600">
                  <Clock className="w-4 h-4 text-indigo-500" />
                  <span>
                    {DAYS_META.find((d) => d.iso === selectedSlot.schedule.day_of_week)?.full}{' '}
                    ({formatDateSpanish(selectedSlot.dateStr)})
                  </span>
                </span>
                <span className="font-mono font-bold text-slate-900">
                  {formatShortTime(selectedSlot.schedule.start_time)} –{' '}
                  {formatShortTime(selectedSlot.schedule.end_time)}
                </span>
              </div>

              <div className="flex items-center justify-between px-1">
                <span className="text-slate-500 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-slate-400" />
                  Alumnos matriculados
                </span>
                <strong className="text-slate-900">
                  {selectedSlot.enrolledCount} / {selectedSlot.classItem.capacity}
                </strong>
              </div>

              {(selectedSlot.classItem.start_date || selectedSlot.classItem.end_date) && (
                <div className="flex items-center justify-between px-1">
                  <span className="text-slate-500 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    Vigencia del curso
                  </span>
                  <strong className="text-slate-900 font-mono text-[11px]">
                    {selectedSlot.classItem.start_date
                      ? formatDateSpanish(selectedSlot.classItem.start_date)
                      : 'Sin inicio'}
                    {' – '}
                    {selectedSlot.classItem.end_date
                      ? formatDateSpanish(selectedSlot.classItem.end_date)
                      : 'Sin fin'}
                  </strong>
                </div>
              )}

              {!selectedSlot.isWithinDates && (
                <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-medium">
                  Esta fecha queda fuera del periodo configurado para la clase.
                </div>
              )}
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openEditModal(selectedSlot.schedule)}
                  className="px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Editar
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteSlot(selectedSlot)}
                  className="px-3 py-2 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Eliminar
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  const target = {
                    classItem: selectedSlot.classItem,
                    date: selectedSlot.dateStr,
                  };
                  setSelectedSlot(null);
                  setAttendanceTarget(target);
                }}
                className="px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm inline-flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                Tomar Asistencia
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* ADD / EDIT SCHEDULE SLOT MODAL                                    */}
      {/* ================================================================= */}
      {isSlotModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs"
          onClick={() => setIsSlotModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <Clock className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {editingSlot ? 'Editar Franja Horaria' : 'Añadir Franja Horaria'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Configura el día semanal y la hora de inicio y fin
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsSlotModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSlot} className="p-5 space-y-4">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Clase *
                </label>
                <select
                  value={formClassId}
                  onChange={(e) => setFormClassId(e.target.value)}
                  disabled={!!editingSlot}
                  required
                  className="w-full text-sm bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 disabled:opacity-70"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.class_type === 'individual' ? 'Según asistencia' : 'Tarifa fija'})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Día de la semana *
                </label>
                <select
                  value={formDayOfWeek}
                  onChange={(e) => setFormDayOfWeek(Number(e.target.value))}
                  className="w-full text-sm bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                >
                  {DAYS_META.map((d) => (
                    <option key={d.iso} value={d.iso}>
                      {d.full}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Hora de inicio *
                  </label>
                  <input
                    type="time"
                    required
                    value={formStartTime}
                    onChange={(e) => setFormStartTime(e.target.value)}
                    className="w-full text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Hora de fin *
                  </label>
                  <input
                    type="time"
                    required
                    value={formEndTime}
                    onChange={(e) => setFormEndTime(e.target.value)}
                    className="w-full text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>
              </div>

              {/* Non-blocking overlap warning (single-instructor awareness) */}
              {modalOverlappingClasses.length > 0 && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <strong className="font-bold">Aviso de solapamiento:</strong> Coincide en horario con{' '}
                    {modalOverlappingClasses
                      .map(
                        (o) =>
                          `${o.className} (${formatShortTime(o.schedule.start_time)}–${formatShortTime(o.schedule.end_time)})`
                      )
                      .join(', ')}
                    . Puedes guardarlo igualmente si lo necesitas.
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsSlotModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSavingSlot}
                  className="px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-lg shadow-sm transition-all cursor-pointer"
                >
                  {isSavingSlot
                    ? 'Guardando...'
                    : editingSlot
                    ? 'Guardar Cambios'
                    : 'Añadir al Horario'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Direct Roll-Call Attendance Modal */}
      <AttendanceModal
        isOpen={!!attendanceTarget}
        classItem={attendanceTarget?.classItem || null}
        initialDate={attendanceTarget?.date}
        students={students}
        enrollments={enrollments}
        onClose={() => setAttendanceTarget(null)}
      />
    </div>
  );
};
