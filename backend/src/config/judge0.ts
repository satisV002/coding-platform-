import axios, { AxiosError } from 'axios';
import { config } from './env';
import { logger } from '../utils/logger';

const judge0 = axios.create({
  baseURL: config.JUDGE0_URL,
  headers: {
    'x-rapidapi-key': config.JUDGE0_KEY,
    'x-rapidapi-host': 'judge0-ce.p.rapidapi.com',
    'content-type': 'application/json',
  },
});

export const submitBatch = async (submissions: any[]) => {
  try {
    const response = await judge0.post('/submissions/batch?base64_encoded=true', { submissions });
    logger.info(`Judge0 batch submission successful, tokens: ${JSON.stringify(response.data)}`);
    return response;
  } catch (error) {
    const err = error as AxiosError;
    logger.error(`Judge0 batch submission failed: ${err.message}, Status: ${err.response?.status}, Data: ${JSON.stringify(err.response?.data)}`);
    throw new Error(`Judge0 batch submission failed: ${err.message}`);
  }
};

export const pollResults = async (tokens: string[]) => {
  try {
    const response = await judge0.get(`/submissions/batch?tokens=${tokens.join(',')}&base64_encoded=true`);
    const results = response.data.submissions.map((sub: any) => ({
      ...sub,
      stdout: sub.stdout ? Buffer.from(sub.stdout, 'base64').toString() : '',
      stderr: sub.stderr ? Buffer.from(sub.stderr, 'base64').toString() : '',
      expected_output: sub.expected_output ? Buffer.from(sub.expected_output, 'base64').toString() : '',
    }));
    logger.info(`Judge0 polling successful for tokens: ${tokens.join(',')}`);
    return results;
  } catch (error) {
    const err = error as AxiosError;
    logger.error(`Judge0 polling failed: ${err.message}, Status: ${err.response?.status}, Data: ${JSON.stringify(err.response?.data)}`);
    throw new Error(`Judge0 polling failed: ${err.message}`);
  }
};

export default judge0;