/** `tsx tests/contract/writeContractSubmissions.ts <file>`: the contract posts, for the API's schema to check. */
import { writeFileSync } from 'node:fs';
import { contractSubmissions } from './contractSubmissions';

const [path] = process.argv.slice(2);
if (!path) throw new Error('give the file to write');
const submissions = await contractSubmissions();
writeFileSync(path, JSON.stringify(submissions));
console.log(`Wrote ${submissions.length} posts, ${submissions.reduce((n, s) => n + (s.plan?.results.length ?? 0), 0)} results`);
