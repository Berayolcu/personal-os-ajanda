/**
 * Strongly-typed Fetch wrapper and domain API methods for Personal OS (Modül 1–9).
 */

export type TaskCategory =
  | 'reset'
  | 'academic'
  | 'fitness'
  | 'nutrition'
  | 'mental'
  | 'social'
  | 'personal';

export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type TaskStatus = 'todo' | 'in_progress' | 'done' | 'archived';
export type TimeBlock = 'morning' | 'midday' | 'afternoon' | 'evening' | 'anytime';
export type StudyTechnique = 'pomodoro' | 'deep_work' | 'review' | 'mock_exam';
export type WorkoutType = 'strength' | 'cardio' | 'mobility' | 'walk' | 'hiit' | 'rest';
export type ExamType = 'resit' | 'midterm' | 'final' | 'quiz' | 'project';
export type ExamStatus = 'upcoming' | 'completed' | 'missed';
export type TopicStatus = 'todo' | 'in_progress' | 'review' | 'done';

export interface PhaseMilestone {
  id: number;
  phase_id: number;
  title: string;
  due_date: string | null;
  is_completed: boolean;
  completed_at: string | null;
  notes: string | null;
}

export interface Phase {
  id: number;
  slug: string;
  code: string;
  name: string;
  description: string | null;
  color_token: string;
  icon: string;
  start_date: string | null;
  end_date: string | null;
  is_active: boolean;
  sort_order: number;
  target_focus_hours_daily: number;
  target_sleep_hours: number;
  target_water_ml: number;
  target_calories: number;
  milestones: PhaseMilestone[];
}

export interface PhaseCreatePayload {
  name: string;
  code?: string;
  description?: string | null;
  color_token?: string;
  icon?: string;
  start_date?: string | null;
  end_date?: string | null;
  is_active?: boolean;
  target_focus_hours_daily?: number;
  target_sleep_hours?: number;
  target_water_ml?: number;
  target_calories?: number;
}

export type PhaseUpdatePayload = Partial<PhaseCreatePayload>;

export interface MilestoneCreatePayload {
  title: string;
  due_date?: string | null;
  notes?: string | null;
}

export interface TaskItem {
  id: number;
  phase_id: number | null;
  course_id: number | null;
  title: string;
  description: string | null;
  category: TaskCategory;
  priority: TaskPriority;
  status: TaskStatus;
  time_block: TimeBlock;
  sort_order: number;
  due_date: string | null;
  scheduled_time: string | null;
  estimated_minutes: number | null;
  energy_level: 'low' | 'medium' | 'high';
  is_frog: boolean;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TaskCreatePayload {
  title: string;
  description?: string | null;
  category?: TaskCategory;
  priority?: TaskPriority;
  status?: TaskStatus;
  time_block?: TimeBlock;
  due_date?: string | null;
  scheduled_time?: string | null;
  estimated_minutes?: number | null;
  energy_level?: 'low' | 'medium' | 'high';
  is_frog?: boolean;
  course_id?: number | null;
}

export type TaskUpdatePayload = Partial<TaskCreatePayload>;

export interface TaskBlocksResponse {
  target_date: string;
  total: number;
  completed: number;
  blocks: Record<TimeBlock, TaskItem[]>;
  tasks: TaskItem[];
}

export interface TimeBlockSummaryItem {
  block: TimeBlock;
  label: string;
  total: number;
  completed: number;
  next_task_title: string | null;
}

export interface ExamTopic {
  id: number;
  course_id: number;
  exam_id: number | null;
  title: string;
  status: TopicStatus;
  solved_past_paper: boolean;
  notes: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface CourseItem {
  id: number;
  phase_id: number | null;
  code: string;
  name: string;
  term: string;
  is_resit: boolean;
  credits: number;
  target_grade: string;
  current_progress: number;
  instructor: string | null;
  color_token: string;
  status: 'active' | 'passed' | 'archived';
  notes: string | null;
  topics: ExamTopic[];
  created_at: string;
  updated_at: string;
}

export interface CourseCreatePayload {
  code: string;
  name: string;
  term?: string;
  is_resit?: boolean;
  credits?: number;
  target_grade?: string;
  instructor?: string | null;
  color_token?: string;
  notes?: string | null;
}

export type CourseUpdatePayload = Partial<CourseCreatePayload> & {
  current_progress?: number;
  status?: 'active' | 'passed' | 'archived';
};

export interface ExamItem {
  id: number;
  course_id: number;
  title: string;
  exam_type: ExamType;
  exam_date: string;
  location: string | null;
  weight_percent: number | null;
  score: number | null;
  status: ExamStatus;
  course_code: string;
  course_name: string;
  course_color_token: string;
  course_progress: number;
  days_remaining: number;
}

export interface ExamCreatePayload {
  course_id: number;
  title: string;
  exam_type?: ExamType;
  exam_date: string;
  location?: string | null;
  weight_percent?: number | null;
  status?: ExamStatus;
}

export type ExamUpdatePayload = Partial<ExamCreatePayload> & {
  score?: number | null;
};

export interface TopicCreatePayload {
  title: string;
  status?: TopicStatus;
  solved_past_paper?: boolean;
  notes?: string | null;
}

export type TopicUpdatePayload = Partial<TopicCreatePayload>;

export interface StudySessionItem {
  id: number;
  course_id: number | null;
  task_id: number | null;
  course_code: string | null;
  course_name: string | null;
  task_title: string | null;
  session_date: string;
  started_at: string;
  ended_at: string | null;
  duration_minutes: number;
  technique: StudyTechnique;
  focus_rating: number | null;
  topic: string | null;
  notes: string | null;
}

export interface StudySessionCreatePayload {
  course_id?: number | null;
  task_id?: number | null;
  duration_minutes: number;
  completed_at?: string;
  session_date?: string;
  technique?: StudyTechnique;
  focus_rating?: number;
  topic?: string | null;
  notes?: string | null;
}

export interface CourseFocusBreakdown {
  course_id: number | null;
  course_code: string;
  course_name: string;
  color_token: string;
  total_minutes: number;
  sessions_count: number;
}

export interface DailyFocusPoint {
  date: string;
  day_short: string;
  minutes: number;
}

export interface StudySessionSummaryResponse {
  target_date: string;
  daily_minutes: number;
  daily_sessions_count: number;
  target_daily_minutes: number;
  weekly_minutes: number;
  weekly_sessions_count: number;
  by_course: CourseFocusBreakdown[];
  weekly_trend: DailyFocusPoint[];
  today_sessions: StudySessionItem[];
}

export interface HabitItem {
  id: number;
  phase_id: number | null;
  title: string;
  icon: string;
  category: string;
  frequency: 'daily' | 'weekdays' | 'weekly';
  target_count: number;
  unit: string | null;
  color_token: string;
  is_active: boolean;
  sort_order: number;
}

export interface HabitCreatePayload {
  title: string;
  icon?: string;
  category?: string;
  frequency?: 'daily' | 'weekdays' | 'weekly';
  target_count?: number;
  unit?: string | null;
  color_token?: string;
  is_active?: boolean;
}

export type HabitUpdatePayload = Partial<HabitCreatePayload>;

export interface HabitWithStatus {
  id: number;
  title: string;
  icon: string;
  category: string;
  frequency: string;
  target_count: number;
  unit: string | null;
  color_token: string;
  is_completed_today: boolean;
  completed_count_today: number;
  current_streak: number;
}

export interface HabitDayCell {
  date: string;
  is_completed: boolean;
  completed_count: number;
}

export interface HabitWeeklyItem {
  id: number;
  title: string;
  icon: string;
  category: string;
  frequency: string;
  target_count: number;
  unit: string | null;
  color_token: string;
  is_active: boolean;
  current_streak: number;
  longest_streak: number;
  weekly_completed: number;
  completion_rate: number;
  days: HabitDayCell[];
}

export interface HabitWeeklyDayHeader {
  date: string;
  day_short: string;
  day_number: number;
  is_today: boolean;
}

export interface HabitWeeklyMatrixResponse {
  start_date: string;
  end_date: string;
  days: HabitWeeklyDayHeader[];
  habits: HabitWeeklyItem[];
  total_completed_week: number;
  total_possible_week: number;
}

export interface UpcomingExamSummary {
  id: number;
  course_code: string;
  course_name: string;
  title: string;
  exam_type: string;
  exam_date: string;
  days_remaining: number;
  course_progress: number;
}

export interface MoodEntry {
  id: number;
  entry_date: string;
  recorded_at: string;
  mood_score: number;
  energy_score: number;
  stress_score: number;
  clarity_score: number | null;
  emotion_tags: string | null;
  trigger_note: string | null;
  coping_action: string | null;
}

export interface JournalEntry {
  id: number;
  entry_date: string;
  entry_type: string;
  title: string | null;
  content: string;
  gratitude_items: string | null;
  win_of_day: string | null;
  tomorrow_intention: string | null;
  is_pinned: boolean;
  created_at: string;
}

export interface DailyMetrics {
  tasks_completed: number;
  tasks_total: number;
  habits_completed: number;
  habits_total: number;
  top_habit_streak: number;
  study_minutes: number;
  weekly_study_minutes: number;
  target_study_minutes: number;
  water_ml: number;
  target_water_ml: number;
  sleep_hours: number | null;
  target_sleep_hours: number;
  workout_minutes: number;
  calories_logged: number;
  target_calories: number;
  latest_mood_score: number | null;
  latest_energy_score: number | null;
  latest_stress_score: number | null;
}

export interface OverviewResponse {
  target_date: string;
  active_phase: Phase | null;
  phases: Phase[];
  metrics: DailyMetrics;
  time_blocks: TimeBlockSummaryItem[];
  tasks: TaskItem[];
  habits: HabitWithStatus[];
  upcoming_exams: UpcomingExamSummary[];
  latest_mood: MoodEntry | null;
  latest_journal: JournalEntry | null;
  is_seeded: boolean;
}

export interface HealthResponse {
  status: 'ok' | 'degraded';
  app_name: string;
  version: string;
  environment: string;
  database_ok: boolean;
  database_engine: string;
  tables: string[];
  record_counts: Record<string, number>;
  is_seeded: boolean;
  server_time: string;
}

export interface SeedResponse {
  status: 'seeded' | 'already_seeded';
  created_counts: Record<string, number>;
  message: string;
}

export interface QuickAddPayload {
  kind: 'task' | 'study' | 'wellness' | 'journal';
  target_date?: string;
  title: string;
  notes?: string;
  category?: TaskCategory;
  priority?: TaskPriority;
  time_block?: TimeBlock;
  is_frog?: boolean;
  duration_minutes?: number;
  technique?: StudyTechnique;
  focus_rating?: number;
  wellness_mode?: 'water' | 'workout';
  water_delta_ml?: number;
  workout_type?: WorkoutType;
  mood_score?: number;
  energy_score?: number;
  stress_score?: number;
}

export interface QuickAddResponse {
  kind: string;
  id: number;
  summary: string;
  created_at: string;
}

export interface WaterAddResponse {
  log_date: string;
  water_ml: number;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly detail: string;
  public readonly url: string;

  constructor(status: number, detail: string, url: string) {
    super(detail);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
    this.url = url;
  }
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  timeoutMs?: number;
}

const DEFAULT_API_BASE = (
  import.meta.env.VITE_API_BASE_URL?.trim() || '/api/v1'
).replace(/\/+$/, '');

export function getApiBaseUrl(): string {
  return DEFAULT_API_BASE;
}

export function getSwaggerDocsUrl(): string {
  if (DEFAULT_API_BASE.startsWith('http://') || DEFAULT_API_BASE.startsWith('https://')) {
    return `${DEFAULT_API_BASE.replace(/\/api\/v1$/, '')}/docs`;
  }
  return 'http://127.0.0.1:8000/docs';
}

export class ApiClient {
  private readonly baseUrl: string;

  constructor(baseUrl: string = DEFAULT_API_BASE) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  public async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const { body, timeoutMs = 8000, headers, ...rest } = options;
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    const url = `${this.baseUrl}${normalizedPath}`;

    const controller = new AbortController();
    const timerId = window.setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        ...rest,
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          ...headers,
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });

      if (!response.ok) {
        let detail = `İstek başarısız oldu (HTTP ${response.status})`;
        try {
          const errorJson = (await response.json()) as { detail?: unknown };
          if (typeof errorJson.detail === 'string') {
            detail = errorJson.detail;
          } else if (Array.isArray(errorJson.detail) && errorJson.detail.length > 0) {
            detail = 'Girilen alanlar doğrulamadan geçemedi.';
          }
        } catch {
          // Varsayılan hata mesajını koru
        }
        throw new ApiError(response.status, detail, url);
      }

      if (response.status === 204) {
        return undefined as T;
      }

      return (await response.json()) as T;
    } catch (error: unknown) {
      if (error instanceof ApiError) {
        throw error;
      }
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw new ApiError(408, 'Sunucu yanıt süresi aşıldı.', url);
      }
      throw new ApiError(
        0,
        'Backend API servisine ulaşılamıyor. FastAPI sunucusunun çalıştığından emin olun.',
        url
      );
    } finally {
      window.clearTimeout(timerId);
    }
  }

  public get<T>(path: string, options?: RequestOptions): Promise<T> {
    return this.request<T>(path, { ...options, method: 'GET' });
  }

  public post<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    return this.request<T>(path, { ...options, method: 'POST', body });
  }

  public patch<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    return this.request<T>(path, { ...options, method: 'PATCH', body });
  }

  public delete<T>(path: string, options?: RequestOptions): Promise<T> {
    return this.request<T>(path, { ...options, method: 'DELETE' });
  }
}

export const apiClient = new ApiClient();

export const personalOsApi = {
  // Sistem & Özet
  getHealth: (): Promise<HealthResponse> => apiClient.get<HealthResponse>('/health'),
  getOverview: (targetDate: string): Promise<OverviewResponse> =>
    apiClient.get<OverviewResponse>(
      `/system/overview?target_date=${encodeURIComponent(targetDate)}`
    ),
  seedDatabase: (force = false): Promise<SeedResponse> =>
    apiClient.post<SeedResponse>('/system/seed', { force }),

  // Modül 5: Fazlar & Kilometre Taşları
  listPhases: (): Promise<Phase[]> => apiClient.get<Phase[]>('/phases'),
  createPhase: (payload: PhaseCreatePayload): Promise<Phase> =>
    apiClient.post<Phase>('/phases', payload),
  updatePhase: (phaseId: number, payload: PhaseUpdatePayload): Promise<Phase> =>
    apiClient.patch<Phase>(`/phases/${phaseId}`, payload),
  deletePhase: (phaseId: number): Promise<void> =>
    apiClient.delete<void>(`/phases/${phaseId}`),
  activatePhase: (phaseId: number): Promise<Phase> =>
    apiClient.patch<Phase>(`/phases/${phaseId}/activate`),
  createMilestone: (
    phaseId: number,
    payload: MilestoneCreatePayload
  ): Promise<PhaseMilestone> =>
    apiClient.post<PhaseMilestone>(`/phases/${phaseId}/milestones`, payload),
  toggleMilestone: (milestoneId: number): Promise<PhaseMilestone> =>
    apiClient.patch<PhaseMilestone>(`/milestones/${milestoneId}/toggle`),
  deleteMilestone: (milestoneId: number): Promise<void> =>
    apiClient.delete<void>(`/milestones/${milestoneId}`),

  // Modül 6: Günlük Ajanda & Zaman Blokları
  getTasksByDate: (targetDate: string): Promise<TaskBlocksResponse> =>
    apiClient.get<TaskBlocksResponse>(`/tasks?date=${encodeURIComponent(targetDate)}`),
  createTask: (payload: TaskCreatePayload): Promise<TaskItem> =>
    apiClient.post<TaskItem>('/tasks', payload),
  updateTask: (taskId: number, payload: TaskUpdatePayload): Promise<TaskItem> =>
    apiClient.patch<TaskItem>(`/tasks/${taskId}`, payload),
  moveTask: (
    taskId: number,
    timeBlock: TimeBlock,
    dueDate?: string
  ): Promise<TaskItem> =>
    apiClient.patch<TaskItem>(`/tasks/${taskId}/move`, {
      time_block: timeBlock,
      ...(dueDate ? { due_date: dueDate } : {}),
    }),
  toggleTask: (taskId: number): Promise<TaskItem> =>
    apiClient.patch<TaskItem>(`/tasks/${taskId}/toggle`),
  deleteTask: (taskId: number): Promise<void> =>
    apiClient.delete<void>(`/tasks/${taskId}`),

  // Modül 7: Akademik, Büt Sınavları & Konular
  listCourses: (): Promise<CourseItem[]> =>
    apiClient.get<CourseItem[]>('/academic/courses'),
  createCourse: (payload: CourseCreatePayload): Promise<CourseItem> =>
    apiClient.post<CourseItem>('/academic/courses', payload),
  updateCourse: (
    courseId: number,
    payload: CourseUpdatePayload
  ): Promise<CourseItem> =>
    apiClient.patch<CourseItem>(`/academic/courses/${courseId}`, payload),
  deleteCourse: (courseId: number): Promise<void> =>
    apiClient.delete<void>(`/academic/courses/${courseId}`),

  listExams: (referenceDate?: string): Promise<ExamItem[]> =>
    apiClient.get<ExamItem[]>(
      referenceDate
        ? `/academic/exams?date=${encodeURIComponent(referenceDate)}`
        : '/academic/exams'
    ),
  createExam: (payload: ExamCreatePayload): Promise<ExamItem> =>
    apiClient.post<ExamItem>('/academic/exams', payload),
  updateExam: (examId: number, payload: ExamUpdatePayload): Promise<ExamItem> =>
    apiClient.patch<ExamItem>(`/academic/exams/${examId}`, payload),
  deleteExam: (examId: number): Promise<void> =>
    apiClient.delete<void>(`/academic/exams/${examId}`),

  createTopic: (
    courseId: number,
    payload: TopicCreatePayload
  ): Promise<ExamTopic> =>
    apiClient.post<ExamTopic>(`/academic/courses/${courseId}/topics`, payload),
  updateTopic: (
    topicId: number,
    payload: TopicUpdatePayload
  ): Promise<ExamTopic> =>
    apiClient.patch<ExamTopic>(`/academic/topics/${topicId}`, payload),
  toggleTopicPastPaper: (topicId: number): Promise<ExamTopic> =>
    apiClient.patch<ExamTopic>(`/academic/topics/${topicId}/toggle-past-paper`),
  deleteTopic: (topicId: number): Promise<void> =>
    apiClient.delete<void>(`/academic/topics/${topicId}`),

  // Modül 8: Pomodoro & Odak Oturumları
  createStudySession: (
    payload: StudySessionCreatePayload
  ): Promise<StudySessionItem> =>
    apiClient.post<StudySessionItem>('/academic/study-sessions', payload),
  getStudySessionSummary: (
    targetDate: string
  ): Promise<StudySessionSummaryResponse> =>
    apiClient.get<StudySessionSummaryResponse>(
      `/academic/study-sessions/summary?date=${encodeURIComponent(targetDate)}`
    ),
  deleteStudySession: (sessionId: number): Promise<void> =>
    apiClient.delete<void>(`/academic/study-sessions/${sessionId}`),

  // Modül 9: Alışkanlıklar & 7 Günlük Matris
  listHabits: (includeArchived = false): Promise<HabitItem[]> =>
    apiClient.get<HabitItem[]>(
      `/habits?include_archived=${includeArchived ? 'true' : 'false'}`
    ),
  getWeeklyHabits: (
    endDate: string,
    includeArchived = false
  ): Promise<HabitWeeklyMatrixResponse> =>
    apiClient.get<HabitWeeklyMatrixResponse>(
      `/habits/weekly?end_date=${encodeURIComponent(endDate)}&include_archived=${includeArchived ? 'true' : 'false'}`
    ),
  createHabit: (payload: HabitCreatePayload): Promise<HabitItem> =>
    apiClient.post<HabitItem>('/habits', payload),
  updateHabit: (
    habitId: number,
    payload: HabitUpdatePayload
  ): Promise<HabitItem> =>
    apiClient.patch<HabitItem>(`/habits/${habitId}`, payload),
  deleteHabit: (habitId: number): Promise<void> =>
    apiClient.delete<void>(`/habits/${habitId}`),
  toggleHabit: (habitId: number, targetDate: string): Promise<HabitWithStatus> =>
    apiClient.post<HabitWithStatus>(
      `/habits/${habitId}/toggle?date=${encodeURIComponent(targetDate)}`
    ),

  // Hızlı Aksiyonlar
  addWater: (targetDate: string, deltaMl = 250): Promise<WaterAddResponse> =>
    apiClient.post<WaterAddResponse>('/wellness/water', {
      target_date: targetDate,
      delta_ml: deltaMl,
    }),
  quickAdd: (payload: QuickAddPayload): Promise<QuickAddResponse> =>
    apiClient.post<QuickAddResponse>('/quick-add', payload),
};
