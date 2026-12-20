import type { Project } from '../types/index.ts';
import { t, type Language } from '../i18n.ts';

export interface AssembledProjectContext {
  autoContext: string;
  effectiveContext: string;
  strictRules: string;
  isCustomized: boolean;
  hasStrictRules: boolean;
  combinedBlock: string;
  charCount: number;
  estTokens: number;
}

/**
 * Builds a clean, structured summary of the project's premise, theme, conflict,
 * characters, places, and artifacts so the AI keeps names and facts consistent.
 */
export function buildAutoProjectContext(project: Project, lang: Language): string {
  const parts: string[] = [];

  if (project.title?.trim()) {
    parts.push(`${t(lang, 'Проект')}: ${project.title.trim()}`);
  }
  if (project.premise?.trim()) {
    parts.push(`${t(lang, 'Замысел')}: ${project.premise.trim()}`);
  }
  if (project.theme?.trim()) {
    parts.push(`${t(lang, 'Тема')}: ${project.theme.trim()}`);
  }
  if (project.conflict?.trim()) {
    parts.push(`${t(lang, 'Конфликт')}: ${project.conflict.trim()}`);
  }

  if (project.characters?.length) {
    const lines = project.characters.slice(0, 20).map((c) => {
      const details: string[] = [];
      if (c.goal?.trim()) details.push(`${t(lang, 'цель')}: ${c.goal.trim()}`);
      if (c.flaw?.trim()) details.push(`${t(lang, 'слабость')}: ${c.flaw.trim()}`);
      if (c.voice?.trim()) details.push(`${t(lang, 'речь')}: ${c.voice.trim()}`);
      if (c.relations?.trim()) details.push(`${t(lang, 'связи')}: ${c.relations.trim()}`);
      const rolePart = c.role?.trim() ? ` (${c.role.trim()})` : '';
      return `- ${c.name || '?'}${rolePart}${details.length ? ': ' + details.join('; ') : ''}`;
    });
    parts.push(`${t(lang, 'Персонажи')}:\n${lines.join('\n')}`);
  }

  if (project.places?.length) {
    const lines = project.places.slice(0, 12).map((pl) => {
      const desc = [pl.atmosphere?.trim(), pl.description?.trim()].filter(Boolean).join(' — ');
      return `- ${pl.name || '?'}${desc ? ': ' + desc : ''}`;
    });
    parts.push(`${t(lang, 'Локации')}:\n${lines.join('\n')}`);
  }

  if (project.artifacts?.length) {
    const lines = project.artifacts.slice(0, 10).map((ar) => {
      const desc = [ar.kind?.trim(), ar.significance?.trim(), ar.description?.trim()].filter(Boolean).join(' — ');
      return `- ${ar.name || '?'}${desc ? ': ' + desc : ''}`;
    });
    parts.push(`${t(lang, 'Артефакты и детали')}:\n${lines.join('\n')}`);
  }

  return parts.join('\n\n');
}

/**
 * Produces the exact project context block and non-alterable rules sent to the AI,
 * giving the user full transparency and control over what the model receives.
 */
export function assembleProjectContext(project: Project | null, lang: Language): AssembledProjectContext {
  if (!project) {
    return {
      autoContext: '',
      effectiveContext: '',
      strictRules: '',
      isCustomized: false,
      hasStrictRules: false,
      combinedBlock: '',
      charCount: 0,
      estTokens: 0,
    };
  }

  const autoContext = buildAutoProjectContext(project, lang);
  const custom = (project.aiCustomContext ?? '').trim();
  const isCustomized = custom.length > 0;
  const effectiveContext = isCustomized ? custom : autoContext;
  const strictRules = (project.aiStrictRules ?? '').trim();
  const hasStrictRules = strictRules.length > 0;

  const sections: string[] = [];
  if (effectiveContext) {
    sections.push(`${t(lang, 'Контекст проекта')}:\n${effectiveContext}`);
  }
  if (hasStrictRules) {
    sections.push(
      `${t(lang, 'СТРОГИЕ ПРАВИЛА ПРОЕКТА (НЕ ИЗМЕНЯТЬ И НЕ НАРУШАТЬ)')}:\n${strictRules}`,
    );
  }

  const combinedBlock = sections.join('\n\n');
  const charCount = combinedBlock.length;
  // Conservative estimate for multilingual text (Cyrillic/CJK averages ~2.5-3.2 chars/token)
  const estTokens = charCount > 0 ? Math.max(1, Math.ceil(charCount / 3)) : 0;

  return {
    autoContext,
    effectiveContext,
    strictRules,
    isCustomized,
    hasStrictRules,
    combinedBlock,
    charCount,
    estTokens,
  };
}
