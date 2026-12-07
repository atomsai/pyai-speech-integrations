import { APICallError, LoadAPIKeyError } from '@ai-sdk/provider';

export const DEFAULT_PYAI_BASE_URL = 'https://api.pyai.com/v1';

export type FetchFunction = typeof fetch;

export interface PyAIConfig {
  readonly provider: string;
  readonly baseURL: string;
  readonly apiKey?: string;
  readonly headers?: Record<string, string>;
  readonly fetch?: FetchFunction;
  readonly currentDate?: () => Date;
}

export function normalizeBaseUrl(baseURL?: string): string {
  const value = (baseURL ?? DEFAULT_PYAI_BASE_URL).trim();
  return value.replace(/\/+$/, '');
}

export function resolveApiKey(apiKey?: string): string {
  const fromOption = typeof apiKey === 'string' ? apiKey.trim() : '';
  if (fromOption) return fromOption;

  const fromEnv =
    typeof process !== 'undefined' && process.env
      ? (process.env.PYAI_API_KEY ?? '').trim()
      : '';
  if (fromEnv) return fromEnv;

  throw new LoadAPIKeyError({
    message:
      'PyAI API key is missing. Pass apiKey to createPyAI({ apiKey }) or set the PYAI_API_KEY environment variable.',
  });
}

export function buildHeaders(
  apiKey: string,
  baseHeaders?: Record<string, string>,
  requestHeaders?: Record<string, string | undefined>,
  extra?: Record<string, string>,
): Record<string, string> {
  const merged: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
  };
  if (baseHeaders) {
    for (const [k, v] of Object.entries(baseHeaders)) {
      if (v !== undefined) merged[k] = v;
    }
  }
  if (extra) {
    for (const [k, v] of Object.entries(extra)) {
      merged[k] = v;
    }
  }
  if (requestHeaders) {
    for (const [k, v] of Object.entries(requestHeaders)) {
      if (v !== undefined) merged[k] = v;
    }
  }
  return merged;
}

export function headersToRecord(headers: Headers): Record<string, string> {
  const record: Record<string, string> = {};
  headers.forEach((value, key) => {
    record[key.toLowerCase()] = value;
  });
  return record;
}

export async function createPyAIApiCallError(params: {
  url: string;
  requestBodyValues: unknown;
  response: Response;
}): Promise<APICallError> {
  const { url, requestBodyValues, response } = params;
  const responseHeaders = headersToRecord(response.headers);
  const responseBody = await response.text().catch(() => '');

  let parsed: unknown;
  let message = `PyAI API error (${response.status} ${response.statusText || 'Error'})`;
  if (responseBody) {
    try {
      parsed = JSON.parse(responseBody);
      if (parsed && typeof parsed === 'object') {
        const obj = parsed as Record<string, unknown>;
        const err = obj.error as Record<string, unknown> | undefined;
        if (err && typeof err.message === 'string' && err.message.trim()) {
          const code = typeof err.code === 'string' ? ` (${err.code})` : '';
          message = `${err.message}${code}`;
        } else if (typeof obj.detail === 'string' && obj.detail.trim()) {
          message = obj.detail;
        } else if (typeof obj.title === 'string' && obj.title.trim()) {
          message = obj.title;
        }
      }
    } catch {
      const trimmed = responseBody.trim();
      if (trimmed) message = `${message}: ${trimmed.slice(0, 300)}`;
    }
  }

  return new APICallError({
    message,
    url,
    requestBodyValues,
    statusCode: response.status,
    responseHeaders,
    responseBody,
    data: parsed,
  });
}
