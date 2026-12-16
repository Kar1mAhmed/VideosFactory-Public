// JSON-schema helpers for tool arguments, and the argument fragments several tools share.

export const obj = (properties: Record<string, unknown>, required: string[] = []) => ({ type: "object", properties, required, additionalProperties: false });
export const S = (description: string) => ({ type: "string", description });
export const N = (description: string) => ({ type: "number", description });

export const PROJECT = S("Project id, slug or exact name");
export const VERSION = { type: "integer", description: "A past version. Default: the current one." };
