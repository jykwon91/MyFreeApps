/** The scheduled run holds a secret in a public repository: what keeps it there. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TOKEN_VARIABLE } from '../src/config/simApi';

const workflow = readFileSync(new URL('../../../../.github/workflows/sim-mygamingassistant.yml', import.meta.url), 'utf8')
  .replaceAll('\r\n', '\n');
const triggers = /^on:\n((?:[ #].*\n|\n)+)/m.exec(workflow)![1];

describe('the scheduled sim workflow', () => {
  it('starts only on its schedule or by hand, never for a pull request', () => {
    expect([...triggers.matchAll(/^ {2}(\w+):/gm)].map((match) => match[1])).toEqual(['schedule', 'workflow_dispatch']);
  });

  it('runs on one day a week, to keep Actions time down', () => {
    expect([...triggers.matchAll(/cron: '([^']+)'/g)].map((match) => match[1].split(' ')[4])).toEqual([expect.stringMatching(/^[0-6]$/)]);
  });

  it('runs every job only on main', () => {
    expect(workflow.match(/^ {4}if: .*github\.ref == 'refs\/heads\/main'/gm)).toHaveLength(2);
  });

  it('pins every action to a commit', () => {
    const actions = [...workflow.matchAll(/uses: (\S+)/g)].map((match) => match[1]);
    expect(actions.length).toBeGreaterThan(0);
    for (const action of actions) expect(action).toMatch(/@[0-9a-f]{40}$/);
  });

  it('passes the token in the environment the runner reads', () => {
    expect(workflow).toContain(`${TOKEN_VARIABLE}: \${{ secrets.${TOKEN_VARIABLE} }}`);
    expect(workflow).not.toContain('upload-artifact');
    expect(workflow).not.toContain('actions/cache');
  });
});
