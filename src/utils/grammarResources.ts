const coreResources = import.meta.glob([
  '/node_modules/@valueerror/ltjs-core/resources/**/*',
  '!/node_modules/@valueerror/ltjs-core/resources/languages/**',
  '!/node_modules/@valueerror/ltjs-core/resources/LICENSE',
], {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

const coreRawResources = import.meta.glob([
  '/node_modules/@valueerror/ltjs-core/resources/languages/**',
  '/node_modules/@valueerror/ltjs-core/resources/LICENSE',
], {
  eager: true,
  query: '?raw',
  import: 'default',
}) as Record<string, string>;

const ruResources = import.meta.glob('/node_modules/@valueerror/ltjs-lang-ru/resources/**/*', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

function toEntries(resources: Record<string, string>, prefix: string) {
  return Object.entries(resources).map(([path, url]) => ({
    name: path.slice(prefix.length),
    url,
  }));
}

const entries = [
  ...toEntries(coreResources, '/node_modules/@valueerror/ltjs-core/resources/'),
  ...Object.entries(coreRawResources).map(([path, content]) => ({
    name: path.slice('/node_modules/@valueerror/ltjs-core/resources/'.length),
    url: URL.createObjectURL(new Blob([content], { type: 'application/octet-stream' })),
  })),
  ...toEntries(ruResources, '/node_modules/@valueerror/ltjs-lang-ru/resources/'),
];

const directories: Record<string, string[]> = {};
for (const entry of entries) {
  const parts = entry.name.split('/');
  for (let i = 1; i < parts.length; i++) {
    const dir = parts.slice(0, i).join('/');
    const name = parts[i];
    (directories[dir] ||= []).push(name);
  }
}

export const LT_RESOURCE_ENTRIES = entries;
export const LT_RESOURCE_DIRECTORIES = directories;