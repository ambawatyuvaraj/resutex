import { describe, it, expect, vi } from 'vitest';
import type { LLMProvider } from './providers';
import { extractResumeJson, extractResumeJsonString } from './importPdf';

function fakeProvider(chat: LLMProvider['chat']): LLMProvider {
  return { id: 'fake', label: 'Fake', supportsPDF: false, chat };
}

const VALID_JSON = JSON.stringify({
  contact: { name: 'Grace Hopper', email: 'grace@navy.mil' },
  sections: [
    {
      title: 'Experience',
      kind: 'experience',
      entries: [{ title: 'Rear Admiral', bullets: ['Invented the compiler'] }],
    },
  ],
});

describe('extractResumeJsonString', () => {
  it('strips ```json fences and trims to the outer braces', () => {
    const wrapped = '```json\n{ "a": 1 }\n```';
    expect(extractResumeJsonString(wrapped)).toBe('{ "a": 1 }');
  });

  it('drops leading and trailing prose around the object', () => {
    expect(extractResumeJsonString('Sure! {"a":1} hope that helps')).toBe('{"a":1}');
  });
});

describe('extractResumeJson', () => {
  it('parses a valid JSON response into a ResumeJson', async () => {
    const chat = vi.fn().mockResolvedValue(VALID_JSON);
    const result = await extractResumeJson('Grace Hopper, grace@navy.mil', fakeProvider(chat));
    expect(result.contact.name).toBe('Grace Hopper');
    expect(chat).toHaveBeenCalledTimes(1);
  });

  it('parses JSON wrapped in markdown fences', async () => {
    const chat = vi.fn().mockResolvedValue('```json\n' + VALID_JSON + '\n```');
    const result = await extractResumeJson('some text', fakeProvider(chat));
    expect(result.contact.name).toBe('Grace Hopper');
  });

  it('repairs once when the first response is junk, then succeeds', async () => {
    const chat = vi
      .fn()
      .mockResolvedValueOnce('I cannot help with that, sorry.')
      .mockResolvedValueOnce(VALID_JSON);
    const result = await extractResumeJson('some text', fakeProvider(chat));
    expect(result.contact.name).toBe('Grace Hopper');
    expect(chat).toHaveBeenCalledTimes(2);
  });

  it('throws a helpful error when both attempts are invalid', async () => {
    const chat = vi.fn().mockResolvedValue('not json at all');
    await expect(extractResumeJson('text', fakeProvider(chat))).rejects.toThrow(/JSON|résumé|resume/i);
    expect(chat).toHaveBeenCalledTimes(2);
  });
});
