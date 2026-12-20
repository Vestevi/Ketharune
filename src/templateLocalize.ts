import type { Language } from './i18n';
import { trTemplate, trTemplateName } from './templateContent';
import { trTemplateSynopsis } from './templateData';
import { trTemplateCharacter } from './templateChars';
import { trTemplatePlace } from './templatePlaces';

type AnyRecord = Record<string, unknown>;

function localizeNode(lang: Language, node: AnyRecord): AnyRecord {
  const title = String(node.title ?? '');
  const synopsis = String(node.synopsis ?? '');
  const children = Array.isArray(node.children) ? (node.children as AnyRecord[]) : [];
  return {
    ...node,
    title,
    synopsis: trTemplateSynopsis(lang, synopsis),
    children: children.map((child) => localizeNode(lang, child)),
  };
}

function localizeCharacter(lang: Language, ch: AnyRecord): AnyRecord {
  return {
    ...ch,
    name: trTemplateCharacter(lang, String(ch.name ?? '')),
    role: trTemplateCharacter(lang, String(ch.role ?? '')),
    goal: trTemplateCharacter(lang, String(ch.goal ?? '')),
    need: trTemplateCharacter(lang, String(ch.need ?? '')),
    flaw: trTemplateCharacter(lang, String(ch.flaw ?? '')),
    fear: trTemplateCharacter(lang, String(ch.fear ?? '')),
    arc: trTemplateCharacter(lang, String(ch.arc ?? '')),
  };
}

function localizePlace(lang: Language, pl: AnyRecord): AnyRecord {
  return {
    ...pl,
    name: trTemplatePlace(lang, String(pl.name ?? '')),
    atmosphere: trTemplatePlace(lang, String(pl.atmosphere ?? '')),
    purpose: trTemplatePlace(lang, String(pl.purpose ?? '')),
    description: trTemplatePlace(lang, String(pl.description ?? '')),
  };
}

export function localizeTemplate(lang: Language, template: AnyRecord): AnyRecord {
  if (lang === 'ru') return template;
  const id = String(template.id ?? '');
  if (!id.startsWith('template_')) return template;
  const structure = Array.isArray(template.structure) ? (template.structure as AnyRecord[]) : [];
  const characters = Array.isArray(template.characters) ? (template.characters as AnyRecord[]) : [];
  const places = Array.isArray(template.places) ? (template.places as AnyRecord[]) : [];
  return {
    ...template,
    name: trTemplateName(lang, String(template.name ?? '')),
    description: trTemplate(lang, id, 'description', String(template.description ?? '')),
    structure: structure.map((node) => localizeNode(lang, node)),
    characters: characters.map((ch) => localizeCharacter(lang, ch)),
    places: places.map((pl) => localizePlace(lang, pl)),
  };
}