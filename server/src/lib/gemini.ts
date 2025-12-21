import { GoogleGenerativeAI } from '@google/generative-ai';
import { logger } from './logger.js';
import fs from 'fs';
import path from 'path';

// Use process.cwd() for CommonJS compatibility
const getPromptsDir = (): string => {
  // In production, prompts are at /app/server/prompts
  // In development, they're at ./prompts relative to server dir
  const possiblePaths = [
    path.join(process.cwd(), 'prompts'),
    path.join(process.cwd(), 'server', 'prompts'),
  ];
  
  for (const p of possiblePaths) {
    if (fs.existsSync(path.join(p, 'system.md'))) {
      return p;
    }
  }
  return possiblePaths[0];
};

interface NameSuggestion {
  name: string;
  domain: string;
  reasoning: string;
  score: number;
}

interface GenerationInput {
  businessType: string;
  industry: string;
  keywords: string[];
  preferences?: {
    style?: 'modern' | 'classic' | 'playful' | 'professional';
    length?: 'short' | 'medium' | 'long';
    includeNumbers?: boolean;
    tlds?: string[];
  };
}

let genAI: GoogleGenerativeAI | null = null;
let systemPrompt: string | null = null;

function getGenAI(): GoogleGenerativeAI {
  if (!genAI) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is required');
    }
    genAI = new GoogleGenerativeAI(apiKey);
  }
  return genAI;
}

function getSystemPrompt(): string {
  if (!systemPrompt) {
    const promptPath = path.join(__dirname, '../../prompts/system.md');
    systemPrompt = fs.readFileSync(promptPath, 'utf-8');
  }
  return systemPrompt;
}

export async function generateBusinessNames(input: GenerationInput): Promise<NameSuggestion[]> {
  const ai = getGenAI();
  const model = ai.getGenerativeModel({
    model: 'gemini-2.5-pro',
    generationConfig: {
      temperature: 0.9,
      topP: 0.95,
      topK: 40,
      maxOutputTokens: 8192,
      responseMimeType: 'application/json',
    },
  });

  const systemPromptText = getSystemPrompt();

  const userPrompt = `
## Business Details

**Business Type:** ${input.businessType}
**Industry:** ${input.industry}
**Keywords:** ${input.keywords.join(', ')}
${input.preferences?.style ? `**Style Preference:** ${input.preferences.style}` : ''}
${input.preferences?.length ? `**Name Length:** ${input.preferences.length}` : ''}
${input.preferences?.tlds?.length ? `**Preferred TLDs:** ${input.preferences.tlds.join(', ')}` : ''}
${input.preferences?.includeNumbers !== undefined ? `**Include Numbers:** ${input.preferences.includeNumbers ? 'Yes' : 'No'}` : ''}

Please generate 10 creative business name suggestions based on these criteria.
`;

  logger.debug({ input }, 'Generating business names with Gemini');

  try {
    const result = await model.generateContent([
      { text: systemPromptText },
      { text: userPrompt },
    ]);

    const response = result.response;
    const text = response.text();

    logger.debug({ responseLength: text.length }, 'Received Gemini response');

    // Parse JSON response - extract JSON from potential markdown code blocks
    let jsonText = text.trim();
    
    // Remove markdown code blocks if present
    const jsonMatch = jsonText.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (jsonMatch) {
      jsonText = jsonMatch[1].trim();
    }
    
    // Try to find JSON array if there's extra text
    const arrayMatch = jsonText.match(/\[[\s\S]*\]/);
    if (arrayMatch) {
      jsonText = arrayMatch[0];
    }

    let suggestions: NameSuggestion[];
    try {
      suggestions = JSON.parse(jsonText) as NameSuggestion[];
    } catch (parseError) {
      logger.error({ parseError, rawText: text.substring(0, 500), jsonText: jsonText.substring(0, 500) }, 'Failed to parse Gemini JSON response');
      throw parseError;
    }

    // Validate and sanitize
    return suggestions.map((s) => ({
      name: String(s.name || '').trim(),
      domain: String(s.domain || '').toLowerCase().trim(),
      reasoning: String(s.reasoning || '').trim(),
      score: Math.min(1, Math.max(0, Number(s.score) || 0.5)),
    }));
  } catch (error) {
    logger.error({ error }, 'Error generating business names');
    throw error;
  }
}
