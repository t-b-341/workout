import type { SessionLog, TemplateId } from './types';

/** Today's session before anything is saved for it. Same id as the stored row it becomes. */
export function plannedSession(date: string, templateId: TemplateId): SessionLog {
  return {
    id: `${date}-${templateId}`,
    date,
    templateId,
    mode: 'standard',
    deload: false,
    watchFlags: [],
    sessionType: 'standard',
  };
}
