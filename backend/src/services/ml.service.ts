import axios from 'axios';
import crypto from 'crypto';
import prisma from '../db.js';

const ML = axios.create({
  baseURL: process.env.ML_SERVICE_URL ?? 'http://localhost:8001',
  timeout: 30000,
});

async function logInference(modelName: string, inputText: string, output: object) {
  try {
    const inputHash = crypto.createHash('sha256').update(inputText).digest('hex');
    await prisma.mLInferenceLog.upsert({
      where: { input_hash: inputHash },
      update: { output_json: JSON.stringify(output) },
      create: {
        model_name: modelName,
        input_hash: inputHash,
        input_text: inputText,
        output_json: JSON.stringify(output),
      },
    });
  } catch (err) {
    console.error('Failed to log inference:', err);
  }
}

export const mlService = {
  async generateTaskDraft(brief: string) {
    try {
      const { data } = await ML.post('/task/generate', { brief });
      await logInference('task_generation', brief, data);
      return data as {
        title: string;
        description: string;
        type: string;
        tags: string[];
        suggested_sol_reward: number;
        max_submissions: number;
      };
    } catch (err) {
      const groqKey = process.env.GROQ_API_KEY || process.env.GROQ;
      if (groqKey) {
        console.log('Local ML service failed. Falling back to Groq API for task draft.');
        const res = await axios.post(
          'https://api.groq.com/openai/v1/chat/completions',
          {
            model: 'qwen/qwen3.8-27b',
            response_format: { type: 'json_object' },
            messages: [
              {
                role: 'system',
                content: `You are an AI assistant helping a user draft a microtask for a decentralized workforce platform. Output MUST be valid JSON with the following schema:
{
  "title": "String (catchy title)",
  "description": "String (clear instructions)",
  "type": "THUMBNAIL_VOTE",
  "tags": ["Array", "of", "strings"],
  "suggested_sol_reward": 0.05,
  "max_submissions": 100
}`
              },
              { role: 'user', content: brief }
            ]
          },
          { headers: { Authorization: `Bearer ${groqKey}` } }
        );
        
        const content = res.data.choices[0].message.content;
        const parsed = JSON.parse(content);
        await logInference('groq_task_generation', brief, parsed);
        return parsed;
      }
      throw err;
    }
  },

  async streamTaskDraft(brief: string) {
    const response = await ML.post('/task/generate/stream', { brief }, { responseType: 'stream' });
    return response.data;
  },

  async scoreImages(imageUrls: string[], taskDesc: string) {
    const { data } = await ML.post('/vision/score-batch', {
      image_urls: imageUrls,
      task_description: taskDesc,
    });
    await logInference('vision_score', taskDesc, data);
    return data as Array<{ url: string; score: number; is_relevant: boolean }>;
  },

  async matchWorkers(taskDescription: string) {
    const { data } = await ML.post('/match/workers', {
      task_description: taskDescription,
      limit: 20,
    });
    return data as Array<{ id: number; username: string; similarity: number }>;
  },

  async moderateText(text: string) {
    try {
      const { data } = await ML.post('/moderate/text', { text });
      await logInference('moderation', text, data);
      return data as { is_toxic: boolean; confidence: number; action: 'approve' | 'flag' | 'block' };
    } catch (err) {
      const groqKey = process.env.GROQ_API_KEY || process.env.GROQ;
      if (groqKey) {
        console.log('Local ML service failed. Falling back to Groq API for moderation.');
        const res = await axios.post(
          'https://api.groq.com/openai/v1/chat/completions',
          {
            model: 'openai/gpt-oss-20b',
            response_format: { type: 'json_object' },
            messages: [
              {
                role: 'system',
                content: `You are a strict moderation AI. Determine if the text is toxic, hateful, or inappropriate. Output JSON: {"is_toxic": boolean, "confidence": number (0-1), "action": "approve" | "flag"}`
              },
              { role: 'user', content: text }
            ]
          },
          { headers: { Authorization: `Bearer ${groqKey}` } }
        );
        const parsed = JSON.parse(res.data.choices[0].message.content);
        await logInference('groq_moderation', text, parsed);
        return parsed;
      }
      throw err;
    }
  },

  async resolveDispute(task: object, reason: string) {
    const { data } = await ML.post('/dispute/resolve', { task, worker_reason: reason });
    await logInference('dispute_resolution', reason, data);
    return data as { verdict: string; confidence: number; reasoning: string };
  },

  async extractTags(description: string) {
    try {
      const { data } = await ML.post('/ner/tags', { text: description });
      return data as { skills: string[]; entities: string[]; all_tags: string[] };
    } catch (err) {
      const groqKey = process.env.GROQ_API_KEY || process.env.GROQ;
      if (groqKey) {
        console.log('Local ML service failed. Falling back to Groq API for NER tagging.');
        const res = await axios.post(
          'https://api.groq.com/openai/v1/chat/completions',
          {
            model: 'openai/gpt-oss-20b',
            response_format: { type: 'json_object' },
            messages: [
              {
                role: 'system',
                content: `Extract tags from the description. Output JSON: {"skills": ["string"], "entities": ["string"], "all_tags": ["string"]}`
              },
              { role: 'user', content: description }
            ]
          },
          { headers: { Authorization: `Bearer ${groqKey}` } }
        );
        const parsed = JSON.parse(res.data.choices[0].message.content);
        return parsed;
      }
      throw err;
    }
  },

  async embedText(text: string) {
    const { data } = await ML.post('/embed', { text });
    return data as { embedding: number[] };
  },
};
