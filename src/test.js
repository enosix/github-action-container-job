import assert from 'node:assert';
import { describe, it, beforeEach, afterEach } from 'node:test';
import { sleep, generateJobName, parseCommand, normalizeAzureLocation } from './utils.js';
import { parseJsonInput, getInput } from './input.js';
import { shouldDumpJobLogs } from './main.js';
import { shouldFetchJobLogs } from './post.js';
import { AzureCliCredential, DefaultAzureCredential } from '@azure/identity';
import { getAzureCredential } from './credential.js';

// Helper to set INPUT_ env var name mapping like GitHub Actions
function setInputEnv(inputName, value) {
    const envName = `INPUT_${inputName.replace(/-/g, '_').toUpperCase()}`;
    process.env[envName] = value;
}

describe('main', () => {
    const savedEnv = { ...process.env };

    beforeEach(() => {
        process.env.TEST = 'true';
        // Clear all INPUT_ environment variables
        Object.keys(process.env).forEach(key => {
            if (key.startsWith('INPUT_')) {
                delete process.env[key];
            }
        });
    });

    afterEach(() => {
        // Restore environment to avoid leaking state between tests
        Object.keys(process.env).forEach(k => delete process.env[k]);
        Object.assign(process.env, savedEnv);
    });

    describe('helper functions', () => {
        it('generateJobName should produce predictable pattern with prefix', () => {
            const name = generateJobName('gh');
            assert.ok(typeof name === 'string');
            assert.ok(name.startsWith('gh-'));
            // Should contain timestamp and a 6-char base36 random suffix
            const parts = name.split('-');
            assert.ok(parts.length >= 3);
            const rand = parts[parts.length - 1];
            assert.match(rand, /^[a-z0-9]{6}$/);
        });

        it('generateJobName defaults to job prefix', () => {
            const name = generateJobName();
            assert.ok(name.startsWith('job-'));
        });

        it('parseCommand handles empty and whitespace inputs', () => {
            assert.strictEqual(parseCommand(null), undefined);
            assert.strictEqual(parseCommand(''), undefined);
            assert.strictEqual(parseCommand('   '), undefined);
        });

        it('parseCommand splits single and multiple words correctly', () => {
            assert.deepStrictEqual(parseCommand('echo'), ['echo']);
            assert.deepStrictEqual(parseCommand('  echo  hello world '), ['echo', 'hello', 'world']);
        });

        it('parseCommand handles complex whitespace', () => {
            assert.deepStrictEqual(parseCommand('  echo   "hello world"  '), ['echo', '"hello', 'world"']);
            assert.deepStrictEqual(parseCommand('\tcmd\narg1  arg2'), ['cmd', 'arg1', 'arg2']);
        });

        it('parseJsonInput returns empty object for missing or empty input', () => {
            // ensure no env var set
            assert.deepStrictEqual(parseJsonInput('environment-variables'), {});

            setInputEnv('environment-variables', '');
            assert.deepStrictEqual(parseJsonInput('environment-variables'), {});
        });

        it('parseJsonInput parses valid JSON input', () => {
            setInputEnv('environment-variables', JSON.stringify({ FOO: 'bar', NUM: 1 }));
            const parsed = parseJsonInput('environment-variables');
            assert.deepStrictEqual(parsed, { FOO: 'bar', NUM: 1 });
        });

        it('parseJsonInput throws on invalid JSON', () => {
            setInputEnv('environment-variables', 'not-json');
            assert.throws(() => parseJsonInput('environment-variables'), /Failed to parse environment-variables/);
        });

        it('sleep waits at least the specified duration', async () => {
            const start = Date.now();
            await sleep(20);
            const elapsed = Date.now() - start;
            assert.ok(elapsed >= 15, `elapsed ${elapsed}ms was less than expected`);
        });

        it('normalizeAzureLocation handles spaces and mixed case', () => {
            assert.strictEqual(normalizeAzureLocation('East US'), 'eastus');
            assert.strictEqual(normalizeAzureLocation('West Europe'), 'westeurope');
            assert.strictEqual(normalizeAzureLocation(null), 'eastus');
        });
    });

    describe('input handling', () => {
        it('getInput returns value from environment', () => {
            setInputEnv('my-input', 'some-value');
            assert.strictEqual(getInput('my-input'), 'some-value');
        });

        it('getInput throws when required input is missing', () => {
            assert.throws(() => getInput('missing-input', { required: true }), /Input required and not supplied: missing-input/);
        });

        it('getInput returns empty string for missing optional input', () => {
            assert.strictEqual(getInput('missing-optional'), '');
        });
    });

    describe('run function', () => {
        it('only dumps job logs when the job failed', () => {
            assert.strictEqual(shouldDumpJobLogs('Succeeded', 0), false);
            assert.strictEqual(shouldDumpJobLogs('Failed', 0), true);
            assert.strictEqual(shouldDumpJobLogs('Succeeded', 1), true);
        });

        it('only fetches post-job logs for failed executions with a job name', () => {
            assert.strictEqual(shouldFetchJobLogs('true', 'failed-job'), true);
            assert.strictEqual(shouldFetchJobLogs('false', 'successful-job'), false);
            assert.strictEqual(shouldFetchJobLogs('true', ''), false);
        });
    });

    describe('getAzureCredential', () => {
        it('uses the Azure CLI login by default', () => {
            delete process.env.AZURE_TOKEN_CREDENTIALS;
            assert.ok(getAzureCredential() instanceof AzureCliCredential);
        });

        it('ignores a blank AZURE_TOKEN_CREDENTIALS', () => {
            process.env.AZURE_TOKEN_CREDENTIALS = '  ';
            assert.ok(getAzureCredential() instanceof AzureCliCredential);
        });

        it('uses DefaultAzureCredential when AZURE_TOKEN_CREDENTIALS is set', () => {
            process.env.AZURE_TOKEN_CREDENTIALS = 'AzureCliCredential';
            assert.ok(getAzureCredential() instanceof DefaultAzureCredential);
        });
    });
});
