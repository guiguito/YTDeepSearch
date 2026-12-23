import type { Activity } from '@/types';

const NAME = 'yt-deepsearch';

/** As one word for a shell, whatever is in the path. */
const quoted = (path: string) => (/^[A-Za-z]:\\/.test(path) ? `"${path}"` : `'${path.replaceAll("'", `'\\''`)}'`);
export const claudeCommand = (path: string) => `claude mcp add --transport stdio --scope user ${NAME} -- ${quoted(path)} mcp`;
export const configuration = (path: string) => JSON.stringify({ mcpServers: { [NAME]: { command: path, args: ['mcp'] } } }, null, 2);

const DID: Record<string, [string, string?]> = {
  search_library: ['searched your library', 'for'], read_transcript: ['read a transcript', 'of'], list_videos: ['listed your videos', 'with'], list_projects: ['listed your projects', 'with'],
  open_project: ['opened a project', 'called'], list_documents: ['listed your documents', 'with'], read_document: ['read a document', 'called'], list_highlights: ['read your highlights'],
  search_youtube: ['searched YouTube', 'for'], add_video: ['added a video', 'from'], create_project: ['created a project', 'called'], save_document: ['saved a document', 'called'],
};
export const did = ({ tool, detail }: Activity) => {
  const [what, link] = DID[tool] ?? [tool];
  return detail && link ? `${what} ${link} “${detail}”` : what;
};
