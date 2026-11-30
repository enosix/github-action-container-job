import { AzureCliCredential, DefaultAzureCredential } from '@azure/identity';

/**
 * Credential for Azure SDK clients. Uses the `azure/login` CLI session unless `AZURE_TOKEN_CREDENTIALS` opts in to
 * DefaultAzureCredential, which would otherwise pick up the GitHub-hosted runner VM's own managed identity.
 * @returns {import('@azure/identity').TokenCredential}
 */
export function getAzureCredential() {
    if (process.env.AZURE_TOKEN_CREDENTIALS?.trim()) {
        return new DefaultAzureCredential();
    }
    return new AzureCliCredential();
}
