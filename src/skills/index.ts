import {
  type Skill,
  type SkillRegistry,
  skillToClaudeTool,
  type ClaudeToolSchema,
} from "./types";
import { saveBookmark } from "./save-bookmark";
import { saveNote } from "./save-note";
import { saveImage } from "./save-image";
import { search } from "./search";
import { listItems } from "./list-items";
import { addTags } from "./add-tags";
import { setTags } from "./set-tags";
import { deleteItem } from "./delete-item";

// Register all skills
const skills: Skill[] = [
  saveBookmark,
  saveNote,
  saveImage,
  search,
  listItems,
  addTags,
  setTags,
  deleteItem,
];

// Create skill registry
export const skillRegistry: SkillRegistry = new Map(
  skills.map((skill) => [skill.name, skill])
);

// Get a skill by name
export function getSkill(name: string): Skill | undefined {
  return skillRegistry.get(name);
}

// List all available skills
export function listSkills(): string[] {
  return Array.from(skillRegistry.keys());
}

// Get all skills as Claude tool schemas
export function getToolSchemas(): ClaudeToolSchema[] {
  return skills.map(skillToClaudeTool);
}

// Execute a skill by name
export async function executeSkill(
  name: string,
  params: unknown
): Promise<{ success: boolean; result?: unknown; error?: string }> {
  const skill = getSkill(name);

  if (!skill) {
    return {
      success: false,
      error: `Unknown skill: ${name}. Available skills: ${listSkills().join(
        ", "
      )}`,
    };
  }

  // Validate parameters
  const parsed = skill.parameters.safeParse(params);
  if (!parsed.success) {
    return {
      success: false,
      error: `Invalid parameters: ${parsed.error.message}`,
    };
  }

  // Execute skill
  const result = await skill.execute(parsed.data);
  return {
    success: result.success,
    result: result.success ? result.data : undefined,
    error: result.success ? undefined : result.error,
  };
}

// Export individual skills
export { saveBookmark } from "./save-bookmark";
export { saveNote } from "./save-note";
export { saveImage } from "./save-image";
export { search } from "./search";
export { listItems } from "./list-items";
export { addTags } from "./add-tags";
export { setTags } from "./set-tags";
export { deleteItem } from "./delete-item";

// Export types
export type { Skill, SkillResult, ClaudeToolSchema } from "./types";
