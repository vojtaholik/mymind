import { z } from "zod";

// Result types for skill execution
export const SkillResultSchema = z.discriminatedUnion("success", [
	z.object({
		success: z.literal(true),
		data: z.unknown(),
		message: z.string().optional(),
	}),
	z.object({
		success: z.literal(false),
		error: z.string(),
	}),
]);

export type SkillResult<T = unknown> =
	| { success: true; data: T; message?: string }
	| { success: false; error: string };

// Skill definition interface
export interface Skill<TParams extends z.ZodTypeAny = z.ZodTypeAny, TResult = unknown> {
	/** Unique name for the skill (used in CLI) */
	name: string;
	/** Human-readable description */
	description: string;
	/** Zod schema for parameter validation */
	parameters: TParams;
	/** Execute the skill */
	execute: (params: z.infer<TParams>) => Promise<SkillResult<TResult>>;
}

// Skill registry type
export type SkillRegistry = Map<string, Skill>;

// Helper to create a skill with proper typing
export function defineSkill<TParams extends z.ZodTypeAny, TResult>(
	skill: Skill<TParams, TResult>,
): Skill<TParams, TResult> {
	return skill;
}

// Tool format for Claude Code (JSON Schema format)
export interface ClaudeToolSchema {
	name: string;
	description: string;
	input_schema: {
		type: "object";
		properties: Record<string, unknown>;
		required?: string[];
	};
}

// Convert skill to Claude tool format using zod's toJsonSchema
export function skillToClaudeTool(skill: Skill): ClaudeToolSchema {
	// Use zod v4's built-in JSON schema conversion
	const jsonSchema = z.toJSONSchema(skill.parameters);

	return {
		name: skill.name,
		description: skill.description,
		input_schema: {
			type: "object",
			properties: (jsonSchema as { properties?: Record<string, unknown> }).properties ?? {},
			required: (jsonSchema as { required?: string[] }).required,
		},
	};
}
