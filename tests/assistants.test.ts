import { expect, test } from 'vitest';
import { claudeCommand, configuration, did } from '@/lib/assistants';

test('any path survives the shell and JSON', () => {
  expect(claudeCommand("/Users/o'neil/My App/yt")).toMatch(/ -- '\/Users\/o'\\''neil\/My App\/yt' mcp$/);
  expect(claudeCommand('C:\\Program Files\\YT\\yt.exe')).toMatch(/ -- "C:\\Program Files\\YT\\yt\.exe" mcp$/);
  expect(JSON.parse(configuration('C:\\a b\\yt.exe')).mcpServers['yt-deepsearch'].command).toBe('C:\\a b\\yt.exe');
});

test('activity reads as a sentence', () => {
  expect(did({ at: 0, client: 'Claude', tool: 'save_document', detail: 'Bread' })).toBe('saved a document called “Bread”');
  expect(did({ at: 0, client: 'Claude', tool: 'list_projects', detail: '' })).toBe('listed your projects');
});
