import dotenv from 'dotenv';
dotenv.config({ path: '../.env' });
import { mlService } from './src/services/ml.service.js';

async function test() {
  console.log('GROQ Key:', process.env.GROQ_API_KEY || process.env.GROQ);
  console.log('Testing Groq fallback for AI Drafting...');
  try {
    const draft = await mlService.generateTaskDraft('Need someone to vote on which thumbnail looks better for a youtube gaming video');
    console.log('\n--- SUCCESS! AI Draft Generated ---\n');
    console.log(JSON.stringify(draft, null, 2));
  } catch (err: any) {
    console.error('Test failed:', err.response?.data || err);
  }
}

test();
