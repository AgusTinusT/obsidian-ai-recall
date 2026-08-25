import { requestUrl } from 'obsidian';

export interface AIResult {
  score: number;
  correct_points: string[];
  missing_points: string[];
  misconceptions: string[];
  feedback: string;
}

export async function evaluateAnswer(
  apiKey: string,
  apiUrl: string,
  modelName: string,
  noteContent: string,
  userAnswer: string
): Promise<AIResult> {
  const cleanApiUrl = apiUrl.replace(/\/$/, ""); // Remove trailing slash if any
  const endpoint = `${cleanApiUrl}/chat/completions`;

  const systemPrompt = `You are a semantic evaluator for an active recall application.
Compare the user's recall attempt (userAnswer) against the original note content (noteContent).
Identify correct points recalled, missing points, and misconceptions.
Assign a score from 0 to 5 based on the user's recall quality:
- 5: Perfect recall, covers all key points accurately.
- 4: Good recall, covers most key points with minor details missing.
- 3: Moderate recall, covers about half the points, or has minor inaccuracies.
- 2: Poor recall, missed critical points, or contains significant errors.
- 1: Very poor recall, only recalled a tiny fragment or highly inaccurate.
- 0: Completely failed to recall, or answer is completely unrelated.

Your response must be in JSON format matching this schema:
{
  "score": number, // integer 0-5
  "correct_points": string[], // points the user recalled correctly
  "missing_points": string[], // key points from the note that the user missed
  "misconceptions": string[], // incorrect assumptions or errors in the user's answer
  "feedback": string // 1-2 sentences constructive feedback in the language of the note/answer
}

You must return valid JSON. Do not include any markdown backticks in your response.`;

  const userPrompt = `[Original Note Content]
${noteContent}

[User Answer / Recall Attempt]
${userAnswer}`;

  try {
    const response = await requestUrl({
      url: endpoint,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: modelName,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        response_format: { type: "json_object" },
        temperature: 0.2,
      }),
    });

    if (response.status !== 200) {
      throw new Error(`API returned status ${response.status}: ${response.text}`);
    }

    const data = JSON.parse(response.text);
    const messageContent = data.choices?.[0]?.message?.content;
    if (!messageContent) {
      throw new Error("Invalid API response format");
    }

    const result = JSON.parse(messageContent) as AIResult;

    // Validate structure and type cast fields to be safe
    return {
      score: typeof result.score === 'number' ? Math.min(5, Math.max(0, Math.round(result.score))) : 0,
      correct_points: Array.isArray(result.correct_points) ? result.correct_points : [],
      missing_points: Array.isArray(result.missing_points) ? result.missing_points : [],
      misconceptions: Array.isArray(result.misconceptions) ? result.misconceptions : [],
      feedback: typeof result.feedback === 'string' ? result.feedback : "Penilaian selesai.",
    };
  } catch (error) {
    console.error("AI Evaluation failed: ", error);
    throw error;
  }
}
