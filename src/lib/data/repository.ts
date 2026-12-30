import { isSupabaseConfigured } from "@/lib/supabase/config";
import * as localStore from "@/lib/data/local-store";
import * as supabaseStore from "@/lib/data/supabase-store";

function store() {
  return isSupabaseConfigured() ? supabaseStore : localStore;
}

export const getProfileById: typeof localStore.getProfileById = (...args) =>
  store().getProfileById(...args);
export const getProfileByEmail: typeof localStore.getProfileByEmail = (...args) =>
  store().getProfileByEmail(...args);
export const getProfileByUsername: typeof localStore.getProfileByUsername = (...args) =>
  store().getProfileByUsername(...args);
export const listProfiles: typeof localStore.listProfiles = (...args) =>
  store().listProfiles(...args);
export const listHubSummaries: typeof localStore.listHubSummaries = (...args) =>
  store().listHubSummaries(...args);
export const getHubMeta: typeof localStore.getHubMeta = (...args) =>
  store().getHubMeta(...args);
export const getHubBySlugOrId: typeof localStore.getHubBySlugOrId = (...args) =>
  store().getHubBySlugOrId(...args);
export const toggleScheduleTask: typeof localStore.toggleScheduleTask = (...args) =>
  store().toggleScheduleTask(...args);
export const toggleCurriculumLesson: typeof localStore.toggleCurriculumLesson = (...args) =>
  store().toggleCurriculumLesson(...args);
export const createHub: typeof localStore.createHub = (...args) =>
  store().createHub(...args);
export const updateHub: typeof localStore.updateHub = (...args) =>
  store().updateHub(...args);
export const deleteHub: typeof localStore.deleteHub = (...args) =>
  store().deleteHub(...args);
export const rescheduleHub: typeof localStore.rescheduleHub = (...args) =>
  store().rescheduleHub(...args);
export const mutateSchedule: typeof localStore.mutateSchedule = (...args) =>
  store().mutateSchedule(...args);
export const mutateCurriculum: typeof localStore.mutateCurriculum = (...args) =>
  store().mutateCurriculum(...args);
export const listQuizzes: typeof localStore.listQuizzes = (...args) =>
  store().listQuizzes(...args);
export const createQuizBank: typeof localStore.createQuizBank = (...args) =>
  store().createQuizBank(...args);
export const updateQuizProgress: typeof localStore.updateQuizProgress = (...args) =>
  store().updateQuizProgress(...args);
export const listTemplates: typeof localStore.listTemplates = (...args) =>
  store().listTemplates(...args);
export const getTemplateBySlugOrId: typeof localStore.getTemplateBySlugOrId = (...args) =>
  store().getTemplateBySlugOrId(...args);
export const cloneTemplateToUser: typeof localStore.cloneTemplateToUser = (...args) =>
  store().cloneTemplateToUser(...args);
export const clonePublicHubToUser: typeof localStore.clonePublicHubToUser = (...args) =>
  store().clonePublicHubToUser(...args);
export const getAdminOverview: typeof localStore.getAdminOverview = (...args) =>
  store().getAdminOverview(...args);
export const adminUpdateUser: typeof localStore.adminUpdateUser = (...args) =>
  store().adminUpdateUser(...args);
export const adminCreateTemplate: typeof localStore.adminCreateTemplate = (...args) =>
  store().adminCreateTemplate(...args);
export const adminUpdateTemplate: typeof localStore.adminUpdateTemplate = (...args) =>
  store().adminUpdateTemplate(...args);
export const adminDeleteTemplate: typeof localStore.adminDeleteTemplate = (...args) =>
  store().adminDeleteTemplate(...args);
