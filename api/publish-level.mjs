import { publishLevel } from '../src/publish-level.server.mjs';

export const maxDuration = 15;

export function POST(request) {
  return publishLevel(request, {
    key: process.env.LEVELS_PUBLISH_KEY,
    githubToken: process.env.LEVELS_GITHUB_TOKEN,
  });
}

export const DELETE = POST;
