import { fetch as expoFetch } from 'expo/fetch';
import { Platform } from 'react-native';
import { EDUCATION_API_BASE_URL, ApiClient } from '@/src/services/api-client';

export interface ScholarshipCategory {
  category_id: number;
  category_code: string;
  category_name: string;
  display_order: number;
  program_count: number;
}

export interface ApplicationPeriod {
  application_period_id: number;
  period_code: string;
  academic_year: string;
  term: string;
  opening_date: string;
  closing_date: string;
  maximum_slots?: number | null;
  status: string;
}

export interface ScholarshipBenefit {
  benefit_type_id: number;
  benefit_code: string;
  benefit_name: string;
  amount: number;
  amount_basis: string;
  calculation_method: string;
}

export interface ScholarshipEligibilityRequirement {
  eligibility_id: number;
  criteria_code: string;
  criteria_name: string;
  criteria_type: string;
  description: string;
  condition_operator: string;
  condition_value: string;
  display_requirement: string;
  is_required: boolean;
}

export interface ScholarshipRequiredDocument {
  document_requirement_id: number;
  program_document_id?: number;
  document_code: string;
  document_name: string;
  description: string;
  requirement_level: string;
  instructions: string;
}

export interface ScholarshipProgram {
  program_id: number;
  program_code: string;
  program_name: string;
  category_id: number;
  category_name: string;
  description: string;
  program_status: string;
  matching_status: string;
  eligibility_requirement_count?: number;
  required_document_count?: number;
  application_period?: ApplicationPeriod | null;
  application_periods?: ApplicationPeriod[];
  eligibility_requirements?: ScholarshipEligibilityRequirement[];
  required_documents?: ScholarshipRequiredDocument[];
  benefits?: ScholarshipBenefit[];
}

export interface MatchingOption {
  option_id: number;
  option_value: string;
  option_label: string;
  display_order: number;
}

export interface ProgramMapping {
  program_id: number;
  question_role: 'Eligibility' | 'Supporting';
  program_eligibility_id?: number | null;
}

export interface MatchingQuestion {
  question_id: number;
  question_key: string;
  question_text: string;
  question_type: 'SingleSelect' | 'Number' | 'YesNo' | 'Text';
  helper_text?: string | null;
  resolved_display_order: number;
  display_order: number;
  options: MatchingOption[];
  program_mappings: ProgramMapping[];
}

export interface CriterionItem {
  question_key: string;
  label: string;
  applicant_value: string;
  requirement_display: string;
  requirement: string;
  status: 'Passed' | 'Not Met' | 'Incomplete' | 'Informational';
  result?: 'Passed' | 'Not Met' | 'Incomplete' | 'Informational';
  message: string;
}

export interface EvaluatedProgram {
  rank: number;
  is_top_match: boolean;
  program_id: number;
  program_code: string;
  program_name: string;
  category_name?: string;
  description: string;
  match_score: number;
  score_status: string;
  eligibility_status: 'Eligible' | 'Not Eligible' | 'Incomplete';
  availability_status: string;
  criteria: CriterionItem[];
  rag_explanation?: string;
  current_application_period?: ApplicationPeriod | null;
}

export interface PreScreenSummary {
  total_programs: number;
  eligible_count: number;
  incomplete_count: number;
  not_eligible_count: number;
  configuration_error_count: number;
}

export interface PreScreenResponse {
  summary: PreScreenSummary;
  programs: EvaluatedProgram[];
}

import { AuthService } from '@/src/services/auth-service';

export interface SubmitApplicationResult {
  application_id: number;
  application_code: string;
  application_status: string;
  submitted_at: string;
  program_name: string;
  academic_year: string;
  term: string;
}

export async function fetchScholarshipCategories(): Promise<ScholarshipCategory[]> {
  try {
    const data = await ApiClient.get<{ data: ScholarshipCategory[] }>('/scholarship-programs/categories', {
      subsystem: 'education',
    });
    return data?.data || [];
  } catch {
    return [];
  }
}

export async function fetchScholarshipPrograms(categoryId?: number): Promise<ScholarshipProgram[]> {
  try {
    const params = categoryId ? { category_id: categoryId } : undefined;
    const data = await ApiClient.get<{ data: ScholarshipProgram[] }>('/scholarship-programs', {
      subsystem: 'education',
      params,
    });
    return data?.data || [];
  } catch {
    return [];
  }
}

export async function getScholarshipProgramDetails(programId: number): Promise<ScholarshipProgram | null> {
  try {
    const data = await ApiClient.get<{ data: ScholarshipProgram }>(`/scholarship-programs/${programId}`, {
      subsystem: 'education',
    });
    return data?.data || null;
  } catch {
    return null;
  }
}

export async function fetchPublicMatchingQuestions(educationLevel: string): Promise<MatchingQuestion[]> {
  try {
    const data = await ApiClient.get<{ data: MatchingQuestion[] }>('/scholarship-matching/questions', {
      subsystem: 'education',
      params: { education_level: educationLevel },
    });
    return data?.data || [];
  } catch {
    return [];
  }
}

export async function fetchMatchingEducationLevels(): Promise<string[]> {
  try {
    const data = await ApiClient.get<{ data: { programs: any[] } }>('/scholarship-matching/programs', {
      subsystem: 'education',
    });
    if (data?.data?.programs) {
      const levelsSet = new Set<string>();
      data.data.programs.forEach((prog: any) => {
        const isProgramActive = prog.program_status === 'Active';
        const isMatchingActive = prog.matching_status === 'Active';
        const hasQuestions = (prog.matching_question_count || 0) > 0;

        if (isProgramActive && isMatchingActive && hasQuestions) {
          if (Array.isArray(prog.education_levels) && prog.education_levels.length > 0) {
            prog.education_levels.forEach((lvl: any) => {
              if (lvl.level_name) levelsSet.add(lvl.level_name);
            });
          } else if (prog.category?.category_name) {
            levelsSet.add(prog.category.category_name);
          }
        }
      });
      if (levelsSet.size > 0) {
        return Array.from(levelsSet);
      }
    }
  } catch (err) {
    console.error('[ScholarshipProgramApi] fetchMatchingEducationLevels error:', err);
  }
  return ['Senior High School', 'Tertiary', 'Continuing Education/Vocational'];
}

export async function submitPreScreen(
  educationLevel: string,
  answers: Record<string, string>
): Promise<PreScreenResponse> {
  try {
    const data = await ApiClient.post<{ data: PreScreenResponse }>(
      '/scholarship-matching/pre-screen',
      { education_level: educationLevel, answers },
      { subsystem: 'education' }
    );
    return data?.data || { summary: { total_programs: 0, eligible_count: 0, incomplete_count: 0, not_eligible_count: 0, configuration_error_count: 0 }, programs: [] };
  } catch (err) {
    console.error('[ScholarshipProgramApi] submitPreScreen error:', err);
    throw err;
  }
}

export async function submitNewScholarshipApplication(
  formData: FormData
): Promise<SubmitApplicationResult> {
  const postUrl = '/scholarship-applications/citizen/submit';
  if (__DEV__) {
    console.log('[NewApplication] request started =', new Date().toISOString());
  }

  try {
    const fetchStartTime = Date.now();
    const data = await ApiClient.post<{ data: SubmitApplicationResult }>(
      postUrl,
      formData,
      { subsystem: 'education', timeoutMs: 35000 }
    );
    const fetchDuration = Date.now() - fetchStartTime;
    if (__DEV__) {
      console.log('[NewApplication] ApiClient.post resolved in', fetchDuration, 'ms');
    }

    if (!data?.data) {
      throw new Error('Server returned an unexpected response format.');
    }

    return data.data;
  } catch (err: any) {
    if (__DEV__) {
      console.error('[NewApplication] submit error caught:', err);
    }
    throw err;
  } finally {
    if (__DEV__) {
      console.log('[NewApplication] submitNewScholarshipApplication finally block executed');
    }
  }
}

