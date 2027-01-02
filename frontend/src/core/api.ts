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
export type WorkoutType =
  | 'full_body'
  | 'strength'
  | 'metcon'
  | 'punching_bag'
  | 'cardio'
  | 'walk'
  | 'mobility'
  | 'flexibility'
  | 'hiit'
  | 'rest';
export type WorkoutIntensity = 'low' | 'moderate' | 'high';
export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack' | 'supplement';
export type SocialCategory = 'friends' | 'hobby' | 'rest';
export type JournalEntryType =
  | 'daily'
  | 'brain_dump'
  | 'weekly_review'
  | 'morning_checkin'
  | 'evening_review'
  | 'reset_reflection'
  | 'gratitude';
export type ExamType = 'resit' | 'midterm' | 'final' | 'quiz' | 'project';
export type ExamStatus = 'upcoming' | 'completed' | 'missed';
export type TopicStatus = 'todo' | 'in_progress' | 'review' | 'done';
export type HabitFrequency = 'daily' | 'weekdays' | 'weekly';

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
  stress_level: number;
  clarity_score: number | null;
  mood_tag: string | null;
  good_thing_note: string | null;
  emotion_tags: string | null;
  trigger_note: string | null;
  coping_action: string | null;
}

export interface MoodUpsertPayload {
  mood_score: number;
  stress_level: number;
  mood_tag?: string | null;
  good_thing_note?: string | null;
  energy_score?: number;
}

export interface MoodTrendPoint {
  date: string;
  day_short: string;
  day_number: number;
  mood_score: number | null;
  stress_level: number | null;
  mood_tag: string | null;
}

export interface MoodHistoryResponse {
  days_count: number;
  start_date: string;
  end_date: string;
  avg_mood: number | null;
  avg_stress: number | null;
  points: MoodTrendPoint[];
  entries: MoodEntry[];
}

export interface SocialEventItem {
  id: number;
  title: string;
  event_date: string;
  category: SocialCategory;
  is_post_exam: boolean;
  notes: string | null;
  is_completed: boolean;
  days_remaining: number;
  created_at: string;
  updated_at: string;
}

export interface SocialEventCreatePayload {
  title: string;
  event_date: string;
  category: SocialCategory;
  is_post_exam?: boolean;
  notes?: string | null;
  is_completed?: boolean;
}

export type SocialEventUpdatePayload = Partial<SocialEventCreatePayload>;

export interface JournalEntry {
  id: number;
  entry_date: string;
  entry_type: JournalEntryType;
  title: string | null;
  content: string;
  gratitude_items: string | null;
  win_of_day: string | null;
  tomorrow_intention: string | null;
  is_pinned: boolean;
  created_at: string;
  updated_at?: string;
}

export interface JournalCreatePayload {
  entry_date?: string;
  entry_type: 'daily' | 'brain_dump' | 'weekly_review';
  title?: string | null;
  content: string;
  is_pinned?: boolean;
}

export type JournalUpdatePayload = Partial<JournalCreatePayload>;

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
  water_percent: number;
  sleep_hours: number | null;
  sleep_quality: number | null;
  biometric_energy_level: number | null;
  target_sleep_hours: number;
  workout_minutes: number;
  today_workout_title: string | null;
  today_workout_completed: boolean;
  today_workout_planned: number;
  calories_logged: number;
  target_calories: number;
  latest_mood_score: number | null;
  latest_mood_tag: string | null;
  latest_energy_score: number | null;
  latest_stress_score: number | null;
}

// Modül 10–11: Workouts & Performance Logbook
export interface WorkoutItem {
  id: number;
  log_date: string;
  scheduled_date: string | null;
  plan_day: string | null;
  template_key: string | null;
  is_completed: boolean;
  title: string;
  workout_type: WorkoutType;
  duration_minutes: number;
  intensity: WorkoutIntensity;
  calories_burned: number | null;
  perceived_exertion: number | null;
  exercises_json: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface WorkoutCreatePayload {
  log_date?: string;
  scheduled_date?: string;
  plan_day?: string | null;
  is_completed?: boolean;
  title: string;
  workout_type?: WorkoutType;
  duration_minutes?: number;
  intensity?: WorkoutIntensity;
  perceived_exertion?: number | null;
  notes?: string | null;
}

export type WorkoutUpdatePayload = Partial<WorkoutCreatePayload>;

export interface WorkoutDaySlot {
  date: string;
  day_short: string;
  day_name: string;
  day_number: number;
  is_today: boolean;
  is_default_training_day: boolean;
  workouts: WorkoutItem[];
}

export interface WorkoutWeekResponse {
  start_date: string;
  end_date: string;
  planned_count: number;
  completed_count: number;
  total_minutes: number;
  days: WorkoutDaySlot[];
}

export interface WorkoutGenerateResponse {
  start_date: string;
  end_date: string;
  created_count: number;
  skipped_count: number;
  workouts: WorkoutItem[];
  message: string;
}

export interface WorkoutTypeBreakdown {
  workout_type: string;
  label: string;
  count: number;
  total_minutes: number;
}

export interface WorkoutStatsResponse {
  period_days: number;
  completed_count: number;
  planned_count: number;
  total_minutes: number;
  avg_rpe: number | null;
  by_type: WorkoutTypeBreakdown[];
  recent_logs: WorkoutItem[];
}

// Modül 12: Nutrition & Hydration
export interface NutritionItem {
  id: number;
  log_date: string;
  meal_type: MealType;
  title: string;
  protein_focus: boolean;
  veggie_focus: boolean;
  calories: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  quality_score: number | null;
  notes: string | null;
  created_at: string;
}

export interface NutritionCreatePayload {
  id?: number;
  log_date?: string;
  meal_type: MealType;
  title?: string;
  protein_focus?: boolean;
  veggie_focus?: boolean;
  notes?: string | null;
}

export interface NutritionDayResponse {
  target_date: string;
  water_ml: number;
  target_water_ml: number;
  hydration_percent: number;
  protein_meals_count: number;
  veggie_meals_count: number;
  meals: NutritionItem[];
}

export interface NutritionWeeklyDay {
  date: string;
  day_short: string;
  day_number: number;
  is_today: boolean;
  water_ml: number;
  target_water_ml: number;
  hydration_ok: boolean;
  meals_count: number;
  protein_focus: boolean;
  veggie_focus: boolean;
}

export interface NutritionSummaryResponse {
  start_date: string;
  end_date: string;
  target_water_ml: number;
  avg_water_ml: number;
  hydration_ok_days: number;
  protein_focus_days: number;
  veggie_focus_days: number;
  days: NutritionWeeklyDay[];
}

// Modül 13: Sleep & Energy Biometrics
export interface BiometricItem {
  id: number;
  log_date: string;
  sleep_hours: number | null;
  sleep_quality: number | null;
  energy_level: number | null;
  sleep_time: string | null;
  bed_time: string | null;
  wake_time: string | null;
  water_ml: number;
  steps: number | null;
  weight_kg: number | null;
  caffeine_mg: number | null;
  screen_free_evening: boolean;
  notes: string | null;
}

export interface BiometricUpsertPayload {
  sleep_time?: string | null;
  wake_time?: string | null;
  sleep_hours?: number | null;
  sleep_quality?: number | null;
  energy_level?: number | null;
  screen_free_evening?: boolean;
  notes?: string | null;
}

export interface BiometricTrendPoint {
  date: string;
  day_short: string;
  day_number: number;
  sleep_hours: number | null;
  sleep_quality: number | null;
  energy_level: number | null;
  water_ml: number;
}

export interface BiometricTrendResponse {
  days_count: number;
  start_date: string;
  end_date: string;
  target_sleep_hours: number;
  avg_sleep_hours: number | null;
  avg_sleep_quality: number | null;
  avg_energy_level: number | null;
  points: BiometricTrendPoint[];
}

export type PomodoroPreset = '50/10' | '25/5' | '15/3';
export type WeekdayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';
export type InsightSeverity = 'info' | 'gentle' | 'attention';
export type InsightActionType =
  | 'flex_mode'
  | 'brain_dump'
  | 'workout'
  | 'hydration'
  | 'academic'
  | 'celebrate';

export interface InsightRecommendation {
  id: string;
  severity: InsightSeverity;
  action_type: InsightActionType;
  title: string;
  message: string;
  action_label: string;
  target_route: string;
}

export interface InsightsResponse {
  target_date: string;
  suggest_flex_mode: boolean;
  flex_reason: string | null;
  summary_tone: 'calm' | 'gentle_flex' | 'energized';
  recommendations: InsightRecommendation[];
}

export type ThemePalette =
  | 'velvet_plum'
  | 'powder_lilac'
  | 'berry_cream'
  | 'midnight_lavender';

export interface MediaUploadResponse {
  filename: string;
  url: string;
  size_bytes: number;
  content_type: string;
}

export interface MediaDeleteResponse {
  status: 'deleted';
  filename: string;
}

export interface GlobalSearchItem {
  id: number;
  type: string;
  type_label: string;
  title: string;
  subtitle: string | null;
  route: string;
  date: string | null;
}

export interface GlobalSearchResponse {
  query: string;
  total: number;
  results: GlobalSearchItem[];
}

export interface WeekStripDay {
  date: string;
  day_short: string;
  day_num: number;
  is_today: boolean;
  is_selected: boolean;
  tasks_total: number;
  tasks_completed: number;
  habits_total: number;
  habits_completed: number;
  has_workout_planned: boolean;
  workout_completed: boolean;
  mood_score: number | null;
  completion_pct: number;
}

export interface WeekStripResponse {
  week_label: string;
  week_start: string;
  week_end: string;
  week_completion_pct: number;
  days: WeekStripDay[];
}

export interface MonthlyHabitItem {
  id: number;
  name: string;
  icon: string;
  category: string;
  frequency: string;
  target_per_week: number;
  color: string;
  streak: number;
  completed_days: number[];
  completed_today: boolean;
  month_completion_count: number;
  month_completion_pct: number;
}

export interface MonthlyHabitMatrixResponse {
  year: number;
  month: number;
  month_label: string;
  days_in_month: number;
  today_day: number | null;
  today_done_count: number;
  active_habit_count: number;
  habits: MonthlyHabitItem[];
}

export type BotanicalStageKey = 'seed' | 'sprout' | 'leafy' | 'bud' | 'bloom';

export interface BotanicalBreakdown {
  habits_done: number;
  water_days_met: number;
  workouts_done: number;
  tasks_done: number;
}

export interface BotanicalStatusResponse {
  week_label: string;
  growth_score: number;
  stage: number;
  stage_key: BotanicalStageKey;
  stage_label: string;
  next_stage_at: number | null;
  gentle_message: string;
  breakdown: BotanicalBreakdown;
}

export type BookStatus = 'reading' | 'want_to_read' | 'finished' | 'paused';

export interface BookItem {
  id: number;
  title: string;
  author: string | null;
  status: BookStatus;
  total_pages: number;
  current_page: number;
  rating: number | null;
  cover_url: string | null;
  spine_color: string;
  category: string | null;
  favorite_quote: string | null;
  notes: string | null;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
  updated_at: string;
  progress_pct: number;
  just_finished?: boolean;
}

export interface BookCreatePayload {
  title: string;
  author?: string | null;
  status?: BookStatus;
  total_pages?: number;
  current_page?: number;
  rating?: number | null;
  cover_url?: string | null;
  spine_color?: string;
  category?: string | null;
  favorite_quote?: string | null;
  notes?: string | null;
  started_at?: string | null;
  finished_at?: string | null;
}

export type BookUpdatePayload = Partial<BookCreatePayload>;

export interface BookProgressPayload {
  current_page?: number;
  delta_pages?: number;
  auto_finish?: boolean;
}

export interface LibrarySummary {
  total_books: number;
  reading_count: number;
  want_to_read_count: number;
  finished_count: number;
  paused_count: number;
  finished_this_year: number;
  total_pages_read: number;
  quotes_count: number;
  current_year: number;
}

export type VisionCategory =
  | 'career'
  | 'health'
  | 'travel'
  | 'hobby'
  | 'personal'
  | 'academic';

export interface VisionItem {
  id: number;
  title: string;
  affirmation: string | null;
  category: VisionCategory;
  target_year: number;
  image_url: string | null;
  accent_color: string;
  phase_id: number | null;
  phase_name: string | null;
  sort_order: number;
  is_achieved: boolean;
  created_at: string;
  updated_at: string;
}

export interface VisionItemCreatePayload {
  title: string;
  affirmation?: string | null;
  category?: VisionCategory;
  target_year?: number;
  image_url?: string | null;
  accent_color?: string;
  phase_id?: number | null;
  sort_order?: number;
  is_achieved?: boolean;
}

export type VisionItemUpdatePayload = Partial<VisionItemCreatePayload>;

export interface VisionSummary {
  year: number;
  total_items: number;
  achieved_count: number;
  progress_pct: number;
  available_years: number[];
  by_category: Record<string, number>;
}

export type BudgetEntryType = 'income' | 'expense' | 'saving' | 'subscription';
export type WishlistPriority = 'low' | 'medium' | 'high';
export type WishlistStatusFilter = 'all' | 'pending' | 'purchased';

export interface BudgetEntryItem {
  id: number;
  entry_date: string;
  entry_type: BudgetEntryType;
  category: string;
  title: string;
  amount: number;
  currency: string;
  is_recurring: boolean;
  billing_day: number | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface BudgetEntryCreatePayload {
  entry_date: string;
  entry_type: BudgetEntryType;
  category: string;
  title: string;
  amount: number;
  currency?: string;
  is_recurring?: boolean;
  billing_day?: number | null;
  notes?: string | null;
}

export type BudgetEntryUpdatePayload = Partial<BudgetEntryCreatePayload>;

export interface CategorySpendItem {
  category: string;
  amount: number;
  percentage: number;
  count: number;
}

export interface CashflowMonthPoint {
  year: number;
  month: number;
  label: string;
  income: number;
  outflow: number;
  saving: number;
}

export interface FinanceSummary {
  year: number;
  month: number;
  month_label: string;
  currency: string;
  total_income: number;
  total_expense: number;
  total_saving: number;
  total_subscription: number;
  net_balance: number;
  savings_rate_pct: number;
  category_breakdown: CategorySpendItem[];
  trend_6m: CashflowMonthPoint[];
  subscriptions: BudgetEntryItem[];
  subscriptions_monthly_total: number;
}

export interface WishlistItem {
  id: number;
  title: string;
  category: string;
  estimated_price: number | null;
  currency: string;
  priority: WishlistPriority;
  image_url: string | null;
  link_url: string | null;
  is_purchased: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface WishlistItemCreatePayload {
  title: string;
  category?: string;
  estimated_price?: number | null;
  currency?: string;
  priority?: WishlistPriority;
  image_url?: string | null;
  link_url?: string | null;
  is_purchased?: boolean;
  notes?: string | null;
}

export type WishlistItemUpdatePayload = Partial<WishlistItemCreatePayload>;

export interface WishlistSummary {
  total_items: number;
  pending_count: number;
  purchased_count: number;
  pending_estimated_total: number;
}

export interface WishlistListResponse {
  items: WishlistItem[];
  summary: WishlistSummary;
}

export interface UserPreferences {
  daily_water_target_ml: number;
  default_pomodoro_preset: PomodoroPreset;
  workout_days: WeekdayKey[];
  flex_energy_threshold: number;
  flex_sleep_threshold: number;
  flex_stress_threshold: number;
  flex_mode_enabled: boolean;
  theme_palette: ThemePalette;
  sound_effects_enabled: boolean;
}

export type UserPreferencesUpdatePayload = Partial<UserPreferences>;

export interface AnalyticsStudyDay {
  date: string;
  day_short: string;
  day_number: number;
  minutes: number;
}

export interface AnalyticsCourseShare {
  course_id: number | null;
  course_code: string;
  course_name: string;
  color_token: string;
  total_minutes: number;
  percent: number;
}

export interface AnalyticsCorrelationPoint {
  date: string;
  day_short: string;
  day_number: number;
  sleep_hours: number | null;
  energy_level: number | null;
  mood_score: number | null;
  stress_level: number | null;
}

export interface AnalyticsWorkoutMetrics {
  completed_count: number;
  planned_count: number;
  completion_rate: number;
  total_minutes: number;
  avg_rpe: number | null;
  by_type: WorkoutTypeBreakdown[];
}

export interface AnalyticsConsistencyMetrics {
  habit_completion_rate: number;
  habits_completed_total: number;
  habits_possible_total: number;
  hydration_target_rate: number;
  hydration_ok_days: number;
  avg_water_ml: number;
  target_water_ml: number;
}

export interface AnalyticsSummaryResponse {
  days_count: number;
  start_date: string;
  end_date: string;
  total_study_minutes: number;
  avg_daily_study_minutes: number;
  study_series: AnalyticsStudyDay[];
  by_course: AnalyticsCourseShare[];
  workouts: AnalyticsWorkoutMetrics;
  correlation_series: AnalyticsCorrelationPoint[];
  avg_sleep_hours: number | null;
  avg_energy_level: number | null;
  avg_mood_score: number | null;
  avg_stress_level: number | null;
  consistency: AnalyticsConsistencyMetrics;
}

export interface YearPixelDay {
  date: string;
  month: number;
  day: number;
  mood_score: number | null;
  mood_tag: string | null;
  habits_done: number;
  workout_done: boolean;
  focus_minutes: number;
  tasks_done: number;
  composite_level: number;
}

export interface YearInPixelsResponse {
  year: number;
  days_in_year: number;
  active_days_count: number;
  longest_active_streak: number;
  avg_mood_score: number | null;
  total_workouts: number;
  total_focus_minutes: number;
  days: YearPixelDay[];
}

export interface MonthlyPostcardResponse {
  year: number;
  month: number;
  month_label: string;
  total_focus_minutes: number;
  tasks_completed: number;
  habits_completed: number;
  workouts_completed: number;
  avg_sleep_hours: number | null;
  avg_mood_score: number | null;
  dominant_mood_tag: string | null;
  books_finished: number;
  pages_read: number;
  vision_achieved: number;
  total_saved_amount: number;
  highlight_quote: string | null;
  editorial_note: string;
}

export interface BackupPayload {
  app_name: string;
  app_version: string;
  schema_version: number;
  exported_at: string;
  table_counts: Record<string, number>;
  data: Record<string, Array<Record<string, unknown>>>;
}

export interface ImportBackupResponse {
  status: 'restored';
  restored_counts: Record<string, number>;
  total_records: number;
  message: string;
}

export interface BackupFileItem {
  filename: string;
  backup_date: string;
  size_bytes: number;
  size_human: string;
  created_at: string;
  is_manual: boolean;
  label?: string | null;
}

export interface BackupListResponse {
  backup_dir: string;
  retention_days: number;
  total_count: number;
  total_size_bytes: number;
  media_file_count?: number;
  media_total_bytes?: number;
  backups: BackupFileItem[];
}

export interface BackupRunResponse {
  status: 'created' | 'already_exists' | 'skipped';
  backup: BackupFileItem | null;
  pruned_count: number;
  message: string;
}

export interface WipeAllRequest {
  confirm: boolean;
  confirmation_text: string;
}

export interface WipeAllResponse {
  status: 'wiped';
  deleted_counts: Record<string, number>;
  remaining_counts: Record<string, number>;
  total_deleted: number;
  backup: BackupRunResponse | null;
  preferences: UserPreferences;
  message: string;
}

export interface OverviewResponse {
  target_date: string;
  active_phase: Phase | null;
  active_phase_days_remaining: number | null;
  active_phase_progress_percent: number;
  phases: Phase[];
  metrics: DailyMetrics;
  time_blocks: TimeBlockSummaryItem[];
  tasks: TaskItem[];
  habits: HabitWithStatus[];
  upcoming_exams: UpcomingExamSummary[];
  next_exam: UpcomingExamSummary | null;
  latest_mood: MoodEntry | null;
  latest_journal: JournalEntry | null;
  next_social_event: SocialEventItem | null;
  insights: InsightsResponse | null;
  preferences: UserPreferences | null;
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
  if (typeof window !== 'undefined' && window.location.port !== '5173') {
    return `${window.location.origin}/docs`;
  }
  return 'http://127.0.0.1:8000/docs';
}

export class ApiClient {
  private readonly baseUrl: string;

  constructor(baseUrl: string = DEFAULT_API_BASE) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  public async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const { body, timeoutMs = 8000, headers, signal: externalSignal, ...rest } = options;
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    const url = `${this.baseUrl}${normalizedPath}`;

    const controller = new AbortController();
    const onExternalAbort = (): void => controller.abort();
    if (externalSignal) {
      if (externalSignal.aborted) {
        controller.abort();
      } else {
        externalSignal.addEventListener('abort', onExternalAbort, { once: true });
      }
    }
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
        if (externalSignal?.aborted) {
          throw error;
        }
        throw new ApiError(408, 'Sunucu yanıt süresi aşıldı.', url);
      }
      throw new ApiError(
        0,
        'Backend API servisine ulaşılamıyor. FastAPI sunucusunun çalıştığından emin olun.',
        url
      );
    } finally {
      window.clearTimeout(timerId);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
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

/**
 * Upload an image file to the local offline FastAPI media storage (/api/v1/media/upload).
 */
export async function uploadMedia(
  file: File,
  category = 'media'
): Promise<MediaUploadResponse> {
  const url = `${getApiBaseUrl()}/media/upload`;
  const formData = new FormData();
  formData.append('file', file);
  if (category.trim()) {
    formData.append('category', category.trim());
  }

  const controller = new AbortController();
  const timerId = window.setTimeout(() => controller.abort(), 20000);

  try {
    const response = await fetch(url, {
      method: 'POST',
      body: formData,
      headers: {
        Accept: 'application/json',
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      let detail = `Görsel yüklenemedi (HTTP ${response.status})`;
      try {
        const errorJson = (await response.json()) as { detail?: unknown };
        if (typeof errorJson.detail === 'string') {
          detail = errorJson.detail;
        }
      } catch {
        // Varsayılan hata mesajını koru
      }
      throw new ApiError(response.status, detail, url);
    }

    return (await response.json()) as MediaUploadResponse;
  } catch (error: unknown) {
    if (error instanceof ApiError) {
      throw error;
    }
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new ApiError(408, 'Görsel yükleme zaman aşımına uğradı.', url);
    }
    throw new ApiError(
      0,
      'Medya yükleme servisine ulaşılamıyor. FastAPI sunucusunun çalıştığından emin olun.',
      url
    );
  } finally {
    window.clearTimeout(timerId);
  }
}

/**
 * Delete a locally uploaded media file by filename (/api/v1/media/{filename}).
 */
export async function deleteMedia(filename: string): Promise<MediaDeleteResponse> {
  return apiClient.delete<MediaDeleteResponse>(
    `/media/${encodeURIComponent(filename)}`
  );
}

export const personalOsApi = {
  // Sistem & Özet
  getHealth: (): Promise<HealthResponse> => apiClient.get<HealthResponse>('/health'),
  getOverview: (targetDate: string): Promise<OverviewResponse> =>
    apiClient.get<OverviewResponse>(
      `/system/overview?target_date=${encodeURIComponent(targetDate)}`
    ),
  getWeekStrip: (targetDate?: string): Promise<WeekStripResponse> =>
    apiClient.get<WeekStripResponse>(
      targetDate
        ? `/system/week-strip?target_date=${encodeURIComponent(targetDate)}`
        : '/system/week-strip'
    ),
  getBotanicalStatus: (targetDate?: string): Promise<BotanicalStatusResponse> =>
    apiClient.get<BotanicalStatusResponse>(
      targetDate
        ? `/system/botanical?target_date=${encodeURIComponent(targetDate)}`
        : '/system/botanical'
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
  createFocusSession: (
    payload: StudySessionCreatePayload
  ): Promise<StudySessionItem> =>
    apiClient.post<StudySessionItem>('/focus/sessions', payload),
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
  getMonthlyHabits: (
    year?: number,
    month?: number,
    includeArchived = false
  ): Promise<MonthlyHabitMatrixResponse> => {
    const params = new URLSearchParams();
    if (year !== undefined) params.set('year', String(year));
    if (month !== undefined) params.set('month', String(month));
    if (includeArchived) params.set('include_archived', 'true');
    const qs = params.toString();
    return apiClient.get<MonthlyHabitMatrixResponse>(
      qs ? `/habits/monthly?${qs}` : '/habits/monthly'
    );
  },
  toggleHabitDate: (
    habitId: number,
    logDate: string
  ): Promise<HabitWithStatus> =>
    apiClient.post<HabitWithStatus>(`/habits/${habitId}/toggle`, {
      log_date: logDate,
    }),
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

  // Modül 10–11: Haftalık Antrenmanlar & Performans Defteri
  getWorkoutsWeek: (startDate: string): Promise<WorkoutWeekResponse> =>
    apiClient.get<WorkoutWeekResponse>(
      `/wellness/workouts/week?start_date=${encodeURIComponent(startDate)}`
    ),
  generateDefaultWorkouts: (startDate: string): Promise<WorkoutGenerateResponse> =>
    apiClient.post<WorkoutGenerateResponse>(
      `/wellness/workouts/generate-default?start_date=${encodeURIComponent(startDate)}`
    ),
  getWorkoutStats: (days = 30): Promise<WorkoutStatsResponse> =>
    apiClient.get<WorkoutStatsResponse>(`/wellness/workouts/stats?days=${days}`),
  createWorkout: (payload: WorkoutCreatePayload): Promise<WorkoutItem> =>
    apiClient.post<WorkoutItem>('/wellness/workouts', payload),
  updateWorkout: (
    workoutId: number,
    payload: WorkoutUpdatePayload
  ): Promise<WorkoutItem> =>
    apiClient.patch<WorkoutItem>(`/wellness/workouts/${workoutId}`, payload),
  toggleWorkout: (workoutId: number): Promise<WorkoutItem> =>
    apiClient.patch<WorkoutItem>(`/wellness/workouts/${workoutId}/toggle`),
  deleteWorkout: (workoutId: number): Promise<void> =>
    apiClient.delete<void>(`/wellness/workouts/${workoutId}`),

  // Modül 12: Beslenme & Su Takibi
  getNutritionForDate: (targetDate: string): Promise<NutritionDayResponse> =>
    apiClient.get<NutritionDayResponse>(
      `/wellness/nutrition?date=${encodeURIComponent(targetDate)}`
    ),
  saveNutrition: (payload: NutritionCreatePayload): Promise<NutritionItem> =>
    apiClient.post<NutritionItem>('/wellness/nutrition', payload),
  deleteNutrition: (nutritionId: number): Promise<void> =>
    apiClient.delete<void>(`/wellness/nutrition/${nutritionId}`),
  getNutritionSummary: (endDate: string): Promise<NutritionSummaryResponse> =>
    apiClient.get<NutritionSummaryResponse>(
      `/wellness/nutrition/summary?end_date=${encodeURIComponent(endDate)}`
    ),

  // Modül 13: Uyku & Enerji Günlüğü (Biyometri)
  getBiometricForDate: (targetDate: string): Promise<BiometricItem | null> =>
    apiClient.get<BiometricItem | null>(
      `/wellness/biometrics?date=${encodeURIComponent(targetDate)}`
    ),
  upsertBiometric: (
    targetDate: string,
    payload: BiometricUpsertPayload
  ): Promise<BiometricItem> =>
    apiClient.request<BiometricItem>(
      `/wellness/biometrics/${encodeURIComponent(targetDate)}`,
      { method: 'PUT', body: payload }
    ),
  getBiometricTrend: (days = 14, endDate?: string): Promise<BiometricTrendResponse> =>
    apiClient.get<BiometricTrendResponse>(
      endDate
        ? `/wellness/biometrics/trend?days=${days}&end_date=${encodeURIComponent(endDate)}`
        : `/wellness/biometrics/trend?days=${days}`
    ),

  // Modül 14: Ruh Hali & Stres Takibi
  getMoods: (days = 14, endDate?: string): Promise<MoodHistoryResponse> =>
    apiClient.get<MoodHistoryResponse>(
      endDate
        ? `/journal/moods?days=${days}&end_date=${encodeURIComponent(endDate)}`
        : `/journal/moods?days=${days}`
    ),
  upsertMood: (targetDate: string, payload: MoodUpsertPayload): Promise<MoodEntry> =>
    apiClient.request<MoodEntry>(`/journal/moods/${encodeURIComponent(targetDate)}`, {
      method: 'PUT',
      body: payload,
    }),
  deleteMood: (moodId: number): Promise<void> =>
    apiClient.delete<void>(`/journal/moods/${moodId}`),

  // Modül 15: Sosyal & Hobi Alanı
  listSocialEvents: (
    category: 'all' | SocialCategory = 'all',
    upcomingOnly = false
  ): Promise<SocialEventItem[]> =>
    apiClient.get<SocialEventItem[]>(
      `/journal/social?category=${encodeURIComponent(category)}&upcoming_only=${upcomingOnly ? 'true' : 'false'}`
    ),
  createSocialEvent: (payload: SocialEventCreatePayload): Promise<SocialEventItem> =>
    apiClient.post<SocialEventItem>('/journal/social', payload),
  updateSocialEvent: (
    eventId: number,
    payload: SocialEventUpdatePayload
  ): Promise<SocialEventItem> =>
    apiClient.patch<SocialEventItem>(`/journal/social/${eventId}`, payload),
  toggleSocialEvent: (eventId: number): Promise<SocialEventItem> =>
    apiClient.patch<SocialEventItem>(`/journal/social/${eventId}/toggle`),
  deleteSocialEvent: (eventId: number): Promise<void> =>
    apiClient.delete<void>(`/journal/social/${eventId}`),

  // Modül 16: Hızlı Günlük & Beyin Boşaltma
  listJournalEntries: (
    entryType: 'all' | 'daily' | 'brain_dump' | 'weekly_review' = 'all',
    limit = 30,
    query = ''
  ): Promise<JournalEntry[]> => {
    const params = new URLSearchParams({
      entry_type: entryType,
      limit: String(limit),
    });
    if (query.trim()) {
      params.set('q', query.trim());
    }
    return apiClient.get<JournalEntry[]>(`/journal/entries?${params.toString()}`);
  },
  createJournalEntry: (payload: JournalCreatePayload): Promise<JournalEntry> =>
    apiClient.post<JournalEntry>('/journal/entries', payload),
  updateJournalEntry: (
    entryId: number,
    payload: JournalUpdatePayload
  ): Promise<JournalEntry> =>
    apiClient.patch<JournalEntry>(`/journal/entries/${entryId}`, payload),
  deleteJournalEntry: (entryId: number): Promise<void> =>
    apiClient.delete<void>(`/journal/entries/${entryId}`),

  // Modül 18: İlerleme Grafikleri & Analitik (+ v3.0 Yılın Pikselleri & Aylık Kartpostal)
  getAnalyticsSummary: (
    days = 30,
    endDate?: string
  ): Promise<AnalyticsSummaryResponse> =>
    apiClient.get<AnalyticsSummaryResponse>(
      endDate
        ? `/analytics/summary?days=${days}&end_date=${encodeURIComponent(endDate)}`
        : `/analytics/summary?days=${days}`
    ),
  getYearInPixels: (year?: number): Promise<YearInPixelsResponse> =>
    apiClient.get<YearInPixelsResponse>(
      year !== undefined
        ? `/analytics/year-in-pixels?year=${year}`
        : '/analytics/year-in-pixels'
    ),
  getMonthlyPostcard: (
    year?: number,
    month?: number
  ): Promise<MonthlyPostcardResponse> => {
    const params = new URLSearchParams();
    if (year !== undefined) params.set('year', String(year));
    if (month !== undefined) params.set('month', String(month));
    const qs = params.toString();
    return apiClient.get<MonthlyPostcardResponse>(
      qs ? `/analytics/monthly-postcard?${qs}` : '/analytics/monthly-postcard'
    );
  },

  // Modül 19: Akıllı Bildirimler & Esneme Modu
  getInsights: (targetDate?: string): Promise<InsightsResponse> =>
    apiClient.get<InsightsResponse>(
      targetDate
        ? `/insights/recommendations?date=${encodeURIComponent(targetDate)}`
        : '/insights/recommendations'
    ),

  // Modül 20: Tercihler, JSON Yedekleme, CSV Dışa Aktarma & Geri Yükleme
  getPreferences: (): Promise<UserPreferences> =>
    apiClient.get<UserPreferences>('/system/preferences'),
  updatePreferences: (
    payload: UserPreferencesUpdatePayload
  ): Promise<UserPreferences> =>
    apiClient.request<UserPreferences>('/system/preferences', {
      method: 'PUT',
      body: payload,
    }),
  exportBackupJson: (): Promise<BackupPayload> =>
    apiClient.get<BackupPayload>('/system/export?format=json'),
  getFullBackupBundleUrl: (): string => `${getApiBaseUrl()}/system/export/bundle`,
  getCsvExportUrl: (
    table: 'tasks' | 'workouts' | 'study_sessions' | 'mood_entries' | 'journal_entries'
  ): string => `${getApiBaseUrl()}/system/export/csv?table=${encodeURIComponent(table)}`,
  importBackupJson: (
    backup: { schema_version?: number; data: Record<string, Array<Record<string, unknown>>> }
  ): Promise<ImportBackupResponse> =>
    apiClient.post<ImportBackupResponse>('/system/import', backup),
  listDailyBackups: (): Promise<BackupListResponse> =>
    apiClient.get<BackupListResponse>('/system/backups'),
  createDailyBackupNow: (): Promise<BackupRunResponse> =>
    apiClient.post<BackupRunResponse>('/system/backups/now'),
  wipeAllData: (payload: WipeAllRequest): Promise<WipeAllResponse> =>
    apiClient.post<WipeAllResponse>('/system/wipe-all', payload),

  // Yerel Offline Medya Yükleme & Silme (v3.0)
  uploadMedia,
  deleteMedia,

  // Kişisel Kütüphane & Kültür Rafı (v3.0)
  getBooks: (filters?: {
    status?: BookStatus | '';
    category?: string;
    search?: string;
  }): Promise<BookItem[]> => {
    const params = new URLSearchParams();
    if (filters?.status) params.set('status', filters.status);
    if (filters?.category) params.set('category', filters.category);
    if (filters?.search?.trim()) params.set('search', filters.search.trim());
    const qs = params.toString();
    return apiClient.get<BookItem[]>(qs ? `/library/books?${qs}` : '/library/books');
  },
  getLibrarySummary: (): Promise<LibrarySummary> =>
    apiClient.get<LibrarySummary>('/library/summary'),
  createBook: (payload: BookCreatePayload): Promise<BookItem> =>
    apiClient.post<BookItem>('/library/books', payload),
  updateBook: (bookId: number, payload: BookUpdatePayload): Promise<BookItem> =>
    apiClient.request<BookItem>(`/library/books/${bookId}`, {
      method: 'PUT',
      body: payload,
    }),
  updateBookProgress: (
    bookId: number,
    payload: BookProgressPayload
  ): Promise<BookItem> =>
    apiClient.patch<BookItem>(`/library/books/${bookId}/progress`, payload),
  deleteBook: (bookId: number): Promise<void> =>
    apiClient.delete<void>(`/library/books/${bookId}`),

  // Yıllık Vizyon Panosu (v3.0)
  getVisionItems: (filters?: {
    year?: number;
    category?: VisionCategory | '';
    achieved?: boolean;
  }): Promise<VisionItem[]> => {
    const params = new URLSearchParams();
    if (filters?.year !== undefined) params.set('year', String(filters.year));
    if (filters?.category) params.set('category', filters.category);
    if (filters?.achieved !== undefined) {
      params.set('achieved', filters.achieved ? 'true' : 'false');
    }
    const qs = params.toString();
    return apiClient.get<VisionItem[]>(qs ? `/vision/items?${qs}` : '/vision/items');
  },
  getVisionSummary: (year?: number): Promise<VisionSummary> =>
    apiClient.get<VisionSummary>(
      year !== undefined ? `/vision/summary?year=${year}` : '/vision/summary'
    ),
  createVisionItem: (payload: VisionItemCreatePayload): Promise<VisionItem> =>
    apiClient.post<VisionItem>('/vision/items', payload),
  updateVisionItem: (
    itemId: number,
    payload: VisionItemUpdatePayload
  ): Promise<VisionItem> =>
    apiClient.request<VisionItem>(`/vision/items/${itemId}`, {
      method: 'PUT',
      body: payload,
    }),
  toggleVisionItem: (itemId: number): Promise<VisionItem> =>
    apiClient.patch<VisionItem>(`/vision/items/${itemId}/toggle`),
  reorderVisionItems: (orderedIds: number[]): Promise<VisionItem[]> =>
    apiClient.patch<VisionItem[]>('/vision/reorder', {
      ordered_ids: orderedIds,
    }),
  deleteVisionItem: (itemId: number): Promise<void> =>
    apiClient.delete<void>(`/vision/items/${itemId}`),

  // Bütçe, Abonelikler & Görselli İstek Listesi (v3.0)
  getFinanceEntries: (filters?: {
    year?: number;
    month?: number;
    entryType?: BudgetEntryType | '';
    category?: string;
  }): Promise<BudgetEntryItem[]> => {
    const params = new URLSearchParams();
    if (filters?.year !== undefined) params.set('year', String(filters.year));
    if (filters?.month !== undefined) params.set('month', String(filters.month));
    if (filters?.entryType) params.set('entry_type', filters.entryType);
    if (filters?.category?.trim()) params.set('category', filters.category.trim());
    const qs = params.toString();
    return apiClient.get<BudgetEntryItem[]>(
      qs ? `/finance/entries?${qs}` : '/finance/entries'
    );
  },
  getFinanceSummary: (year?: number, month?: number): Promise<FinanceSummary> => {
    const params = new URLSearchParams();
    if (year !== undefined) params.set('year', String(year));
    if (month !== undefined) params.set('month', String(month));
    const qs = params.toString();
    return apiClient.get<FinanceSummary>(
      qs ? `/finance/summary?${qs}` : '/finance/summary'
    );
  },
  createFinanceEntry: (
    payload: BudgetEntryCreatePayload
  ): Promise<BudgetEntryItem> =>
    apiClient.post<BudgetEntryItem>('/finance/entries', payload),
  updateFinanceEntry: (
    entryId: number,
    payload: BudgetEntryUpdatePayload
  ): Promise<BudgetEntryItem> =>
    apiClient.request<BudgetEntryItem>(`/finance/entries/${entryId}`, {
      method: 'PUT',
      body: payload,
    }),
  deleteFinanceEntry: (entryId: number): Promise<void> =>
    apiClient.delete<void>(`/finance/entries/${entryId}`),
  getWishlist: (filters?: {
    status?: WishlistStatusFilter;
    category?: string;
    priority?: WishlistPriority | '';
  }): Promise<WishlistListResponse> => {
    const params = new URLSearchParams();
    if (filters?.status) params.set('status', filters.status);
    if (filters?.category?.trim()) params.set('category', filters.category.trim());
    if (filters?.priority) params.set('priority', filters.priority);
    const qs = params.toString();
    return apiClient.get<WishlistListResponse>(
      qs ? `/finance/wishlist?${qs}` : '/finance/wishlist'
    );
  },
  getWishlistSummary: (): Promise<WishlistSummary> =>
    apiClient.get<WishlistSummary>('/finance/wishlist/summary'),
  createWishlistItem: (
    payload: WishlistItemCreatePayload
  ): Promise<WishlistItem> =>
    apiClient.post<WishlistItem>('/finance/wishlist', payload),
  updateWishlistItem: (
    itemId: number,
    payload: WishlistItemUpdatePayload
  ): Promise<WishlistItem> =>
    apiClient.request<WishlistItem>(`/finance/wishlist/${itemId}`, {
      method: 'PUT',
      body: payload,
    }),
  toggleWishlistItem: (itemId: number): Promise<WishlistItem> =>
    apiClient.patch<WishlistItem>(`/finance/wishlist/${itemId}/toggle`),
  deleteWishlistItem: (itemId: number): Promise<void> =>
    apiClient.delete<void>(`/finance/wishlist/${itemId}`),

  // Birleşik Global Arama (v3.0)
  globalSearch: (
    query: string,
    limit = 20,
    signal?: AbortSignal
  ): Promise<GlobalSearchResponse> =>
    apiClient.get<GlobalSearchResponse>(
      `/system/search?q=${encodeURIComponent(query)}&limit=${limit}`,
      signal ? { signal } : undefined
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
