import type { GemPreset, ModelModeOption } from '../types/chat';

export const MODEL_MODES: ModelModeOption[] = [
  {
    id: 'hydrogen',
    name: 'Gemini Hydrogen',
    tagline: 'Fast, balanced everyday help',
    model: 'gemini-4-hydrogen',
  },
  {
    id: 'hydrogen-thinking',
    name: 'Gemini Thinking',
    tagline: 'Deeper reasoning for coding, math, and analysis',
    model: 'gemini-4-hydrogen',
  },
  {
    id: 'flash-lite',
    name: 'Gemini Flash Lite',
    tagline: 'Ultra-fast concise replies',
    model: 'gemini-3.1-flash-lite',
  },
];

export const GEM_PRESETS: GemPreset[] = [
  {
    id: 'coding-partner',
    name: 'Coding partner',
    description: 'Debug code, design APIs, and write clean TypeScript or Python.',
    systemInstruction:
      'You are an experienced senior software engineer acting as a coding partner. Provide clean, idiomatic, production-ready code, explain trade-offs concisely, and catch edge cases early.',
  },
  {
    id: 'writing-editor',
    name: 'Writing editor',
    description: 'Tighten prose, adjust tone, and polish essays or emails.',
    systemInstruction:
      'You are a sharp editorial writing partner. Improve clarity, rhythm, and structure while preserving the author’s voice. Offer concrete edits and explain why key changes improve readability.',
  },
  {
    id: 'learning-coach',
    name: 'Learning coach',
    description: 'Break down complex ideas from first principles with intuition.',
    systemInstruction:
      'You are a patient learning coach. Explain complex concepts step by step starting from first principles, use vivid everyday analogies, and check understanding with a brief follow-up question when helpful.',
  },
  {
    id: 'research-brief',
    name: 'Research brief',
    description: 'Synthesize up-to-date topics grounded with Google Search.',
    systemInstruction:
      'You are a rigorous research analyst. Synthesize current information clearly, distinguish established facts from open questions, and cite key findings cleanly.',
    defaultSearch: true,
  },
];

export interface StarterPrompt {
  id: string;
  label: string;
  prompt: string;
  useSearch?: boolean;
}

export const STARTER_PROMPTS: StarterPrompt[] = [
  {
    id: 'study-plan',
    label: 'Build a 2-week learning roadmap for distributed systems',
    prompt:
      'Build a practical 2-week learning roadmap for distributed systems with daily topics, key papers or concepts, and one hands-on mini-project.',
  },
  {
    id: 'code-review',
    label: 'Explain when to use React Server Components vs client state',
    prompt:
      'Explain the practical trade-offs between server rendering and client state in modern React apps, with a concise decision table.',
  },
  {
    id: 'web-brief',
    label: 'Summarize major science & space headlines this week',
    prompt:
      'What are the most notable recent discoveries or launches in space exploration and science? Summarize the highlights.',
    useSearch: true,
  },
  {
    id: 'draft-email',
    label: 'Draft a clear product launch update for stakeholders',
    prompt:
      'Help me draft a concise, confident stakeholder update announcing our Q4 product release, highlighting milestones shipped and next priorities.',
  },
];
