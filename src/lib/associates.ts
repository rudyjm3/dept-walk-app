/**
 * A permanently deleted associate who has history keeps their record under this name, so
 * old assignments and numbers stay whole and every screen shows it in place of theirs.
 */
export const FORMER = "Former associate";
export const isFormer = (name: string) => name.trim().toLowerCase() === FORMER.toLowerCase();
